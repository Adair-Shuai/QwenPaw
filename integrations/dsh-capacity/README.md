# UGSci 库容评估工作台与智能体 1.1.0

桌面版请使用 `UGSci-Capacity-Plugin-1.1.0-win64.zip`。完整解压到固定路径，在 DSH「插件 → 添加插件」中填入包含 package.json 的目录。启用后，点击左侧「库容评估」即可进入项目列表。原来用安装脚本注册的用户先用旧版卸载脚本解除挂载。使用插件管理器安装过 1.0.1 的用户可先停用插件，再用新版替换原目录的程序文件，重新启用。

「返回会话」回到当前对话。切换面板时未保存的表单暂存在内存中，重载或退出前请点击保存。模型调用可能发送选定的资料。项目按 DSH 配置保存在 `extensions/ugsci-capacity/<profile>/project-data` 中。

## 原生面板开发

在仓库根目录运行 `python -B integrations/dsh-capacity/bundle.py`。构建需要 Node、console 的 esbuild、本机 Python 和 PyYAML，以及 dist 中经校验的 1.0.0 离线运行包。开发期间可用 `node integrations/dsh-capacity/native.mjs <已解压插件目录>` 单独编译前端。完整发布以生成的 ZIP 为准。

## 旧版脚本安装方式（1.0.0）

适用 Windows x64 上的 DeepSeek Harness，针对桌面版 0.3.0-rc.1 开发。包含 Python 3.11.9、计算服务、前端和专业指令。无需 QwenPaw、Node 或另装 Python。仅在自己的本地 DSH 实例使用，项目按 DSH home 和 profile 分隔，同一 profile 的使用者共享数据。

## 安装

1. 完整解压到短路径，例如 D:\Capacity。先运行过一次 DeepSeek Harness 桌面版并退出。不要在 ZIP 内直接双击脚本。
2. 双击 Install.cmd。安装器会校验清单，将程序放到 DSH_HOME 下的 extensions/ugsci-capacity/desktop，备份配置后在 profiles/desktop/cordis.patch.yml 追加本地插件。默认 DSH_HOME 为用户目录下的 .dsh。此 ZIP 通过脚本安装，无需提交到插件市场。
3. 重启 DSH，新建会话，在模式列表选择「库容评估」，输入“打开工作台”。也可以在标准模式输入“请使用 ugsci-capacity 技能，调用 ugsci_capacity_open 打开库容评估工作台”。工作台使用系统浏览器，使用期间请保持 DSH 运行。不要转发浏览器地址。
4. 使用 DSH Web 的用户先初始化 web profile，在解压目录的 PowerShell 中运行 `.\Install.cmd --profile web`。自定义数据目录可以加 `--home "D:\DSH Home"`。其他系统或其他版本请先在独立 profile 验证。

## 使用

- 新建评估后导入资料，检查来源和口径，添加单元并逐步计算。导出报告前重新计算发生过变更的项目。支持 Word、HTML、Markdown、JSON、ZIP。资料留在 extensions/ugsci-capacity/对应配置名/project-data。升级或迁移电脑前请关闭 DSH 并备份该目录。
- 使用评估助手和方法审查会把相关项目内容和选定资料片段交给 DSH 默认模型。先确认数据允许发送。未配置模型时可手动录入和计算。插件不复制模型密钥，未附带标准全文、其他专家、个人记忆或旧项目。
- 聊天评估使用 ugsci_capacity_schema 查询模板，再通过 ugsci_capacity_evaluate 计算显式提供的数据。聊天计算不写入工作台。计算结果需要工程师结合原始资料复核。
- 卸载前请保存报告和重要会话内容，退出 DSH，双击 Uninstall.cmd。自定义安装时带上原参数。仅解除挂载，保留项目、安装文件和配置备份。移除专用模式会影响相关会话恢复，重新安装相同模式后再打开。若 DSH 升级后无法加载，请先解除挂载并核对版本。
