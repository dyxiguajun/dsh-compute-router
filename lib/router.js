import { randomUUID } from 'node:crypto';
import { choose, jobs, needs } from './choose.js';
import { discover, limit, modelIds, probePeer, validId } from './fleet.js';
import { sampleLocal } from './probe.js';

export const actions = ['status', 'light', ...jobs, 'models', 'pause'];
export const primary = session => !!session?.id && !session.header?.parentSession &&
  !session.header?.delegationDepth && !['side', 'subagent'].includes(session.header?.origin);
const issue = e => ['invalid', 'invalidSample', 'identity', 'notApproved', 'notExposed', 'changed', 'toolPaused',
  'readOnly', 'busy', 'limit', 'offline', 'notSelected'].includes(e?.message) ? e.message : 'unavailable';
const stop = reason => ({ decision: 'stop', reason, submitted: false,
  next: 'No job submitted. Explain the issue. Do not bypass a denial, retry or queue automatically.' });
const here = reason => ({ decision: 'local', reason, submitted: false,
  next: 'Only proceed if compatible, safe and within the requested scope. Do not substitute a different machine for a user-specified target.' });
const dispatch = 'Not submitted. Verify actual software, resource needs, data permissions and user intent. Use fleet_run with this device, taskId and the reviewed command. Observe both policies. Transfer only authorized necessary inputs, never credentials. Use isolated outputs. Retrieve and verify results. Stop on refusal or uncertain delivery; reconcile before any retry.';

// A ticket coordinates opted-in submissions. It is not an approval, nor a
// replacement for Fleet policy. Manual Fleet calls are not intercepted.
export function tickets(settings, now = () => performance.now()) {
  const pending = new Map(), occupied = new Set();
  const prefix = 'dcr-once-';
  function issue(session, device, ttl) {
    for (const [id, ticket] of pending) if (ticket.end <= now()) pending.delete(id);
    const taskId = prefix + randomUUID();
    pending.set(session.id, { taskId, device, end: now() + ttl, revision: settings().revision });
    return { taskId, validForSeconds: Math.floor(ttl / 1000) };
  }
  async function execute(exec, next) {
    const { name, agent, arguments: args } = exec;
    if (name !== 'fleet_run' || typeof args?.taskId !== 'string' || !args.taskId.startsWith(prefix)) return next();
    const session = agent?.session, ticket = pending.get(session?.id);
    if (!ticket || ticket.taskId !== args.taskId) throw Error('Unknown or consumed route. Reconcile before retrying.');
    pending.delete(session.id);
    const current = settings();
    if (!current.enabled || !current.devices.includes(args.device) || current.revision !== ticket.revision ||
        !primary(session) || ticket.end <= now() || ticket.device !== args.device || args.roomId != null || occupied.has(args.device)) {
      throw Error('Route expired, ineligible or occupied. Not dispatched.');
    }
    occupied.add(args.device);
    try { return await next(); } finally { occupied.delete(args.device); }
  }
  return { execute, issue, busy: id => occupied.has(id), clear: () => pending.clear(), forget: id => pending.delete(id) };
}

