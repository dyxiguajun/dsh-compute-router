window.__ModuleLoader__.load({
  id: 'dsh-compute-router',
  factory(require) {
    const { createElement: h, useEffect, useRef, useState, useSyncExternalStore } = require('react');
    const key = 'dsh-compute-router';
    const zh = {
      title: '算力路由', short: '算力', back: '返回对话', refresh: '刷新连接', fleet: '打开设备联邦', plugins: '管理插件',
      intro: '小任务留在本机。编译、渲染、转码或推理前，比较本机和你选的设备。',
      local: '目前只用本机', auto: '自动选机', paused: '自动选机已暂停', pause: '暂停选机', resume: '恢复选机',
      select: '选择一台在线设备即可开启。设备接近时优先本机。',
      active: '仅在主对话需要时检查资源。暂停不取消正在执行的任务。',
      inactive: '已保留选择。不再自动检查，也不会断开设备。',
      none: '还没有可选设备', pair: '在两端启用「设备联邦」，私下传递设备邀请码并连接。只要在发起对话的电脑安装算力路由。',
      trusted: '已配对的设备', unnamed: '设备', online: '在线', offline: '离线', selected: '已选', missing: '需重新核对身份',
      first: '选用并开启', add: '加入候选', remove: '取消选用', count: '已选',
      detail: '选择会保存在当前配置。只对选中的设备发送固定只读检查；任务执行、文件传输仍受两端权限控制。新配对设备不会自动加入。',
      privacy: '检查哪些信息？', privacyText: '系统与架构、供电、CPU、可用内存、磁盘、部分程序是否存在或繁忙，以及可读取的 NVIDIA 显存、温度和负载。刷新只读取本地连接记录。',
      models: '查看模型来源', ids: '点选来源查看路由 ID。只读，不复制密钥或更改默认模型。', empty: '没有可显示的 ID。', more: '仅展示前 100 项。',
      loading: '正在读取连接…', saving: '正在保存…', querying: '正在查询，可能需要在目标设备上确认…',
      unavailable: '无法读取或保存。请确认设备联邦已启用、工具可用，然后刷新。',
      readOnly: '当前配置只读，未保存。', identity: '设备身份不一致。请在设备联邦中核对后重新选择。',
      changed: '配置已变化，请刷新后再操作。', localOnly: '请在本机使用拥有者账号打开。',
      notApproved: '目标未批准或请求超时。', notExposed: '对方未提供模型列表。', notSelected: '请先选用此设备。',
      toolPaused: '设备联邦工具暂时停用。请稍后刷新，或检查「插件 → 使用情况」。', limit: '已达到候选数量上限。',
      waiting: '没有在线候选。连接后会在下一次重任务时比较。',
      preview: '试算一次', checking: '正在检查资源，目标设备可能请求批准…',
      trial: '按通用 CPU 任务试算。会在所选在线设备上运行只读检查，不派发任务。',
      pick: '本次推荐：', here: '本机', stopped: '本次没有推荐设备', fit: '满足条件',
      localBest: '本机可用资源更多或相当。', smallGain: '远端优势不足 25%，优先本机。',
      headroom: '远端资源余量更大。', localIneligible: '本机未满足条件。',
      noFit: '没有设备满足要求。', noBaseline: '无法核实本机资源。', noConnectedPeer: '所选设备已离线。',
      battery: '电池供电', unknownPower: '供电未知', unknownGPU: '显卡状态不明', hot: '显卡温度偏高',
      busy: '设备忙', occupied: '正在派发其他任务', threads: '线程不足', ram: '内存不足', disk: '磁盘不足',
      unknownShell: '无法确认命令环境', stale: '资源信息已过期', invalidSample: '无法识别资源信息',
      cancelledOrTimedOut: '已取消或超时。', checkInProgress: '另一次检查正在进行。',
    };
    const en = {
      title: 'Compute router', short: 'Compute', back: 'Back to chat', refresh: 'Refresh connections', fleet: 'Open Device Fleet', plugins: 'Manage plugins',
      intro: 'Small tasks stay here. Compare selected peers with this computer for builds, renders, transcodes and inference.',
      local: 'This computer only', auto: 'Automatic selection', paused: 'Selection paused', pause: 'Pause selection', resume: 'Resume selection',
      select: 'Pick one online peer to start. This computer wins close calls.',
      active: 'Main chats check capacity on demand. Pausing does not cancel submitted work.',
      inactive: 'Selection saved. Automatic checks are off; peers remain connected.',
      none: 'No eligible peers yet', pair: 'Enable Device Fleet on both computers. Pair privately and connect. Install Compute router only where you start the chat.',
      trusted: 'Paired devices', unnamed: 'Device', online: 'Online', offline: 'Offline', selected: 'Selected', missing: 'Check identity',
      first: 'Select and start', add: 'Select', remove: 'Deselect', count: 'Selected',
      detail: 'Saved in this profile. Only selected peers receive fixed read-only checks. Jobs and transfers still follow both policies. New peers are never added automatically.',
      privacy: 'What is checked?', privacyText: 'OS, architecture, power, CPU, available RAM and disk, selected application and activity flags, plus NVIDIA memory, temperature and load where readable. Refresh only reads local connection state.',
      models: 'List providers', ids: 'Choose a provider for route IDs. No key copying or default model changes.', empty: 'No displayable IDs.', more: 'Showing the first 100 only.',
      loading: 'Reading connections…', saving: 'Saving…', querying: 'Checking routes. The peer may ask for approval…',
      unavailable: 'Could not read or save. Check Device Fleet and tool availability, then refresh.',
      readOnly: 'This profile is read-only. Not saved.', identity: 'Identity mismatch. Verify in Device Fleet and select again.',
      changed: 'Settings changed. Refresh and try again.', localOnly: 'Open locally as the owner.',
      notApproved: 'Request denied or timed out.', notExposed: 'Model listing not exposed.', notSelected: 'Select this peer first.',
      toolPaused: 'Fleet tool paused. Refresh later or check Plugins → Usage.', limit: 'Selection limit reached.',
      waiting: 'No selected peer online. The next heavy task will check again.',
      preview: 'Try selection', checking: 'Checking capacity. A peer may request approval…',
      trial: 'Try a generic CPU job. Runs read-only checks on selected online peers without dispatching work.',
      pick: 'Recommended: ', here: 'This computer', stopped: 'No recommendation', fit: 'Eligible',
      localBest: 'Local headroom is equal or better.', smallGain: 'Less than 25% extra headroom. Prefer local.',
      headroom: 'More headroom on the peer.', localIneligible: 'This computer did not meet the requirements.',
      noFit: 'No eligible device.', noBaseline: 'Unable to verify local resources.', noConnectedPeer: 'Selected peers are offline.',
      battery: 'On battery', unknownPower: 'Power unknown', unknownGPU: 'GPU state unknown', hot: 'GPU hot',
      busy: 'Busy', occupied: 'Another dispatch in progress', threads: 'Too few threads', ram: 'Low memory', disk: 'Low disk space',
      unknownShell: 'Shell not identified', stale: 'Stale reading', invalidSample: 'Unrecognized reading',
      cancelledOrTimedOut: 'Cancelled or timed out.', checkInProgress: 'Another check is running.',
    };
    const css = `
      .dcr{height:100%;overflow:auto;box-sizing:border-box;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.55;overflow-wrap:anywhere}
      .dcr main{max-width:720px;margin:auto;padding:clamp(16px,4vw,48px)}.dcr h1{font-size:24px;margin:28px 0 4px}.dcr h2{margin:0;font-size:16px}
      .dcr p{margin:6px 0}.dcr p,.dcr small,.dcr summary{color:var(--dsw-alias-label-secondary)}.dcr small{font-size:12px}
      .dcr section{padding:18px;margin:16px 0;border:1px solid var(--dsw-alias-border-l1);border-radius:15px;background:var(--dsw-alias-bg-layer-1)}
      .dcr .row,.dcr .actions,.dcr-open{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.dcr .row{justify-content:space-between}.dcr .actions{gap:6px}
      .dcr article{padding:16px 0 0;margin-top:16px;border-top:1px solid var(--dsw-alias-border-l1)}.dcr article small{display:block;font-variant-numeric:tabular-nums}
      .dcr button,.dcr-open{font:inherit;line-height:1.4;cursor:pointer;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:9px;padding:6px 11px}
      .dcr .primary,.dcr .on{color:var(--dsw-alias-state-business-primary);font-weight:600}.dcr .primary{border-color:currentColor}.dcr button:disabled{opacity:.58;cursor:default}
      .dcr button:not(:disabled):hover,.dcr-open:hover{background:var(--dsw-alias-bg-layer-2)}.dcr button:focus-visible,.dcr-open:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:3px}
      .dcr [role=alert]{color:var(--dsw-alias-state-error-primary);margin:14px 0}.dcr summary{cursor:pointer}.dcr details{margin-top:16px}
      .dcr progress{display:block;width:100%;height:4px;accent-color:var(--dsw-alias-brand-primary)}.dcr code{display:block;user-select:all}
      .dcr-open{display:inline-flex;flex-wrap:nowrap;gap:5px;white-space:nowrap;font-size:12px;padding:5px 7px}`;
    function Icon({ size = 17 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, 'aria-hidden': true },
        h('path', { d: 'M8 12h2c4 0 1-6 6-6m-6 6c4 0 1 6 6 6' }),
        ...[[2,9],[16,3],[16,15]].map(([x,y]) => h('rect', { key: y, x, y, width: 6, height: 6, rx: 1.5 })));
    }
    return { inject: ['slots','layout','locale'], apply(ctx) {
      ctx.effect(() => ctx.locale.register(key, { zh, en }));
      const t = ctx.locale.bind(key), go = id => ctx.layout.selectPanel(id);
      const subscribe = cb => ctx.locale.subscribe(cb), active = () => ctx.locale.getSnapshot().active;
      function Trigger({ wide }) {
        useSyncExternalStore(subscribe, active);
        return h('button', { className: 'dcr-open', type: 'button', title: t('title'), 'aria-label': t('title'), onClick: () => go(key) }, h(Icon), wide && t('short'));
      }
      function Panel() {
        useSyncExternalStore(subscribe, active);
        const [state, setState] = useState(null), [busy, setBusy] = useState('loading'), [error, setError] = useState('');
        const [list, setList] = useState(null), [trial, setTrial] = useState(null), proof = useRef(null), pending = useRef(null);
        async function request(args, signal) {
          const res = await fetch('/dsh-compute-router/v1', { signal, cache: 'no-store', credentials: 'same-origin', redirect: 'error',
            ...(args ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Dcr-Client': '1',
              ...(proof.current ? { 'X-Dcr-Proof': proof.current } : {}) }, body: JSON.stringify(args) } : {}) });
          if ([401,403].includes(res.status)) throw Error('localOnly');
          const value = await res.json();
          if (!res.ok) throw Error(value.error || 'unavailable');
          if (!args && !signal.aborted) proof.current = res.headers.get('X-Dcr-Proof');
          return value;
        }
        async function run(action, device, provider) {
          if (pending.current) return;
          const ctrl = pending.current = new AbortController(), signal = ctrl.signal;
          setBusy(action === 'models' ? 'querying' : action === 'preview' ? 'checking' : action ? 'saving' : 'loading');
          setError(''); setList(null); setTrial(null);
          try {
            const result = await request(action && { action, device, provider, revision: state.revision }, signal);
            if (signal.aborted) return;
            if (action === 'preview') setTrial(result);
            else if (action === 'models') setList({ ...result, device, provider });
            else {
              const next = action ? await request(null, signal) : result;
              if (action && result.enabled !== next.enabled) throw Error('changed');
              if (!signal.aborted) setState(next);
            }
          } catch (e) {
            if (!signal.aborted) {
              if (!['models','preview'].includes(action)) setState(null);
              setError(Object.hasOwn(en, e.message) ? e.message : 'unavailable');
            }
          } finally { if (pending.current === ctrl) { pending.current = null; setBusy(''); } }
        }
        useEffect(() => { void run(); return () => { pending.current?.abort(); pending.current = null; }; }, []);
        const p = id => h('p', null, t(id)), row = (...children) => h('div', { className: 'row' }, ...children);
        const button = (id, fn, disabled = false, primary = false) => h('button', { type: 'button', disabled: !!busy || disabled,
          onClick: fn, className: primary ? 'primary' : '' }, t(id));
        const peers = state?.peers ?? [], count = peers.filter(d => d.selected).length;
        const mode = !count ? 'local' : state.enabled ? 'auto' : 'paused';
        const label = id => id === 'local' ? t('here') : (peers.find(d => d.id === id)?.name || t('unnamed')) + ' · ' + id.slice(0, 8);
        const reason = code => t(!code ? 'fit' : Object.hasOwn(en, code) ? code : 'unavailable');
        const ready = state?.enabled && !state.error && peers.some(d => d.selected && d.online);
        function peer(d) {
          return h('article', { key: d.id }, row(h('div', null,
            h('strong', null, h('bdi', null, d.name || t('unnamed'))),
            h('small', { title: d.id }, d.id.slice(0, 8), ' · ', t(d.missing ? 'missing' : d.online ? 'online' : 'offline'),
              d.selected && h('span', { className: 'on' }, ' · ', t('selected')))),
          h('div', { className: 'actions' },
            state.enabled && d.selected && d.online && button('models', () => run('models', d.id)),
            d.selected ? button('remove', () => run('remove', d.id)) : button(count ? 'add' : 'first', () => run('add', d.id), !d.online || count >= state.limit, !count && d.online))),
          list?.device === d.id && h('div', { role: 'status' }, !list.items?.length ? p('empty') : list.provider ?
            list.items.map(id => h('code', { key: id }, id)) : h('div', null, p('ids'), h('div', { className: 'actions' }, ...list.items.map(id =>
              h('button', { type: 'button', key: id, onClick: () => run('models', d.id, id) }, id)))), list.truncated && p('more')));
        }
        return h('div', { className: 'dcr' }, h('main', null,
          row(h('button', { type: 'button', onClick: () => go(null) }, t('back')), button('refresh', () => run())),
          h('h1', null, t('title')), p('intro'),
          h('div', { role: 'status', 'aria-live': 'polite' }, busy && t(busy), busy && h('progress', { 'aria-label': t(busy) })),
          (error || state?.error) && h('div', { role: 'alert' }, t(error || state.error)),
          state && h('section', null, row(h('h2', { className: state.enabled ? 'on' : '' }, t(mode)),
            count > 0 && (state.enabled ? button('pause', () => run('pause')) : button('resume', () => run('resume'), !!state.error, true))),
            p(!count ? 'select' : !state.enabled ? 'inactive' : ready ? 'active' : 'waiting'),
            ready && h('div', null, p('trial'), button('preview', () => run('preview'), false, true)),
            trial && h('div', { role: 'status' }, h('p', null, h('strong', null, trial.decision === 'stop' ? t('stopped') :
              t('pick') + label(trial.device || 'local')), ' · ', reason(trial.reason)),
              ...trial.reports.map(r => h('div', { key: r.id }, h('bdi', null, label(r.id)), ' — ', reason(r.reason))))),
          state && !state.error && !peers.length && h('section', null, h('h2', null, t('none')), p('pair')),
          peers.length > 0 && h('section', null, row(h('h2', null, t('trusted')), h('small', null, t('count'), ' ', count, ' / ', state.limit)),
            p('detail'), ...peers.map(peer), count >= state.limit && p('limit')),
          !busy && row(button('plugins', () => go('plugins')), state && !state.error && button('fleet', () => go('fleet'), false, !peers.length)),
          h('details', null, h('summary', null, t('privacy')), p('privacyText'))));
      }
      ctx.slots.inject('main', () => {
        const panel = ctx.slots.register({ name: 'main', key }, Panel);
        const menu = ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: key, order: 19, label: () => t('title') }, Icon));
        const foot = ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({ name: 'sidebar.footer.action', id: key, order: 7, label: () => t('title') }, Trigger));
        return () => { foot?.(); menu?.(); panel?.(); };
      });
      ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: key + '-style' }, () => h('style', null, css)));
    } };
  },
});
