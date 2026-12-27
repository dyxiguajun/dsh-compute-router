import { randomUUID } from 'node:crypto';
import { bash, pwsh, parseSample } from './probe.js';

export const validId = id => typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
export const limit = 4;

// Use the public registry, including caller scope, cancellation and approvals.
// Never expose Fleet's unfiltered text, peer hints or account data to a model.
async function call({ tools, agent, signal, toolStep }, name, args = {}) {
  signal.throwIfAborted();
  const batch = await tools.execute({ ...(agent ? { agent } : {}), signal, ...(toolStep ? { toolStep } : {}),
    calls: [{ type: 'tool-call', id: randomUUID(), name, arguments: JSON.stringify(args) }] });
  signal.throwIfAborted();
  const result = batch?.results?.[0]?.result;
  const text = result?.content?.find(b => b.type === 'text')?.text;
  if (result?.isError || !text || typeof text !== 'string' || /^(?:Error:|\[error\])/i.test(text)) {
    if (/paused for this session/i.test(text || '')) throw Error('toolPaused');
    if (/deny|denied|rejected|approval|timeout|拒绝|超时/i.test(text || '')) throw Error('notApproved');
    throw Error('unavailable');
  }
  // Some versions attach a manual to their first result.
  return text.split('\n\n---\n', 1)[0].trim();
}

export function roster(list, snapshot) {
  const self = snapshot?.deviceId;
  if (!validId(self) || !list.startsWith(`this device: ${self} (`) || snapshot.account?.mismatch !== false ||
      !Array.isArray(snapshot.roster) || !Array.isArray(snapshot.connected)) throw Error('identity');
  const seen = new Set();
  const peers = [];
  for (const p of snapshot.roster) {
    if (!validId(p?.deviceId) || seen.has(p.deviceId)) throw Error('identity');
    seen.add(p.deviceId);
    const unsafe = p.revoked !== false || p.revokedAt != null || p.revocationPending || p.rotationFork || p.rotationCheckpointOffer;
    if (p.deviceId === self) {
      if (unsafe) throw Error('identity');
      continue;
    }
    if (unsafe) continue;
    const name = typeof p.name === 'string' ? p.name.replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 50) : '';
    peers.push({ id: p.deviceId, name, online: snapshot.connected.includes(p.deviceId) });
  }
  return { self, peers };
}

export async function discover(ctx) {
  const list = await call(ctx, 'fleet_list');
  const raw = await call(ctx, 'fleet_status');
  return roster(list, JSON.parse(raw));
}

export async function probePeer(ctx, device) {
  if (!validId(device)) throw Error('identity');
  const tools = await call(ctx, 'fleet_tools', { device });
  const win = /^- pwsh(?::|$)/m.test(tools), unix = /^- bash(?::|$)/m.test(tools);
  if (win === unix) return { id: device, issue: 'unknownShell' };
  ctx.checkSelection();
  const text = await call(ctx, 'fleet_run', { device, command: win ? pwsh : bash });
  const lines = text.split(/\r?\n/).filter(Boolean);
  const footer = lines.pop()?.match(/^\[run on ([a-f0-9-]+) · \d+ms\]$/i);
  if (footer?.[1] !== device) throw Error('identity');
  if (lines.at(-1) === '[exit code: 0]') lines.pop();
  if (lines.length !== 1) throw Error('invalidSample');
  return { id: device, sample: parseSample(lines[0], win ? 'pwsh' : 'bash') };
}

// Explicit lookup, separate from selection. IDs describe DSH routes, not
// downloaded weights. We never read the target's model configuration files.
const providerId = /^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,95}$/;
export async function modelIds(ctx, device, provider) {
  if (!validId(device) || (provider !== undefined && (typeof provider !== 'string' || !providerId.test(provider)))) throw Error('invalid');
  const tools = await call(ctx, 'fleet_tools', { device });
  if (!/^- list_subagent_models(?::|$)/m.test(tools)) throw Error('notExposed');
  ctx.checkSelection();
  const text = await call(ctx, 'fleet_call', { device, tool: 'list_subagent_models', parameters: provider ? { provider } : {} });
  const lines = text.split(/\r?\n/);
  if (lines.pop()?.match(/^\[tool on ([a-f0-9-]+) · \d+ms\]$/i)?.[1] !== device) throw Error('identity');
  const ids = new Set();
  for (const line of lines) {
    const id = line.trim().split(' — ', 1)[0];
    if (/^sk-|^bearer|:\/\/|^https?:|^error\b|\/sk-/i.test(id)) continue;
    if (provider ? id.startsWith(provider + '/') && /^[A-Za-z0-9_.:/+@-]{1,200}$/.test(id) : providerId.test(id)) ids.add(id);
  }
  return { items: [...ids].slice(0, 100), truncated: ids.size > 100 };
}
