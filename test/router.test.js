import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { Config, apply, toolFor } from '../index.js';
import { createRouter, tickets } from '../lib/router.js';
import { panelHandler } from '../lib/panel.js';
import { roster } from '../lib/fleet.js';
import { bash, pwsh, parseSample } from '../lib/probe.js';

const source = randomUUID(), a = randomUUID(), b = randomUUID(), c = randomUUID();
const session = { id: randomUUID(), header: {} }, exec = { agent: { session }, signal: new AbortController().signal };
const agent = exec.agent;
const raw = 'DCR1|linux|x64|ac|4|20|9000|70|0|none|0|1|1|1|0';
const sample = parseSample(raw, 'bash');
function fixture(devices = [a], reply, local = async () => sample) {
  let clock = 100;
  const values = { enabled: devices.length > 0, devices, source: devices.length ? source : '' };
  const config = Object.fromEntries(Object.keys(values).map(k => [k, { get: () => values[k] }]));
  const snapshot = { deviceId: source, account: { mismatch: false }, connected: [a,b,c],
    roster: [source,a,b,c].map(deviceId => ({ deviceId, name: 'private label', revoked: false })) };
  const list = `this device: ${source} (name)`;
  const log = [];
  const tools = { async execute({ calls, signal, agent: caller }) {
    assert.ok(signal && !signal.aborted);
    const { name, arguments: json } = calls[0], args = JSON.parse(json), id = args.device;
    log.push({ name, args, caller });
    const win = id === b;
    const defaultResult = {
      fleet_list: `${list}\n\n---\nExample manual`, fleet_status: JSON.stringify(snapshot),
      fleet_tools: `- ${win ? 'pwsh' : 'bash'}: shell\n- list_subagent_models: list`,
      fleet_run: (win ? raw.replace('linux','win32').replace('|4|','|16|') : raw.replace('|4|','|8|')) + `\r\n\n[run on ${id} · 430ms]`,
      fleet_call: `public — Provider\nsk-example\nhttps://example.invalid\n[tool on ${id} · 40ms]`,
    }[name];
    if (!defaultResult) throw Error('unexpected tool');
    const text = await reply?.(name, args, defaultResult) ?? defaultResult;
    return { results: [{ result: { content: [{ type: 'text', text }] } }] };
  } };
  const editor = { async edit(entry, mutate) { Object.assign(values, mutate({ ...values })); } };
  const ctx = { tools, get: () => editor, fiber: { entry: {} } };
  const router = createRouter(ctx, config, new AbortController().signal, { sample: local, now: () => clock });
  const change = async (action, device) => router.change({ action, device, revision: (await router.status({}, true)).revision });
  const run = (action, args) => router.run({ action, ...args }, exec);
  return { snapshot, list, log, router, values, editor, run, change, tick: n => { clock += n; } };
}

test('bundle default has no prompt and no eligible peers; unload disposes effects', async () => {
  const cleanup = []; let definition, hint, route;
  const ctx = { effect: fn => cleanup.push(fn()), on: () => {}, inject: (keys, fn) => fn(ctx),
    tools: { register: tool => { definition = tool; return () => {}; } },
    systemPrompt: { getSectionOrder: () => 0, section: s => { hint = s.text; return () => {}; } },
    webServer: { register: r => { route = r; return () => {}; } } };
  apply(ctx, Config({}));
  assert.equal(hint({ session }), '');
  assert.equal(definition.name, 'fleet_route');
  assert.equal(route.auth, 'required');
  assert.equal(JSON.parse((await definition.execute({ action: 'build' }, exec)).text).reason, 'localOnly');
  apply(ctx, Config({ source, enabled: true, devices: [a] }));
  assert.match(hint({ session }), /fleet_route/);
  assert.equal(hint({ session: { ...session, header: { origin: 'subagent' } } }), '');
  cleanup.reverse().forEach(f => f());
});

test('default-off, status and lightweight paths never touch a peer', async () => {
  const f = fixture([]);
  assert.equal((await f.run('light')).decision, 'local');
  assert.equal((await f.run('build')).reason, 'localOnly');
  assert.deepEqual(f.log, []);
  assert.deepEqual((await f.run('status')).peers, []);
  assert.deepEqual(f.log.map(x => x.name), ['fleet_list', 'fleet_status']);
  assert.equal((await f.router.status({}, true)).peers.length, 3);
});