export function createRouter(ctx, config, lifetime, { sample = sampleLocal, now = () => performance.now() } = {}) {
  let saving = false, checking = false, generation = 0;
  function settings() {
    const devices = config.devices.get(), source = config.source.get();
    const valid = validId(source) && Array.isArray(devices) && devices.length <= limit && devices.every(validId) &&
      new Set(devices).size === devices.length && !devices.includes(source);
    const enabled = !saving && valid && devices.length > 0 && config.enabled.get() === true;
    return { source, enabled, devices: valid ? devices : [], revision: JSON.stringify([generation, source, enabled, devices]) };
  }
  const gate = tickets(settings, now);
  function context(exec, timeout = 85000) {
    return { tools: ctx.tools, agent: exec.agent, toolStep: exec.toolStep,
      signal: AbortSignal.any([lifetime, AbortSignal.timeout(timeout), ...(exec.signal ? [exec.signal] : [])]) };
  }
  function stable(before, env) {
    env.signal.throwIfAborted();
    if (saving || settings().revision !== before.revision) throw Error('changed');
  }
  async function status(exec = {}, ui = false) {
    const env = context(exec, 8000), pref = settings();
    let peers = [], error = null;
    try {
      const snapshot = await discover(env);
      if (pref.devices.length && pref.source !== snapshot.self) throw Error('identity');
      peers = snapshot.peers;
    } catch (e) { error = issue(e); }
    stable(pref, env);
    const selected = new Set(pref.devices);
    const missing = new Set(selected);
    const rows = peers.map(p => {
      missing.delete(p.id);
      return { ...p, selected: selected.has(p.id) };
    });
    for (const id of missing) rows.push({ id, selected: true, missing: true, online: false });
    return { enabled: pref.enabled, error, limit, submitted: false,
      peers: ui ? rows : rows.filter(p => p.selected).map(({ id, online, missing }) => ({ id, online, missing })),
      ...(ui ? { revision: pref.revision } : {}) };
  }
  // Adding a candidate or resuming selection is a local owner interaction.
  // Removing or pausing works even when the underlying Fleet plugin is off.
  async function change({ action, device, revision }, exec = {}) {
    const env = context(exec, 10000), pref = settings();
    if (saving || lifetime.aborted || revision !== pref.revision) throw Error('changed');
    const entry = ctx.fiber?.entry, editor = ctx.get('configEditor');
    if (!entry || !editor) throw Error('readOnly');
    let { source, enabled } = pref;
    const devices = [...pref.devices];
    if (action === 'add' || action === 'resume') {
      const snapshot = await discover(env);
      stable(pref, env);
      if (devices.length && source !== snapshot.self) throw Error('identity');
      source = snapshot.self;
      if (action === 'add') {
        if (!snapshot.peers.some(p => p.id === device && p.online) || devices.includes(device)) throw Error('offline');
        if (devices.length >= limit) throw Error('limit');
        if (!devices.length) enabled = true;
        devices.push(device);
      } else {
        if (!devices.length || devices.some(id => !snapshot.peers.some(p => p.id === id))) throw Error('identity');
        enabled = true;
      }
    } else if (action === 'remove' && devices.includes(device)) {
      devices.splice(devices.indexOf(device), 1);
      if (!devices.length) { enabled = false; source = ''; }
    } else if (action === 'pause') enabled = false;
    else throw Error('invalid');
    stable(pref, env);
    saving = true; generation++; gate.clear();
    try {
      await editor.edit(entry, old => ({ ...old, enabled, source, devices }));
    } finally { saving = false; }
    const saved = settings();
    if (saved.source !== source || saved.enabled !== enabled || JSON.stringify(saved.devices) !== JSON.stringify(devices)) throw Error('changed');
    return { enabled, submitted: false };
  }
  async function run(args, exec = {}) {
    return route(args, exec, false);
  }
  // UI-only dry run: same filters, no job ticket, chat context or input fields.
  async function preview({ revision }, exec = {}) {
    if (revision !== settings().revision || !settings().enabled) throw Error('changed');
    const { decision, reason, device, reports = [] } = await route({ action: 'compute' }, exec, true);
    return { decision, reason, device, submitted: false, reports: reports.map(({ id, reason }) => ({ id, reason })) };
  }
  async function route(args, exec, dry) {
    const { action, device, provider } = args;
    if (!actions.includes(action)) throw Error('invalid');
    const keys = jobs.includes(action) ? ['os','arch','app','ramMiB','vramMiB','diskGiB','threads'] :
      action === 'models' ? ['device','provider'] : [];
    if (Object.keys(args).some(k => k !== 'action' && !keys.includes(k))) throw Error('invalid');
    if (action === 'status') return status(exec);
    if (action === 'light') return here('light');
    const pref = settings();
    if (action === 'pause') return change({ action, revision: pref.revision }, exec);
    if (!pref.enabled && action === 'models') throw Error('notSelected');
    if (!pref.enabled) return here('localOnly');
    const env = context(exec);
    env.checkSelection = () => stable(pref, env);
    if (action === 'models') {
      if (!pref.devices.includes(device)) throw Error('notSelected');
      const snapshot = await discover(env);
      stable(pref, env);
      if (snapshot.self !== pref.source || !snapshot.peers.some(p => p.id === device && p.online)) throw Error('offline');
      const data = await modelIds(env, device, provider);
      stable(pref, env);
      return { ...data, submitted: false };
    }
    const session = exec.agent?.session;
    if (!dry && !primary(session)) return stop('mainChatRequired');
    if (checking) return stop('checkInProgress');
    const req = needs(args);
    checking = true;
    if (!dry) gate.forget(session.id);
    try {
      const snapshot = await discover(env);
      stable(pref, env);
      if (snapshot.self !== pref.source) return stop('identity');
      const connected = new Set(snapshot.peers.filter(p => p.online).map(p => p.id));
      const online = pref.devices.filter(id => connected.has(id));
      if (!online.length) return here('noConnectedPeer');
      const rows = [];
      for (const id of online) {
        stable(pref, env);
        if (gate.busy(id)) { rows.push({ id, issue: 'occupied' }); continue; }
        const peer = await probePeer(env, id);
        rows.push({ ...peer, at: now() });
      }
      stable(pref, env);
      const local = await sample(env.signal);
      stable(pref, env);
      const time = now();
      const fresh = rows.map(r => !r.issue && time - r.at >= 30000 ? { id: r.id, issue: 'stale' } : r);
      const result = choose([{ id: 'local', sample: local }, ...fresh], req);
      if (result.decision === 'stop') return { ...stop(result.reason), ...result };
      if (result.decision === 'local') return { ...here(result.reason), ...result };
      const selected = rows.find(p => p.id === result.device);
      if (gate.busy(selected.id)) return stop('occupied');
      if (dry) return result;
      return { ...result, ...gate.issue(session, selected.id, 90000 - (time - selected.at)), submitted: false, next: dispatch };
    } catch (e) {
      exec.signal?.throwIfAborted();
      return stop(env.signal.aborted ? 'cancelledOrTimedOut' : issue(e));
    } finally { checking = false; }
  }
  return { run, change, status, preview, gate, enabled: () => settings().enabled };
}
