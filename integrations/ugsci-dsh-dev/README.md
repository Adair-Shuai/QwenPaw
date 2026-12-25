# UGSci × DeepSeek Harness 本机开发示例

本机验证环境为 Windows、DeepSeek Harness Desktop 0.3.0-rc.1 和 QwenPaw 的 Python 3.11 虚拟环境。示例直接调用仓库里的 [UGSci 单位换算](../../plugins/bundle/ugsci/domain/deterministic/units.py)，无需启动 QwenPaw 后端或构建控制台。

## 上手

1. 双击 `start.cmd` 启动独立的 DSH Web。默认只监听本机 3186 端口。如果浏览器没有弹出，使用终端输出的完整本地链接，勿分享其中的访问参数。
2. 要在聊天中试用，请给开发环境单独配置测试模型。用脱敏样例提问，例如「请调用 mcp__ugsci__convert_units，把 12 MPa 换成 bar，返回工具原始结果」。在工具记录中核对调用和 120 bar 的结果。
3. 在启动终端按 Ctrl+C 停止服务。修改 Python 文件后，重新启动加载新代码。端口被占用时可以在此目录的 PowerShell 运行 `.\start.cmd --port 3187`。

## 每次改代码

用 VS Code 打开 `UGSci-DSH.code-workspace`，修改 [server.py](server.py) 中的工具或新增 `@server.tool()` 函数，按 Ctrl+Shift+B 运行离线测试。在“终端 → 运行任务”中选择“启动 DSH Web”进行交互验证。

也可以直接在本目录运行 `.\start.cmd --test`。此命令检查 DSH 配置，启动真实的 MCP 子进程，列举工具并检查换算成功和量纲错误。测试不调用模型。新增工具后，请在 [dev.py](dev.py) 的 `check_tool` 中补充调用样例。

## 开发环境和边界

- 脚本调用 `%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd`。桌面端升级后，先运行离线测试，确认命令路径与配置仍然有效。
- 每次启动由 `dev.py` 生成 MCP 配置，并关闭额外的 DeepSeek 会话日志上传。模型请求依然可能发送提示词和工具结果。不会复制日常桌面版的模型凭据，启动时移除继承的 `DSH_*` 和 `DEEPSEEK_*` 变量。
- 本地开发数据在仓库 `.codex-tmp/ugsci-dsh-dev/` 内，包含 `home`、`workspace`、`temp` 和生成的配置文件。此目录已被 Git 忽略，可能含开发凭据，请勿打包、上传或存放唯一副本。只在开发进程设置 `DSH_HOME`。独立配置不提供操作系统级安全隔离。
- 此示例只验证 DSH 调用 UGSci 的方向。若要从 QwenPaw 调用 DSH，需要另做 Harness 后端插件。

参考本机版本的 [CLI](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.1/apps/cli/reference/README.zh.md)、[MCP 管理器](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.1/packages/mcp/mcp-manager/README.zh.md) 与 [Cordis 插件开发](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.1/docs/user/develop/basic/index.zh.md)。
