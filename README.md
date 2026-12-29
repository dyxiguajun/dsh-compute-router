<p align="center">
  <img src="icon.svg" width="72" alt="DSH Compute Router">
</p>

<h1 align="center">算力路由 · DSH Compute Router</h1>

<p align="center">编译、渲染或转码之前，先看看本机和已配对的电脑哪台更合适。</p>

<p align="center">
  <a href="package.json"><img src="https://img.shields.io/badge/Node.js-347842?style=flat&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js"></a>
  <a href="lib/router.js"><img src="https://img.shields.io/badge/JavaScript-364154?style=flat&amp;logo=javascript&amp;logoColor=white" alt="JavaScript"></a>
  <a href="client.js"><img src="https://img.shields.io/badge/React-164A63?style=flat&amp;logo=react&amp;logoColor=white" alt="React"></a>
</p>

<p align="center">
  <a href="#开始使用">开始使用</a> ·
  <a href="README.en.md">English</a> ·
  <a href="https://github.com/dyxiguajun/dsh-compute-router/releases/latest">下载安装包</a> ·
  <a href="https://github.com/dyxiguajun/dsh-compute-router/actions/workflows/test.yml">测试状态</a> ·
  <a href="LICENSE">MIT</a> ·
  <a href="#技术栈与源码">技术栈与源码</a>
</p>

<p align="center">
  <img src="docs/images/panel-zh.png" width="680" alt="两台示例设备与一次试算推荐">
  <br><sub>插件面板预览。设备与推荐结果为演示数据，未派发任务。</sub>
</p>

**发起对话的电脑也参与比较**，不按品牌、系统或设备类型决定谁更强。

例如：写代码时留在本机；全量编译时，空闲的 Linux 主机可能更合适；需要 macOS 工具链时，另一台 Mac 也可以是执行端。两台设备条件接近时，优先省去搬运文件的开销。

## 开始使用

**已有在线的设备联邦成员？只需在发起端安装本插件，打开「算力路由」，在目标旁点「选用并开启」。** 不用进房间，不用在这个插件里填 IP、端口、模型密钥或性能参数。