test('one selection starts, pause sticks, final deselection resets', async () => {
  const f = fixture([]);
  await f.change('add', a);
  assert.deepEqual(f.values, { source, enabled: true, devices: [a] });
  await f.run('pause');
  await f.change('add', b);
  assert.equal(f.values.enabled, false);
  await f.change('resume');
  assert.equal(f.values.enabled, true);
  await f.change('remove', a);
  await f.change('remove', b);
  assert.deepEqual(f.values, { source: '', enabled: false, devices: [] });
});

test('owner-only expansion, stale revision, unpaired and failed saves', async () => {
  const f = fixture([]);
  for (const action of ['add','resume','remove']) await assert.rejects(f.run(action, { device: a }), /invalid/);
  assert.ok(!toolFor(f.router).parameters.properties.action.enum.includes('add'));
  await assert.rejects(f.change('add', randomUUID()), /offline/);
  const old = await f.router.status({}, true);
  await f.change('add', a);
  await assert.rejects(f.router.change({ action: 'add', device: b, revision: old.revision }), /changed/);
  f.editor.edit = async () => {};
  await assert.rejects(f.change('add', b), /changed/);
  assert.deepEqual(f.values.devices, [a]);
});

test('roster excludes revoked, unpaired, duplicate, mismatched and unresolved identities', () => {
  const { snapshot, list } = fixture();
  for (const patch of [{ revoked: true }, { revokedAt: 1 }, { revocationPending: {} }, { rotationFork: {} }, { rotationCheckpointOffer: {} }]) {
    const peer = { deviceId: a, revoked: false, ...patch };
    assert.deepEqual(roster(list, { ...snapshot, roster: [peer] }).peers, []);
  }
  assert.throws(() => roster('wrong', snapshot), /identity/);
  assert.throws(() => roster(list, { ...snapshot, account: { mismatch: true } }), /identity/);
  assert.throws(() => roster(list, { ...snapshot, roster: [...snapshot.roster, snapshot.roster[1]] }), /identity/);
});

test('two selected peers, scoped calls, constant probes and no raw identities in labels', async () => {
  const f = fixture([a,b]);
  const result = await f.run('compute');
  assert.equal(result.device, b);
  assert.match(result.taskId, /^dcr-once-/);
  assert.equal(result.submitted, false);
  assert.ok(f.log.every(x => x.caller === agent));
  assert.deepEqual(f.log.filter(x => x.name === 'fleet_run').map(x => x.args), [{ device: a, command: bash }, { device: b, command: pwsh }]);
  assert.ok(!JSON.stringify(result).includes(c) && !JSON.stringify(result).includes('private label'));
});

test('an unknown shell is skipped; successful exit marker accepted', async () => {
  const f = fixture([a,b], (name, args, text) => {
    if (name === 'fleet_tools' && args.device === a) return '- pwsh\n- bash';
    if (name === 'fleet_run') return text.replace('[run on', '[exit code: 0]\n[run on');
  });
  assert.equal((await f.run('compute')).device, b);
  assert.deepEqual(f.log.filter(x => x.name === 'fleet_run').map(x => x.args.device), [b]);
});

test('offline, mismatched local and delegated sessions cannot launch probes', async () => {
  const f = fixture();
  f.snapshot.connected = [b];
  assert.equal((await f.run('compute')).reason, 'noConnectedPeer');
  f.values.source = b;
  assert.equal((await f.run('compute')).reason, 'identity');
  const child = { agent: { session: { ...session, header: { parentSession: 'parent' } } } };
  assert.equal((await f.router.run({ action: 'build' }, child)).reason, 'mainChatRequired');
  assert.ok(!f.log.some(x => x.args.device));
});

test('denied, invalid or redirected responses stop probing and never issue a ticket', async () => {
  for (const reply of ['Error: denied', 'Error: timed out', `${raw}\n[run on ${c} · 1ms]`, `${raw}\n[exit code: 1]\n[run on ${a} · 1ms]`]) {
    const f = fixture([a,b], name => name === 'fleet_run' ? reply : null);
    const result = await f.run('build');
    assert.equal(result.decision, 'stop');
    assert.ok(!result.taskId);
    assert.ok(!f.log.some(x => x.args.device === b));
  }
});

test('motion during a check invalidates the route; stale results get no ticket', async () => {
  const f = fixture([a], undefined, async () => { f.tick(30001); return sample; });
  assert.equal((await f.run('build')).reports[1].reason, 'stale');
  const g = fixture([a,b], async name => { if (name === 'fleet_run') await g.run('pause'); });
  assert.equal((await g.run('compute')).reason, 'changed');
  assert.ok(!g.log.some(x => x.args.device === b));
});

