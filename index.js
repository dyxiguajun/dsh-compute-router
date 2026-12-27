import S from '@deepseek-ai/schemastery';
import { actions, createRouter, primary } from './lib/router.js';
import { apps, architectures, systems } from './lib/probe.js';
import { panelHandler } from './lib/panel.js';

export const Config = S.object({
  enabled: S.boolean().default(false).volatile(),
  source: S.string().default('').volatile(),
  devices: S.array(S.string()).default([]).volatile(),
});
export const inject = ['tools', 'systemPrompt'];

const hint = 'Keep small work local. Unless the user chooses a device, check fleet_route before heavy jobs. Only use the recommended remote when compatible and authorized, via fleet_run with its taskId; verify outputs. Stop on refusal or uncertain submission.';

export function toolFor(router) {
  const enumOf = values => ({ type: 'string', enum: values });
  return {
    // Device Fleet blocks remote raw invocations of fleet_* management tools.
    name: 'fleet_route', host: 'independent',
    description: 'Compare eligible devices by read-only shell probes. Does not submit work. status: selected peers, no probe. Only on explicit request: pause routing or list model route IDs on one selected device.',
    parameters: { type: 'object', additionalProperties: false, required: ['action'], properties: {
      action: enumOf(actions), os: enumOf(systems), arch: enumOf(architectures),
      app: { ...enumOf(apps), description: 'Required program. Defaults: render → Blender, transcode → FFmpeg.' },
      threads: { type: 'integer' }, ramMiB: { type: 'integer' }, diskGiB: { type: 'integer' },
      vramMiB: { type: 'integer', description: 'Required free NVIDIA VRAM, positive for CUDA work. Zero for CPU work.' },
      device: { type: 'string', description: 'models only: selected ID from status.' },
      provider: { type: 'string', description: 'models only: omit to list providers, then use the exact ID.' },
    } },
    output: { schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
      render: (_, value) => [{ type: 'text', text: value.text }] },
    async execute(args, exec) { return { text: JSON.stringify(await router.run(args, exec)) }; },
  };
}

export function apply(ctx, config) {
  const lifetime = new AbortController();
  const router = createRouter(ctx, config, lifetime.signal);
  ctx.effect(() => () => { lifetime.abort(); router.gate.clear(); });
  ctx.on('tools/execute', router.gate.execute);
  ctx.effect(() => ctx.tools.register(toolFor(router)));
  ctx.effect(() => ctx.systemPrompt.section({
    name: 'dsh-compute-router:placement', order: ctx.systemPrompt.getSectionOrder('TOOL_SUBAGENT'), interpolate: false,
    text: ({ session } = {}) => router.enabled() && primary(session) ? hint : '',
  }));
  ctx.inject(['webServer'], web => {
    web.effect(() => web.webServer.register({ kind: 'exact', path: '/dsh-compute-router/v1',
      auth: 'required', handler: panelHandler(router) }));
  });
}