1. **先连接。** 两端启用 [设备联邦（Device Fleet）](https://github.com/sgzxs/dsh-device-fleet)，通过设备邀请码私下配对，确认对方在线。网络由设备联邦管理，可利用已有局域网或 Tailscale 连接。仅能互相 ping 通不等于已配对。
2. **只在发起对话的电脑安装算力路由。** 将下方地址粘贴到 DSH 插件管理的安装入口，按 DSH 的提示应用变更。另一端不需要装本插件。如果两端都想发起选机，可以分别安装和选择。

   ```text
   https://github.com/dyxiguajun/dsh-compute-router/releases/download/v0.1.0/dsh-compute-router-0.1.0.tgz
   ```

3. **选一台可信电脑。** 在本机以拥有者身份打开侧栏底部「算力」或「更多 → 算力路由」。核对名称和设备 ID，点「选用并开启」。默认只用本机，可选最多 4 台对端；新配对的设备不会自动选中。

可选：点 **「试算一次」**。它用通用 CPU 需求比较当前资源，显示推荐设备及原因，不传项目、不发执行票据、不提交作业。目标端可能要求批准固定只读命令。只点「刷新连接」不会运行这些命令。

## 日常怎么用

直接在普通主对话里说明任务，例如：

> 先比较哪台电脑适合编译这个 Linux x64 项目，只告诉我原因，不要执行。

> 用可用设备转码这个已授权的视频，保留原文件，完成后把结果取回并检查。

也可以明确说「只在本机执行」。**暂停选机**保留候选名单并停止新的自动检查；**取消选用**只从候选中移除，不会解除配对。移除最后一台即回到仅本机。暂停和卸载都不会取消已经提交的作业。

## 如何选择

| 步骤 | 规则 |
| --- | --- |
| 何时检查 | 只在主动试算或主对话调用 `fleet_route` 检查重任务时采样。轻任务不比较，无后台轮询。 |
| 先看能不能做 | 核对配对身份、连接、系统、架构、所需程序、供电和可用资源。默认 2 个逻辑线程、4096 MiB 可用内存、10 GiB 可用磁盘；渲染默认检查 Blender，转码默认检查 FFmpeg。 |
| 再看是否适合 | 跳过电池供电、已知占用、CPU ≥ 65%、已读到的 GPU 负载 ≥ 20% 或温度 ≥ 75°C 等情况。指定显存需求时必须读到足够的 NVIDIA 可用显存。 |
| 最后比较 | 按需求计算 CPU、内存和可选显存余量。本机合格时，远端余量评分至少高出 25% 才推荐外发。这是启发式门槛，**不是**预测快 25%。 |
| 未通过 | 离线候选不参与；无在线候选时只建议在兼容、安全的前提下留在本机。拒绝、超时、身份异常或无法可靠比较时停止，不自动排队、重跑或改用其他通道。 |

**选机不是作业调度服务。** 插件向主对话提供工具和提示，不强制拦截每条命令。`fleet_route` 返回 `local`、`remote` 或 `stop`，自身不提交任务。由 Agent 核实软件版本、输入、传输成本和权限，再通过设备联邦执行、取回并校验结果。适用性取决于模型是否使用工具和两端策略。长作业仍受设备联邦的超时和运行机制限制。

## 权限与数据

- 候选配置保存在当前 DSH 配置中，包含本机与已选设备的 ID 和启用状态。配对、目标端授权、文件目录和网络由设备联邦负责。只选择自己信任的设备，保留逐次审批，不必开放全部命令或目录。
- 固定检查只返回系统、架构、供电、资源、忙闲和部分程序标记，不上传项目内容或进程列表。对话中的检查结果含设备 ID 和资源摘要，会进入该对话的模型上下文。DSH 和设备联邦可能按各自设置记录工具调用。
- 「查看模型来源」按需查询目标端公开的 DSH Provider / 模型路由 ID；不等于已下载的权重，不读取密钥或修改默认模型。目标不提供列表时无法查看。
- 远端建议附同一会话、同一目标一次可用的 `taskId`，自采样后最多 90 秒。它不是授权或跨机器锁，只约束带该标识的 `fleet_run`。手动 Fleet 调用仍受其原有策略控制。

## 兼容与排查

- 面向 DSH `^0.3.0-rc.5`，按 Device Fleet `1.20.9` 的工具接口开发。面板仅限本机拥有者，不能从另一台电脑远程打开进行配置。若已有其他自动选机插件，请仅启用其中一个。
- 支持的采样路径：macOS / Linux 的 Bash 和 Windows 的 PowerShell，x64 / arm64。需要系统命令可用；特殊沙箱、容器、精简系统、非标准软件安装位置或双 Shell 可能无法识别。Linux 无电池信息时按固定供电处理，macOS 可用内存按空闲与非活跃页估计。
- 当前仅识别标准位置 `nvidia-smi` 可读的单卡数据。不推测 Apple、AMD、Intel 或多卡系统的可用显存；这不影响没有显存要求且资源可验证的 CPU 任务。未检测到应用不代表它没安装。
- **列表空白或离线？** 先在「设备联邦」确认两端已配对、在线，返回后点「刷新连接」。**被拒绝或超时？** 检查目标端审批和原任务状态，不要直接重复提交。

## 技术栈与源码

| 功能 | 实现 |
| --- | --- |
| 设备面板 | [React 客户端](client.js) 展示已配对设备、候选状态和试算结果。 |
| 资源比较 | [探测模块](lib/probe.js) 读取资源状况，[选机逻辑](lib/choose.js) 对符合条件的设备评分。 |
| 任务路由 | [路由模块](lib/router.js) 核对已选设备，再通过[设备联邦接口](lib/fleet.js)通信。 |

## 贡献

使用 Node.js 22+，在源码目录运行：

```sh
npm ci --ignore-scripts
npm test
npm pack --ignore-scripts
```

测试会在运行机执行一次固定的只读资源采样，其余测试模拟设备联邦，不需要配对、密钥或真实任务。规则在 [choose.js](lib/choose.js)，采样在 [probe.js](lib/probe.js)，设备适配在 [fleet.js](lib/fleet.js)。提交问题请去掉邀请码、设备 ID、地址、凭据和私人路径。
