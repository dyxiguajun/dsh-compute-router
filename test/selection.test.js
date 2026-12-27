import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choose, needs } from '../lib/choose.js';
import { parseSample, sampleLocal } from '../lib/probe.js';

const raw = 'DCR1|linux|x64|ac|8|10|12000|90|0|none|1|1|1|1|1';
const normal = parseSample(raw, 'bash');
const card = { freeMiB: 8192, tempC: 46.5, load: 0 };
const node = (id, extra) => ({ id, sample: { ...normal, ...extra } });
const plan = (local, remote, args = {}) => choose([node('local', local), node('peer', remote)], needs({ action: 'build', ...args }));

test('native probe returns a bounded snapshot on the runner OS', { timeout: 12000 }, async () => {
  const m = await sampleLocal(AbortSignal.timeout(10000));
  assert.equal(m.os, process.platform);
  assert.ok(m.cores > 0 && m.cpu <= 100 && m.ramMiB > 0);
});

test('decimal thermals and a Windows sample are supported', () => {
  const sample = parseSample('DCR1|win32|arm64|ac|16|15|12000|50|0|6000,44.82,8|1|0|1|0|0', 'pwsh');
  assert.equal(sample.card.tempC, 44.82);
  assert.deepEqual(sample.apps, ['blender', 'node']);
});

test('malformed or injected output, wrong OS and unknown units fail closed', () => {
  for (const text of ['', raw + '|extra', raw + '\nrun me', raw.replace('|8|', '|-8|'), raw.replace('|10|', '|107|'),
    raw.replace('|none|', '|0,NaN,0|'), raw.replace('|none|', '|0,0,0|'), raw.replace('linux', 'win32'),
    raw.replace('linux', 'other'), raw.replace('x64', 'other'), raw.replace('|ac|', '|?|')]) {
    assert.throws(() => parseSample(text, 'bash'), /invalidSample/);
  }
});

test('placement can go either way, regardless of OS', () => {
  for (const os of ['linux','darwin','win32']) {
    assert.equal(plan({ os, cores: 32 }, { cores: 4 }).decision, 'local');
    assert.equal(plan({ cores: 4 }, { os, cores: 24 }).device, 'peer');
  }
});

test('close races and equal capacities avoid transfers', () => {
  assert.equal(plan({}, {}).decision, 'local');
  assert.equal(plan({}, { cores: 9 }).reason, 'smallGain');
  assert.equal(plan({}, { cores: 12 }).reason, 'headroom');
});

test('only a qualified device can run a CUDA job', () => {
  const gpu = { action: 'inference', vramMiB: 4096 };
  assert.equal(plan({}, {}, gpu).decision, 'stop');
  assert.equal(plan({}, { card }, gpu).device, 'peer');
  assert.equal(plan({ card }, { cores: 40, card: { ...card, freeMiB: 4095 } }, gpu).decision, 'local');
  assert.equal(plan({ card }, { card: { ...card, freeMiB: 24576 } }, gpu).decision, 'remote');
});

test('task profiles filter applications, architecture and OS before scoring', () => {
  assert.equal(plan({}, { cores: 32, apps: ['ffmpeg'] }, { action: 'render' }).decision, 'local');
  assert.equal(plan({ apps: [] }, {}, { action: 'transcode' }).device, 'peer');
  assert.equal(plan({}, { os: 'darwin' }, { os: 'darwin' }).device, 'peer');
  assert.equal(plan({}, {}, { arch: 'arm64' }).decision, 'stop');
  assert.equal(plan({ apps: [] }, { apps: ['python'] }, { app: 'python' }).device, 'peer');
});

test('bad requirements cannot be coerced or used for command generation', () => {
  for (const bad of [{ os: 'any' }, { arch: '' }, { app: 'a;rm' }, { threads: 0 }, { ramMiB: '2048' },
    { vramMiB: NaN }, { vramMiB: -1 }, { diskGiB: null }, { action: 'other' }]) {
    assert.throws(() => needs({ action: 'build', ...bad }), /invalid/);
  }
});

for (const [why, patch] of [['battery', { power: 'battery' }], ['unknownPower', { power: 'unknown' }],
  ['busy', { busy: true }], ['busy', { cpu: 65 }], ['busy', { card: { ...card, load: 20 } }],
  ['hot', { card: { ...card, tempC: 75 } }], ['unknownGPU', { gpuUnknown: true }], ['threads', { cores: 1 }],
  ['ram', { ramMiB: 4095 }], ['disk', { diskGiB: 9 }]]) {
  test(`reject ${JSON.stringify(patch)} even with other resources available`, () => {
    const result = plan({}, { cores: 64, ...patch });
    assert.equal(result.decision, 'local');
    assert.equal(result.reports[1].reason, why);
  });
}

test('missing baseline is not a weak baseline', () => {
  assert.equal(choose([node('peer')], needs({ action: 'compute' })).decision, 'stop');
  assert.equal(choose([{ ...node('local'), issue: 'invalid' }, node('peer')], needs({ action: 'compute' })).decision, 'stop');
});