test('models require opt-in, expose filtered route IDs, never run a shell', async () => {
  const f = fixture();
  await assert.rejects(f.run('models', { device: c }), /notSelected/);
  assert.deepEqual((await f.run('models', { device: a })).items, ['public']);
  await assert.rejects(f.run('models', { device: a, provider: 'a b' }), /invalid/);
  assert.ok(!f.log.some(x => x.name === 'fleet_run'));
});

test('owner preview has no ticket, measurements or job and ignores unselected devices', async () => {
  const f = fixture([a]);
  const pref = await f.router.status({}, true);
  const trial = await f.router.preview(pref);
  assert.equal(trial.decision, 'remote');
  assert.equal(trial.device, a);
  assert.equal(trial.submitted, false);
  assert.ok(!trial.taskId && trial.reports.every(r => !r.sample && !r.score));
  assert.deepEqual(f.log.filter(x => x.name === 'fleet_run').map(x => x.args), [{ device: a, command: bash }]);
  await f.run('pause');
  await assert.rejects(f.router.preview(pref), /changed/);
  await assert.rejects(f.router.preview(await f.router.status({}, true)), /changed/);
  await assert.rejects(f.run('preview'), /invalid/);
});

test('pausing during tool discovery prevents the next outbound call', async () => {
  for (const action of ['compute','models']) {
    const f = fixture([a], async name => { if (name === 'fleet_tools') await f.run('pause'); });
    if (action === 'compute') assert.equal((await f.run(action)).reason, 'changed');
    else await assert.rejects(f.run(action, { device: a }), /changed/);
    assert.ok(!f.log.some(x => ['fleet_run','fleet_call'].includes(x.name)));
  }
});

test('single use, expiry, wrong session/device, pause, concurrent dispatch and manual passthrough', async () => {
  let ms = 0, enabled = true, count = 0;
  const gate = tickets(() => ({ devices: [a,b], enabled }), () => ms);
  const issue = (s = session) => gate.issue(s, a, 90).taskId;
  const call = (taskId, device = a, s = session, cb = () => ++count) => gate.execute({ agent: { session: s }, name: 'fleet_run', arguments: { taskId, device } }, cb);
  const id = issue();
  await assert.rejects(call(id, a, { id: 'other' }));
  await call(id); await assert.rejects(call(id));
  await assert.rejects(call(issue(), b));
  const expired = issue(); ms += 90; await assert.rejects(call(expired));
  enabled = false; await assert.rejects(call(issue())); enabled = true;
  await call(issue(), a, session, async () => { await assert.rejects(call(issue())); });
  await call('manual');
  assert.equal(count, 2);
});

test('panel rejects non-owner, foreign Origin and remote addresses; desktop proof tied to peer', async () => {
  const f = fixture([]), handler = panelHandler(f.router, true), owner = { principal: { kind: 'owner' } };
  async function send({ args, peer = owner, headers = {}, remoteAddress = '::1' } = {}) {
    const req = Readable.from(args ? [Buffer.from(JSON.stringify(args))] : []);
    Object.assign(req, { headers: { host: 'localhost', 'content-type': 'application/json', 'x-dcr-client': '1', ...headers }, socket: { remoteAddress }, method: args ? 'POST' : 'GET' });
    const res = { once() {}, setHeader(k,v) { this[k]=v; }, writeHead(n) { this.code=n; }, end(b) { this.data=JSON.parse(b); } };
    await handler(req,res,peer); return res;
  }
  assert.equal((await send({ peer: {} })).code, 403);
  assert.equal((await send({ remoteAddress: 'not-local' })).code, 403);
  const first = await send();
  const args = { action: 'add', device: a, revision: first.data.revision };
  assert.equal((await send({ args })).code, 403);
  assert.equal((await send({ args, headers: { origin: 'https://example.org' } })).code, 403);
  const headers = { 'x-dcr-proof': first['X-Dcr-Proof'] };
  assert.equal((await send({ args, headers, peer: { ...owner } })).code, 403);
  assert.equal((await send({ args, headers })).data.enabled, true);
  assert.equal((await send({ args: { action:'render' }, headers })).code, 400);
  assert.equal((await send({ args: { action: 'pause', revision: (await send()).data.revision }, headers: { origin:'http://localhost' } })).data.enabled, false);
});
