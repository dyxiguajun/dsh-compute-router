import { apps, architectures, systems } from './probe.js';

export const jobs = ['build', 'render', 'transcode', 'inference', 'compute'];

// These defaults select a profile, not a guarantee about a particular project.
export function needs(args) {
  const { action, os, arch, app = ({ render: 'blender', transcode: 'ffmpeg' })[action],
    ramMiB = 4096, diskGiB = 10, vramMiB = 0, threads = 2 } = args;
  if (!jobs.includes(action) || (os !== undefined && !systems.includes(os)) ||
      (arch !== undefined && !architectures.includes(arch)) || (app !== undefined && !apps.includes(app))) throw Error('invalid');
  for (const [n, min, max] of [[ramMiB, 512, 1e9], [diskGiB, 1, 1e9], [vramMiB, 0, 1048576], [threads, 1, 16384]]) {
    if (!Number.isSafeInteger(n) || n < min || n > max) throw Error('invalid');
  }
  return { os, arch, app, ramMiB, diskGiB, vramMiB, threads };
}

function evaluate(m, req) {
  if (req.os && m.os !== req.os) return 'os';
  if (req.arch && m.arch !== req.arch) return 'arch';
  if (req.app && !m.apps.includes(req.app)) return 'app';
  if (m.power !== 'ac') return m.power === 'battery' ? 'battery' : 'unknownPower';
  if (m.busy || m.cpu >= 65 || (m.card && m.card.load >= 20)) return 'busy';
  if (m.gpuUnknown) return 'unknownGPU';
  if (m.card?.tempC >= 75) return 'hot';
  if (m.cores < req.threads) return 'threads';
  if (m.ramMiB < req.ramMiB) return 'ram';
  if (m.diskGiB < req.diskGiB) return 'disk';
  if (req.vramMiB && (!m.card || m.card.freeMiB < req.vramMiB)) return 'vram';
  return null;
}

// Compare usable headroom, not marketing names, clock frequency or OS. Cap
// marginal benefits: a large memory pool can't compensate for very few cores.
function capacity(m, req) {
  const cpu = Math.min(m.cores * (1 - m.cpu / 100) / req.threads, 8);
  const ram = Math.min(m.ramMiB / req.ramMiB, 3);
  if (!req.vramMiB) return cpu ** 0.8 * ram ** 0.2;
  const gpu = Math.min(m.card.freeMiB / req.vramMiB, 4) * (1 - m.card.load / 100);
  return gpu ** 0.7 * cpu ** 0.15 * ram ** 0.15;
}

export function choose(nodes, req) {
  const reports = nodes.map(({ id, sample, issue }) => {
    const reason = issue || (sample ? evaluate(sample, req) : 'noSample');
    return { id, reason, score: reason ? 0 : Math.round(capacity(sample, req) * 1000) / 1000, sample };
  });
  const local = reports.find(r => r.id === 'local');
  if (!local?.sample || nodes.find(n => n.id === 'local').issue) return { decision: 'stop', reason: 'noBaseline', reports };
  const best = reports.filter(r => !r.reason).sort((a, b) => b.score - a.score)[0];
  if (!best) return { decision: 'stop', reason: 'noFit', reports };
  if (!local.reason && (best === local || best.score < local.score * 1.25)) {
    return { decision: 'local', reason: best === local ? 'localBest' : 'smallGain', reports };
  }
  return { decision: 'remote', device: best.id, reason: local.reason ? 'localIneligible' : 'headroom', reports };
}
