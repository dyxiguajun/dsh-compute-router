<p align="center">
  <img src="icon.svg" width="72" alt="DSH Compute Router">
</p>

<h1 align="center">DSH Compute Router</h1>

<p align="center">Compare this computer with trusted peers before starting a build, render or transcode.</p>

<p align="center">
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-347842?style=flat&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js"></a>
  <a href="lib/router.js"><img src="https://img.shields.io/badge/JavaScript-364154?style=flat&amp;logo=javascript&amp;logoColor=white" alt="JavaScript"></a>
  <a href="client.js"><img src="https://img.shields.io/badge/React-164A63?style=flat&amp;logo=react&amp;logoColor=white" alt="React"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="README.md">简体中文</a> ·
  <a href="https://github.com/dyxiguajun/dsh-compute-router/releases/latest">Releases</a> ·
  <a href="https://github.com/dyxiguajun/dsh-compute-router/actions/workflows/test.yml">Tests</a> ·
  <a href="LICENSE">MIT</a> ·
  <a href="#built-with">Built with</a>
</p>

<p align="center">
  <img src="docs/images/panel-en.png" width="680" alt="Two example devices and a trial recommendation">
  <br><sub>Plugin panel rendered with sample devices and a simulated recommendation. No task was sent.</sub>
</p>

**The initiating computer can win.** A server, laptop, desktop or workstation can be on either side. No Room or dedicated worker daemon is required.

## Quick start

1. Pair privately with [Device Fleet](https://github.com/sgzxs/dsh-device-fleet) on both computers. Confirm that your peer is online in Fleet. It handles transport, including existing LAN or Tailscale connectivity. Network reachability alone does not grant access.
2. On the computer where you start chats, paste this package URL into DSH's plugin installer and follow its activation instructions:

   ```text
   https://github.com/dyxiguajun/dsh-compute-router/releases/download/v0.1.0/dsh-compute-router-0.1.0.tgz
   ```

3. As the local owner, open **Compute** at the foot of the sidebar or **More → Compute router**. Verify the device name and ID, then click **Select and start**. That's the only routing setting you need. No IP, model key or performance tuning. If either computer should initiate work, install and configure the router on both independently.

Optional: **Try selection** compares a generic CPU task and explains the outcome. It runs fixed read-only commands on selected online peers, which may ask for approval. It does not send your files, issue a ticket or start a job. **Refresh connections** only reads local Fleet state.

## Use it

> Compare machines for this Linux x64 build. Explain the choice without starting it.

> Transcode the video on a suitable machine. Keep the source intact, bring the output back and verify it.

You can specify a machine or ask to stay local. **Pause selection** retains your choices without disconnecting peers. **Deselect** does not unpair. Removing the last selection returns to local-only mode. Pausing or uninstalling does not cancel submitted jobs. New peers never opt themselves in.

## How it works

The plugin adds a main-chat instruction and a tool. It is **agent-assisted placement, not a queue or a command interceptor**. When enabled, the agent is instructed to call `fleet_route` for heavy work unless you specify a machine. Small tasks stay local. There is no background polling.

1. Match selected IDs to the verified Fleet roster. Check up to four connected peers and this computer. Filter by OS, architecture, required application, power, load and resource needs. Defaults: 2 logical threads, 4096 MiB available RAM and 10 GiB free disk. Rendering defaults to Blender, transcoding to FFmpeg.
2. Exclude battery power, known competing work, CPU ≥ 65%, reported GPU load ≥ 20% or GPU temperature ≥ 75°C, among other checks. Positive VRAM requirements need verified free NVIDIA memory.
3. Compare available CPU, RAM and optional GPU headroom relative to requirements. If this computer qualifies, the remote score must be at least 25% higher. This is a transfer-saving heuristic, not a speed prediction.
4. Return `local`, `remote` or `stop`. Offline peers are not probed. With no connected peers, only proceed locally if safe and compatible. Denial, ambiguous identity, unreliable samples or timeouts stop the check. Do not retry uncertain submissions without reconciliation.

The tool **never submits a job**. The agent must verify software versions, actual resource needs, transfer cost and authorization, then use Device Fleet to execute, retrieve and verify results. This depends on model tool use and each side's policies. Long-running jobs remain subject to Fleet timeouts. Remote recommendations include a single-use `taskId` valid for the originating session and selected device for up to 90 seconds from sampling. This is not an access grant or a distributed lock. Only tagged `fleet_run` calls use it; manual calls retain their normal policy.

## Privacy and compatibility

- Only the local owner can use the settings panel. The DSH profile stores the originating ID, selected peer IDs and enabled state. Keep per-call approvals. There is no need to grant unrestricted shell or filesystem access.
- Fixed probes report OS, architecture, power, resources, busy and application flags. They do not transmit process lists or projects. Device IDs and resource summaries from chat checks enter the model context. DSH and Fleet may record tool calls under their own policies.
- **List providers** explicitly requests exposed DSH routing IDs, not installed weights. It does not request keys or edit a peer's model settings.
- Targets DSH `^0.3.0-rc.5` and Device Fleet `1.20.9` tool formats. Enable only one automatic placement plugin. If no peer appears, check the pairing and connection in Device Fleet, then refresh. On denial or timeout, inspect the target's approval and job state first.
- Probe paths: Bash on Linux and macOS, PowerShell on Windows, x64 or arm64. Restricted shells, multiple shell tools, nonstandard installations or containers can prevent detection. Linux without battery information is treated as fixed power. macOS available memory estimates free and inactive pages.
- Single-GPU telemetry requires `nvidia-smi` in a standard location. No VRAM estimates for Apple, AMD, Intel or multi-GPU setups. CPU tasks can still qualify without discrete GPU readings. Program presence is not version or runtime verification.

## Built with

| Feature | Implementation |
| --- | --- |
| Panel | The [React client](client.js) lists paired peers and shows trial results. |
| Capacity | The [probe](lib/probe.js) checks available resources. The [selector](lib/choose.js) compares eligible devices. |
| Routing | The [router](lib/router.js) checks the saved selection before using [Device Fleet](lib/fleet.js). |

## Develop

Use Node.js 22+ in a checkout:

```sh
npm ci --ignore-scripts
npm test
npm pack --ignore-scripts
```

Tests include a read-only sample on the current OS and simulated Fleet calls. No paired device, API key or real job is needed. See [selection](lib/choose.js), [probes](lib/probe.js) and [Fleet adapter](lib/fleet.js). Remove invitations, IDs, addresses, credentials and personal paths before sharing logs.
