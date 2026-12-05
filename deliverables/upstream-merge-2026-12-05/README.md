# 2026-12-05 上游合并逐项说明

上游为 agentscope-ai/QwenPaw 的 main，从 0853f0cad 到 09b2bb76b，共 35 个提交，585 个文件有净变化。UGSci 合并前版本为 4d42671a7。下表按上游提交顺序排列，包含已在同一批更新中退役的临时改动。

| 序号 | 更新内容与分支处理 | 上游记录 |
| ---: | --- | --- |
| 1 | 分页历史中的问答配对。端到端检查按每条提示定位对应回答，避免翻页后把其他轮次的回复当作成功。Windows 沙箱的几个原生输出参数也显式初始化为零。 | [#8958 · a4e257cb5](https://github.com/agentscope-ai/QwenPaw/pull/8958) |
| 2 | Creator 升至 2.0.8。视频创作工作流让模型规划分段之间的连续性，更新镜头参考、项目文件与快照、审核和时间线预览，并补充前后端测试。Creator 继续走独立应用发布。 | [#8985 · 390de3e3d](https://github.com/agentscope-ai/QwenPaw/pull/8985) |
| 3 | Windows ACP 管道关闭测试。调整故障驱动和握手同步，避免测试在建立会话时卡住。 | [#8984 · d690c7f1c](https://github.com/agentscope-ai/QwenPaw/pull/8984) |
| 4 | 模型拒绝带媒体的请求时，识别通用 bad request 并尝试移除媒体后重试；明确属于尺寸限制的情况仍按原有恢复顺序处理。 | [#8920 · 2ddb72b36](https://github.com/agentscope-ai/QwenPaw/pull/8920) |
| 5 | 驱动配置刷新时比较前后内容。配置一致时跳过运行时元数据同步，并保留分支对并发替换和重连的处理。 | [#8990 · 2dd878ba4](https://github.com/agentscope-ai/QwenPaw/pull/8990) |
| 6 | 鼠标选中回复文字后，在松开鼠标时显示引用入口，减少拖选过程中的干扰；行内数学公式中的渲染空白不再制造多余换行。 | [#8983 · 43802e0c6](https://github.com/agentscope-ai/QwenPaw/pull/8983) |
| 7 | 修复 Windows 扩展长度路径拼接 SQLite URI 后导致新建对话返回 500。桌面验证同时探测端口文件和运行时记录，记录就绪探测、页面错误及失败截图。保留 UGSci 原生窗口回执。 | [#8994 · 93e63cc5f](https://github.com/agentscope-ai/QwenPaw/pull/8994) |
| 8 | 恢复备份期间阻止受影响的智能体启动或接单；恢复共享密钥或技能池时扩大保护范围，释放文件句柄后再恢复。分支继续只把实际停下的智能体加入重启名单。 | [#8997 · 14e48d142](https://github.com/agentscope-ai/QwenPaw/pull/8997) |
| 9 | 飞书表格卡片保留围栏代码块。代码里的竖线等字符不再被当作表格分隔符拆开。 | [#8946 · decec5e6f](https://github.com/agentscope-ai/QwenPaw/pull/8946) |
| 10 | 聊天中途追加指令的附件预览使用正确的资源地址。当前轮次和重放历史都可以呈现这类附件。 | [#9000 · 5684e9e1d](https://github.com/agentscope-ai/QwenPaw/pull/9000) |
| 11 | 上游 Agent Kanban 清单补发 0.1.2 标记。本分支已有 0.1.5，保留较高版本及应用独立发布入口。 | [#9001 · d9be1ec54](https://github.com/agentscope-ai/QwenPaw/pull/9001) |
| 12 | 平台扫码登录区分二维码过期、取消与账号会话真正失效；遇到 401 时复查账号再决定是否清除登录态。手机接入页面也更新了状态和操作提示。 | [#8999 · c70d81770](https://github.com/agentscope-ai/QwenPaw/pull/8999) |
| 13 | 终端面板关闭时禁用拖拽调整大小，避免隐藏的分隔条截获鼠标操作。 | [#8739 · 1976d29d2](https://github.com/agentscope-ai/QwenPaw/pull/8739) |
| 14 | 上游更新 Discord、Telegram、Codex 和 Qoder 的发布版本，测试改为读取清单版本。本分支沿用自己的版本序列，Codex、Qoder 均保留 1.0.2。 | [#9003 · 6eea07b32](https://github.com/agentscope-ai/QwenPaw/pull/9003) |
| 15 | 夜间完整测试复用桌面构建工作流，并把桌面作业结果纳入汇总；发布模式由主入口执行桌面构建，避免重复构建。 | [#9020 · 82bf303f5](https://github.com/agentscope-ai/QwenPaw/pull/9020) |
| 16 | 上游为 beta.2 增加从已验证桌面成品恢复发布的临时流程。本次范围内后续第 26 项已将该临时入口退役。 | [#9041 · 65eba10cb](https://github.com/agentscope-ai/QwenPaw/pull/9041) |
| 17 | 恢复处理可以用带终止标记的异常说明已无法继续。外层循环识别该标记，保留失败原因并结束重复恢复。 | [#8957 · ee6b5ffc8](https://github.com/agentscope-ai/QwenPaw/pull/8957) |
| 18 | 打开带 q 参数的新聊天链接会预填草稿，可以编辑后自行发送。导入完成清除地址中的 q，保留其他参数和此前的草稿。 | [#8998 · ee9a3d2ab](https://github.com/agentscope-ai/QwenPaw/pull/8998) |
| 19 | 宽 Markdown 表格可横向滚动，单元格里的行内命令保持完整，减少异常行高。大表继续虚拟化渲染，文件预览也提供可键盘聚焦的滚动容器。 | [#9023 · 2e99db53e](https://github.com/agentscope-ai/QwenPaw/pull/9023) |
| 20 | 聊天消息区支持键盘滚动。点击普通消息内容可将焦点交给滚动区域，同时保留链接、按钮、输入控件的交互。 | [#8986 · 0e7a2ec57](https://github.com/agentscope-ai/QwenPaw/pull/8986) |
| 21 | 中途追加指令使用兼容方式生成客户端消息 ID，在环境不提供 crypto.randomUUID 时也能提交。 | [#9036 · 566a04955](https://github.com/agentscope-ai/QwenPaw/pull/9036) |
| 22 | 插件发布链接通过桌面宿主的外链打开接口交给系统浏览器。 | [#8982 · 7825f869e](https://github.com/agentscope-ai/QwenPaw/pull/8982) |
| 23 | 设置中心、平台接入等其他外部链接也统一使用桌面外链打开方式，补充工具测试和代码检查。 | [#9046 · f9fe1ec6e](https://github.com/agentscope-ai/QwenPaw/pull/9046) |
| 24 | 输入框中的长模型名称按可用宽度截断并显示省略号；本分支适配到实际使用的模型选择按钮，并保留移动端已有的宽度限制。 | [#9037 · 93ab447a0](https://github.com/agentscope-ai/QwenPaw/pull/9037) |
| 25 | 批量读取聊天上下文的修订链和对象。判断某轮是否存在可用修订时使用轻量查询，减少重复读取和反序列化。 | [#9034 · 6aa48cfc6](https://github.com/agentscope-ai/QwenPaw/pull/9034) |
| 26 | 上游核心版本升至 2.3.1b3，并移除第 16 项的 beta.2 临时恢复入口。本分支本来已处于该核心版本。 | [#9047 · 96002c054](https://github.com/agentscope-ai/QwenPaw/pull/9047) |
| 27 | 重做确认和审批交互，覆盖聊天审批队列、Computer Use 授权、备份恢复、插件与技能管理等。文案说明具体操作和后果，部分破坏性动作增加明确确认，提交中防止重复操作。 | [#8859 · f41f79db0](https://github.com/agentscope-ai/QwenPaw/pull/8859) |
| 28 | 侧栏快速切换会话时跟踪目标、请求归属和切换代次。取消、后退或新切换会使过期发送失效；提交获接收时才清理匹配的草稿和附件，保留后来输入的内容。 | [#9033 · 410cac6e9](https://github.com/agentscope-ai/QwenPaw/pull/9033) |
| 29 | 插件版本门禁比较实际构建 ZIP 的内容摘要与版本，并支持只读预检。适配分支自己的发布仓库基线、应用排除和独立市场发布。 | [#9032 · c81779db0](https://github.com/agentscope-ai/QwenPaw/pull/9032) |
| 30 | CLI 清理子进程超时时输出最后完成的阶段，便于区分命令执行、资源清理和退出卡住。保留 Windows 的启动时间预算。 | [#9031 · 4224c5ef9](https://github.com/agentscope-ai/QwenPaw/pull/9031) |
| 31 | 阿里云 Token Plan 接入决策模型路径，覆盖提供商选择、模型能力、治理工具和会话思考配置。 | [#9021 · 11894405e](https://github.com/agentscope-ai/QwenPaw/pull/9021) |
| 32 | 缺少 channel 字段的请求也能解析工作区会话身份，避免旧调用方因缺少可选信息而报错。 | [#9062 · ed4a508f7](https://github.com/agentscope-ai/QwenPaw/pull/9062) |
| 33 | 打开仍在启动的 PawApp 时，根据后端明确的发现中或注册中状态等待并重试。超时提供重试入口，禁用、卸载或真正失败的应用按对应状态处理。 | [#9042 · 1c2c0809b](https://github.com/agentscope-ai/QwenPaw/pull/9042) |
| 34 | 旧聊天迁移只保留最后一轮真实运行状态。较早轮次仍可查看和搜索，不能从缺少真实状态的轮次分叉；迁移后的新轮次照常使用。新增单库离线清理工具，默认预览，实际回收须先停用数据库并备份。本次未对用户历史执行清理。 | [#9064 · c3448a5c1](https://github.com/agentscope-ai/QwenPaw/pull/9064) |
| 35 | README 更换控制台聊天截图，反映新版界面。 | [#9066 · 09b2bb76b](https://github.com/agentscope-ai/QwenPaw/pull/9066) |

## 自有行为核对

- 聊天页在同一条提交路径中保留 @ Agent、直接指派／共同协作、消息排队、引用快照和当前会话身份，并加入上游的切换代次校验。已提交的引用和后来新增的引用分开处理，网络请求获接收时仅清理匹配的草稿与附件。
- 专家界面沿用原有导航、会话所有者解析和历史正文加载。保留专家群消息卡、单专家重试、联系人入口、文件工作区和 UGSci 设置中心。两份 UGSci 插件源码、固定前后端测试清单及主发布入口均没有本轮差异。
- 应用中心保留已安装、禁用、故障、依赖确认和更新后的路由注册。打开应用用应用 ID 查询后端，区分仍在发现、正在启动和不可用。真实页面、替换接口、运行时注册和 OpenUI 等关联测试共 90 项通过。
- 保留签名更新包内容校验、内置插件白名单、原生 Windows 界面回执、可用备份与恢复流程。夜间构建按分支版本准备 wheel 的 OpenUI 与运行中心资源，插件 ZIP 生成按目录和清单类型排除应用，再核对实际 ZIP。
- 回归实际构建并打开测试 wheel、sdist 与插件归档，检查应用、宠物和可视化本地测试数据的排除。历史库清理工具使用临时测试库验证，用户会话未执行迁移清理。

## 专家会话生产构建门禁

同机 Chrome，合并前后交替各五个全新浏览器上下文。下表单位均为毫秒。六项均通过原绝对和相对预算。[逐次采样与实际门槛](expert-chat-performance.json)

| 指标 | 合并前中位数 | 合并后中位数 |
| --- | ---: | ---: |
| 首条会话可见 | 2103 | 2064 |
| 点击到目标历史正文可见 | 406 | 412 |
| 联系人 | 20 | 21 |
| 历史标签 | 14 | 14 |
| 新建群聊弹窗 | 43 | 43 |
| 文件工作区 | 75 | 77 |
