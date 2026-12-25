# UGSci Petrel Bridge

Windows x64，Petrel 2022.2，.NET Framework 4.8。此目录是 Petrel 进程内的 Ocean 插件。QwenPaw 端的工具定义和 FlowForge 示例见 [对话与填参指南](../../plugins/bundle/petrel/README.md) 和 [流程搭建指南](../../plugins/bundle/petrel/FLOWFORGE.md)。两端分开安装，主程序不内置此安装包。

## 1.5.1 的命令检查

`commands.list` 仍只列出目录。某些命令在查询可用性时就可能使工程出现未保存标记。桥接对已复现的 `Slb.Petrel.ResEng.Commands.SplittingAndGroupingSubjectSettingsDialog` 在查找前拦截检查和调用，返回 `COMMAND_UNSAFE_PROBE`。请按错误回执中的原始命令 ID 核对。

其他命令在查找、创建上下文、评估可用性及读取选择前后核对工程身份、可写状态和未保存标记。全局命令仍可在无工程时检查。已打开的工程若原有修改未保存或状态不可读，返回 `COMMAND_STATE_UNVERIFIED`。检查期间状态改变时返回 `COMMAND_STATE_CHANGED`。这两种情况都会停止调用。桥接不会重置标记、保存或撤销工程，请先在 Petrel 中核对发生了什么。

若当前上下文无法评估命令，`COMMAND_CONTEXT_UNAVAILABLE` 会给出阶段和异常类型。请核对当前工程、活动窗口及选择后再决定是否单独复查该命令。检查回执中的 `verified=true` 仅表示取得当时的可用性，无法证明没有其他副作用。命令调用仍限已启用的 `SimpleCommand`，需人工批准并再次核对。调用返回的 `invoked=true`、`verified=false` 表示仍需独立核实实际结果。

## 1.5.0 的数模与后处理接口

独立工作台 1.17.1 可继续使用兼容桥接提供的传统结果。新增的方案配置检查和 ProjectResults 查询需要 Petrel 进程已加载 1.5.0 或更高版本的开发包。仅更新工作台不会替换运行中的 DLL。开发包未签名，安装前按单位的 Ocean 插件规则验证来源，在可安全重启的测试环境安装。

- `cases.status` 对 ECLIPSE 100 和 300 另查工程是否有保存位置、导出位置、可见的模型/物性/流体/初始条件/开发策略及运行设置。每项为存在、未找到或无法读取。此检查不做数值验证。若明确为未保存工程且导出位置为空，`cases.run` 和 `cases.export` 会在提交前返回 `CASE_PROJECT_UNSAVED` 并带目标 ID。核对后仅查询该方案状态，不自动重发写入。
- `cases.results` 和 `cases.series` 优先沿用有数据的原目录。对于仅在 ProjectResults 可见的已加载汇总，按全场或 `WELL:精确井名` 枚举，保留原始指标 ID。目录样本数可为 null，矢量点数在取数时校验。未加载、歧义来源、含多个分量且不能唯一选择的向量须分开处理，不能默认使用第一个。
- `cases.series` 每次最多返回 200 点，`full_stats=true` 由工作台后端在同一实例和工程上逐页校验后汇总，最多 60,000 点。未确认的原单位标为 `unit_verified=false`。跨来源换算应另行核实数值语义。浏览器读取本地摘要、动态场和日志无需安装新桥。

实机辅助脚本 `tests/simulation-receipts-5173.py` 适用于传统目录标签和独立测试副本。每次只查询一个操作或一页曲线，前后均核实进程、桥接版本、工程名称、工程标识及未保存状态。状态不明、标记变化、通信失败或回执重复时停止本次会话。请根据报出的操作及偏移量在原测试实例核实情况。脚本不会保存、撤销、重发或续跑。做离线验收时优先用摘要文件和已留存的回执。
- 状态目录和查询不会主动执行 LoadResults、导出、保存或启动求解。加载新结果本身可令工程产生待保存状态。测试时使用独立工程，核实完成状态、目标输出、报告日期及时间轴，避免与之前的输出混淆。

工作台读取本机 E300 的 `.PRT` 可筛选井控事件并跳至后续报告，读取摘要时区分气量 GRAT（WCONPROD 第 6 项，WGPR）与湿气量 WGRA（第 13 项，WWGPR）。两项均在浏览器完成。井控事件只取已识别的消息，不能据此自动更改工程或补齐缺失曲线。核对 ECLIPSE 2022.2 安装文档目录下 `ecl_rm/WCONPROD.html`、`ecl_rm/WCONINJE.html` 与 `ecl_rm/summary_Well_and_group_flow_quantities.html`，确认控制方式、限值和输出口径。

在 Petrel 2022.2 的独立合成工程复核时，流体参数 `GetErrors().Count()` 返回 0 也可能触发工程未保存标记。不要将此类校验加入生产工程的状态查询。算例导出也可能改变标记，宜在隔离工程和新的输出位置操作。

E100 三相合成测试中，使用 Ocean 负标高后应在 `EQUIL` 核对正深度、压力及接触面。若参数确应缺省，须按接口的约定表达缺省值。实测将 `GasPhase.Record` 第四项从零改为 `double.NaN` 后，不再输出与该方案相态冲突的 `RVCONSTT`。不要在其他方案套用相同修改。导出、进程退出、日志无错、指定报告到达和结果可读分别验收。

在仓库根目录运行 `node integrations/petrel/tests/simulation-summary.cjs`、`node integrations/petrel/tests/simulation-slices.cjs`、`node integrations/petrel/tests/simulation-log.cjs` 进行无工区的合成回归。各脚本的可选实测参数只应指向已关闭的结果副本。浏览器验收脚本 `simulation-workbench.py` 默认禁止真实工程请求，`--installed` 同时核实 5173 实际提供的前端文件。实测重算结果与回放用状态必须分别记录。

- `node integrations/petrel/tests/simulation-events.cjs` 验证事件与时点关联、缺测和重复值保护。可追加已关闭的独立结果目录，每个目录包含同名 `.SMSPEC`、完整摘要和 `.PRT`。`PETREL_TEST_EVIDENCE_DIR` 可指定一个新的本地空目录，仅用于保存这次核查的井名、时点和指标值，不要放入发布包。
- `tests/simulation-summary.cjs --aliases <核对报告.json> ...` 将已核对曲线的 Ocean 指标逐条与实际关键字对照，另查压力换算不会应用于压力迭代次数。参考输入必须来自独立的文件核查。
- `tests/simulation-workbench.py --installed --pulse <手工核查.json> --native-pulse <原生核查.json> --output <新目录>` 检查两条独立的 E100 双井求解路径。先验证结算记录及输出文件摘要，然后在同一工作台查看八条井控事件、井状态、压力与速率、不同日期的动态场和两份同刻 CSV 对照。只使用独立测试生成的指定样本。
- 在 `--replay` 后增加 `--ocean-pair <双井回读曲线.json>` 可检查所有已回读的双井和全场指标。回放中每次导出的原值、日期及换算都重新对照。在线请求被受控数据替代，此项只验证页面行为。独立引擎内的 `LoadResults` 和桥接回读需要另行取证。
- 用 `tests/SummaryTests.ps1` 检查摘要分页、未保存工程保护和提交前拒绝。对导出、运行都检查缺少工程令牌、工程不符、明确拒绝、确认时切换工程、目标变化和连接中断。测试禁止进入执行回调。
- 用 `tests/simulation-assistant-5173.py --output <新目录>` 复查已安装工作台的本地智能体。浏览器隔离工程访问、外部模型和提交动作。程序只清理本次临时会话。
- `tests/simulation-workbench.py` 包括 390 像素窗口以及宿主侧栏收缩时的窄容器检查。以 `--tiny <失败目录> <成功目录>` 验证同名 TINY100 的错误定位、终止标志、报告步、平均压力和切片。在 `--snapshot` 检查里可多次加入 `--trial <对比结果 JSON>`，逐点验证同刻配对和差值 CSV。只使用受控的算例副本。

## 总体设计

1. [Petrel 建模工作台](http://127.0.0.1:5173/petrel) 与对话共享操作定义，可单独编排、保存、试算和执行。FlowForge 为可选接入。参数缺失时可以继续对话，或用现有 UGSci GenUI 显示可编辑表单。表单回传参数，执行单独发起。组合器可把新建对象的 ID 传给下游步骤。
2. QwenPaw 扩展通过本机命名管道连接 Petrel 进程。Ocean 插件在界面线程读取对象、验证参数，写入前显示确认框并复核工程。规则面与连续属性在事务提交后逐点读取核验。
3. 公开接口索引、可绑定的工作步骤和已经适配的业务工具分别维护。索引从本机程序集按需生成，工作步骤通过编译期登记表查找。参数包不公开或类型不支持时，可用 Petrel 中预先配置好的工作流。
4. 扩展 1.17.1 包含 40 项工作台操作和合计 53 个工具，其中包括实验对比 `petrel_experiment`、修改预览 `petrel_edit_preview` 和经验检索 `petrel_experience`。本地地质流程在独立专家目录中执行，调试器只接受服务端签发的调试会话。本机流程库保存定义及断点。AI 和知识检索均可独立于原生工程使用。[工作台指南](../../plugins/bundle/petrel/README.md) 说明了批次复用、资料要求和使用范围。

## 静态模型交接

Bridge 1.4.0 的 `geology.check` 和 `geology.import` 接收本地暂存目录中已校验文件的短名和 SHA-256。工作台从指定批次提取文件，不向 Ocean 发送任意路径。前面三组可独立核对和提交，确定前三组属于同一批次后，可分别追加实测井分层、原生测井曲线和原生断层解释。

| 分组 | 交换文件 | 目标 |
| --- | --- | --- |
| surfaces | ocean.tsv | 结构面、解释线和点集 |
| wells | ocean_wells.tsv | 井轨迹和测深 |
| grid | ocean_grid.tsv | 角点网格与 ACTNUM、PORO、LITH 数值属性 |
| tops | 按需生成的分层 TSV | MarkerCollection、层序和实测分层 |
| logs | 按需生成的曲线 TSV | 井上的解释孔隙度及原始岩性代码 |
| faults | 原始 ocean.tsv 加显式 Faults 阶段 | 深度域的 FaultInterpretation 和断层棒 |

仅对新的未命名空白工程进行验收。检查项目文件、可写状态、米制单位、对象身份及同批次归属。核对 `ready` 后，每组分别显示 Petrel 确认窗口，提交后读取实际对象。再次执行 `geology.check` 核对 `verified`、对象 ID 和摘要。确认超时或回读失败时停止，先在当前工程核实。切换工程后不会继承对象归属。插件不保存工程，不改变坐标系，不为模拟器定义活动掩码或岩性字典。

工程核对涵盖地震解释、井、观测数据、含水层、体积计算等业务对象。新建批次提交后，对新增对象记录身份和部分子集合的分类计数。计数能发现数量变化，无法识别同类同数替换。交接对象另有内容回读，包括角点和未分裂的直柱、属性数组、井口、测深与显式轨迹。轨迹方向为相邻坐标推算的弦方向，回读按单位向量比较。遇到损坏的本机暂存文件，可先运行该组 `geology.check` 从完整批次重建。工程写入不会直接替换损坏的交换文件。

1.1.2 在首组写入前拒绝已有未保存修改的工程。只读核对将重复采集清单、对象身份和坐标参考。未指定 CRS 可在米制本地坐标系中继续，无法读取 CRS 则返回具体失败项。井对象先逐站核实显式轨迹，再通过当前工作轨迹和井对象两路抽查 2 至 8 个测站的 MD 到 XYZ 映射。`tests/handoff-5173.py` 只读核对指定 PID 和模型批次。用 `--completed 0` 做交接预检，每次单独确认并成功导入一组后，按层面、井、网格的顺序递增至 3。请在 `--output` 提供新文件，保留四份记录。

### 1.12.0 工作流搭建与经验

工作台支持跨标签保护浏览器草稿、从未编辑完的 JSON 恢复、连续测量同一构造面并修复引用。按专家在浏览器内保留分类计数，区分已校验、试算、已执行和仍待复核的结果。经验不会触发自动重试。测试代码见 [从空白搭建](tests/workbench-build-5173.py)、[AI 分段建模](tests/workbench-geology-5173.py)、[并行编辑](tests/drafts-5173.py)、[实机断点和指定区间](tests/workbench-host-5173.py)及[现场记录](tests/REGRESSION.md)。

### 1.11.0 工作台和 1.4.0 断层解释

在「追加 Petrel 交接」或 AI 草稿的「载入内容」选择「三组 + 原生断层」或「全部六组」，分别共 21 或 27 步。固定批次交接从结果页生成，省去本地九步。各组独立核对，导入前暂停，写后回读。选择了多个可选组时，首次导入前会提前检查各组资料和最高版本要求。默认只建模的九步、基础三组及此前可选的分层和曲线流程仍可用。

参考用户提供的 petrel-automation-bundle-v1.3.3 的数据导入、井对象和断层解释设计。使用本机公开 Ocean API，将井轨迹、井分层、原生测井曲线和深度域断层解释封装到限定批次的操作中。工作台只发送约定的命令与参数，没有开放任意 C# 执行或网络监听。

断层解释读取已核实的层面组文件。仅 `stage=Faults` 取断层棒，写入时校验文件名、文件摘要、组别和本次导入回执。源坐标与第 5 步输出交叉核对。每根断层棒保留原有点序，原生解释按导出时的组号命名。回读验证解释目录、永久 ID、深度域、原始折线和每个点的空间误差。边界和辅助迹线排除。此步骤不建立断距、断层面、地震体或断裂网格。

### 1.10.0 工作台和 1.3.0 测井曲线

选择「全部五组」可在井分层后追加曲线，共 24 步。独立曲线交接只依赖前三组，要求加密井轨迹或全部建模站。孔隙度单位沿用第 3 步审查结果，岩性代码保留有效的零。两类样本都按已有的测深逐井写入，不插补。没有样本的曲线可以省略。

新建井后需要重新获取 `WellRoot.LogVersionCollection`。每版均新建 `WellLogVersion`，先形成 `WellLogSample[]` 数组，再传给 `SetSamples`。回读检查 `NativeDomain`、`NativeIndex`、MD、数值、父井、曲线数和永久 ID。若部分写入后收到错误，工作台只允许在原工程先做只读核对。不能依赖事务自动撤回所有新对象。

### 1.9.2 工作台和 1.2.1 确认窗口

扩展可在九步手工或 AI 草稿后追加三组或四组交接。入口为「追加 Petrel 交接」，从预检到写入必须匹配本次导出回执、组别和摘要。单独使用交接流程时应锁定已核验批次。含井分层时提前验证轨迹精度、分层点和宿主能力。更换工程或重新载入时不会恢复写入许可。

Bridge 1.2.1 继续支持协议 1。确认框显示目标 PID，在后台时优先使用同进程可用的宿主窗口。无法确认窗口归属时返回 `APPROVAL_OWNER_UNAVAILABLE`，60 秒内未同意则取消。通过插件管理器升级后只在新启动的实例上核对版本。1.2.0 仍可完成四组交接，工作台 1.9.2 可独立更新。

### 1.2.0 的分层与工程保护

`kind=tops` 从已核实的原批次按需生成第四份本机交换文件。原有三份导出、22 项批次记录和工作流引用保持不变。分层文件的首行携带同组的完整 SHA-256，集合头还锁定原井轨迹和分层归档的 SHA-256。只接收 16 MiB 以内、最多 64 个层位和 50,000 个实测点。前置三组都要在同一个空白工程里完成并且重新核验。没有同一组井的提交凭证、工作轨迹偏离、单井层序颠倒或重复时，预检会指出原因。保留各井实际缺层，不内插缺失分层。

建井前先锁定 WellRoot，再创建井集合，最后创建显式 XYZ / MD 轨迹。独立井分层集合按层序创建层位和地层单元，逐点关联已核实的井。核验对象的永久 ID、所属井与层位、测深、三维坐标及缺层策略，写后用新取得的 Ocean 对象再次核实。任何事务内错误均视为可能有残留对象，先核查项目再决定是否重新执行。

部分 2022.2 空白工程同时返回全零 GUID 和空 CRS 对象。只有两项均符合且读取成功时，按未指定坐标系处理。重开已保存的测试工程时，读取 `StructuredSurface.SizeIJ` 就可能使 `IsProjectDirty` 变化。因此普通 `geology.check` 在已保存、外来或只读工程仅返回目录证据，并明确标记 `inventory_only`。这不会恢复原会话的写入或验证资格。

工作台以 `GET /api/petrel/instances` 获取命名管道对应的 Petrel PID，枚举时不进入工程。用 `X-Petrel-Pid` 限定当前请求，并再次核验实际管道服务端。环境锁定优先，无法覆盖。手工和 AI 结果都可通过 `tests/handoff-5173.py --batch <本机已导出批次目录> --pid <隔离实例PID> --completed 0 --tops --output <新的报告路径>` 核对。在每个写入断点前确认项目与文件摘要，完成后按顺序将 `--completed` 更新为 1、2、3、4，报告路径需另选。复查本组不触发写入。

## 本地建模回归

在后端注册只读资料后，使用数据集编号和独立的测试输出目录。以下浏览器用例会在新浏览器配置中计算本机模型，拒绝测试范围以外的执行请求。`--model` 会将通用的建模要求交给配置的模型，省略它可只做手工验收。离线读回测试无需运行 Petrel。

```powershell
python integrations/petrel/tests/geo-5173.py --dataset $dataset --output $evidence --model
python integrations/petrel/tests/geometry-qa.py --output $run --check-only
.\integrations\petrel\tests\GeologyTests.ps1 -Tsv @("$run/ocean.tsv","$run/ocean_wells.tsv","$run/ocean_grid.tsv")
```

`$run` 是页面回执给出的模型批次目录。单区间模型可以在读回测试上追加 `--audit-barriers`，用 Shapely 2 逐对检查断层遮挡。上述核对不代替 Petrel 进程内的提交与回读。

### 从已有流程复查

以下命令在仓库根目录执行。将 `$doc` 设为从本机流程库下载的九步 JSON，`$run` 设为对应的完整批次目录，`$source` 指向已登记的原始资料。`$scratch` 是另一个已创建的本地目录，各报告或子目录应使用新名称。仅在开发环境运行。厂商帮助、工区数据、研究结果和本机配置均不属于插件包。

```powershell
$suite = 'integrations/petrel/tests'
$zip = 'integrations/petrel/build/petrel-1.12.0.zip'
python "$suite/replay-clean.py" --source $source --document $doc --reference $run --scratch $scratch --package $zip --output "$scratch/rebuilt.json"
python "$suite/precision-qa.py" --output "$scratch/frames" --batch $run
python integrations/petrel/offline_review.py --case "静态模型" $run $doc --precision-root "$scratch/frames" --output "$scratch/review.html"
```

- `replay-clean.py` 逐个比对工作树内建模模块与 ZIP 中对应条目的字节。核对后在空目录从源文件调用这些模块，不加载未知归档中的代码。该测试要求九个阶段的参数和六份导出全部一致。
- `python integrations/petrel/tests/restore-5173.py --document $doc --reference "$run/run.json" --output "$scratch/restore"` 使用已登记的九步多砂组限距测试批次，检验 AI 截短、补回、限域修改、重载草稿与解除关联。只向模型发送通用参数指令。默认拒绝执行。另加 `--run-range` 时需指定登记目录内的实际批次，允许在新分支只重算第 7 至 9 步，核对两个断点和前六个阶段复用的 12 份文件。两种模式均拒绝改动流程库或写入 Petrel。
- `precision-qa.py` 用已有网格生成另一种坐标编码，支持从绝对坐标或 MAPAXES 双向复查，需要 XTGeo 4。绝对坐标的实测误差保留在报告里，局部原点版必须通过 0.001% 的体积相对误差检查。接收软件需要正确应用 MAPAXES。
- `offline_review.py` 可多次给出 `--case`，最多八组。地图、剖面、三维网格和井控统计嵌入 HTML。只生成指向最终报告目录内部的文件链接，准备可移动副本时，把已校验的批次、流程及精度目录放在同一个上层目录内，使用 `--link-root` 指向该目录。每个批次目录需有唯一的名称，以便对应精度结果。文件链接和 5173 批次跳转使用不同的路径。断网浏览测试 `python "$suite/review-qa.py" $report --output "$scratch/review-check"` 需要完整本地链接和 Playwright Chromium。

### 5173 实机测试

- `python "$suite/plan-revisions-5173.py" --document $doc --reference "$run/run.json" --output "$scratch/plans"` 使用已登记的 D3–D4 基准、64 × 72 × 8 网格、8 邻点和默认 IDW。17 条固定中文指令使用当前专家配置的模型，仅请求编排接口，检查增删断点、部分流程、保留参数、起始位置、单位换算和多砂组联用。
- `python "$suite/library-run-5173.py" --document $doc --reference $run --output "$scratch/stops"` 从当前专家的流程库打开同名流程，按已保存的断点执行九项本地静态计算，生成新批次。用另一个工作区独立试算的结果作参考时，可另传 `--workspace-peer $liveRun`，用同一资料已有的批次限定实际输出位置。这条路径要求全部 22 个摘要相同。
- `python "$suite/handoff-5173.py" --batch $run --pid $petrelProcessId --completed 0 --output "$scratch/before.json"` 只读核对一个独立的新工程。实机导入必须在指定 Petrel 中逐组确认。依次完成构造、井、网格后，分别用 1、2、3 替代 0，并更换输出文件名。每次同时核对已完成部分的身份与数据，以及剩余组的可导入状态。
- 私有验收目录带有独立的 `verify_study.py`、`SHA256SUMS` 和关联报告。该脚本针对本次验收集的数量、版本与校验口径。运行 `python -B integrations/petrel/verify_study.py $delivery --source $source` 只读核实文件与记录。`python "$suite/verify-evidence.py" --folder $delivery --scratch $scratch --output "$scratch/rejected.json"` 用临时替代记录验证错配会被拒绝。两者都不会连接 Petrel。

## 本机构建

在仓库根目录运行以下命令。需要具备适用的 Ocean 开发许可和本机 Petrel 的公开程序集。

```powershell
.\integrations\petrel\build.ps1
node plugins/bundle/petrel/ui/build.cjs
python integrations/petrel/build_extension.py
```

最后一条命令生成 [QwenPaw 扩展 ZIP](build/petrel-1.12.0.zip)，逐项检查包内文件与源文件内容。这个 ZIP 在 QwenPaw 插件管理中上传，另一个 .pip 文件通过 Petrel 的 Ocean Plug-in manager 安装。

在本机 QwenPaw 开发环境运行 `python integrations/petrel/export_catalog.py`，可另外生成 [53 个工具和 60 个步骤的参数与声明](build/Petrel-tools.json) 和 [本机 Ocean 公开接口清单](build/Petrel-Ocean-2022.2.tsv)。TSV 各列依次是程序集、声明类型、成员种类、签名。JSON 的 `public_properties` 仅在发现公开的强类型参数包时提供。实际能否执行还要结合当前工程的 `steps.describe` 和 `steps.validate` 结果判断。两份导出均不进入安装包。

要把这两份导出合成可断网检索和下载单步草稿的页面，在生成导出后继续运行以下命令。选择尚不存在的报告文件名。浏览器检查需要 Playwright Chromium，追加 `--workbench` 会在全新浏览器配置中逐份导入 5173 工作台，检查标题、绑定方式与断点，并抽样删除和撤销。检验过程不执行原生步骤。

```powershell
$index = 'integrations/petrel/build'
python integrations/petrel/offline_catalog.py $index "$index/catalog.html"
python integrations/petrel/tests/catalog-qa.py "$index/catalog.html" "$scratch/catalog" --workbench
```

在速查页面选中原生步骤，点击下载，把 JSON 导入工作台，第一步默认设有断点。16 个可直接调用的步骤中有两个无需参数，其余 44 个步骤需要在 Petrel 中先配置并保存工作流。

### 将实机命令加入速查页

打开独立、未命名且未修改的空白测试工程，核实系统进程号后设置 `$testPid`。以下步骤用两个现场报告的一致性校验防止混用不同实例。先按上文生成 `$index` 中的静态索引，`$scratch` 指向独立的测试输出目录。所有报告请使用新名称。

```powershell
$readback = Join-Path $scratch 'host-check'
$hostFile = Join-Path $readback 'Petrel-live-catalog.json'
$checksFile = Join-Path $readback 'command-checks.json'
python integrations/petrel/tests/live-5173.py --pid $testPid --output "$readback"
python integrations/petrel/tests/command-checks-5173.py --pid $testPid --catalog "$hostFile" --output "$checksFile"
python integrations/petrel/offline_catalog.py "$index" "$index/with-commands.html" --host "$hostFile" --checks "$checksFile"
python integrations/petrel/tests/catalog-qa.py "$index/with-commands.html" "$scratch/host-index-ui" --workbench
python integrations/petrel/tests/command-catalog-qa.py "$index/with-commands.html" "$hostFile" "$checksFile" "$scratch/host-commands-ui" --workbench
```

新页签列出当前实例由 `CommandManager.GetCommands()` 返回的标识，可用完整 ID、片段或中文关键词筛选。关键词按注册名辅助匹配。命令 ID、Workstep 和程序集中的公开声明分别统计。未提供对应的两份实机报告时，仅生成基础三项索引。

- 先用 `/plan` 校验 `commands.check` 的参数，再对固定的一组命令读取当时的 `enabled` 和 `supported`。前者是当前上下文中的可用状态，后者表示命令类型是否属于桥接支持的 `SimpleCommand`。这两项结果都无法证明命令已执行。
- “下载上下文检查草稿”只生成单个 `commands.check` 并在第 1 步前暂停。参数校验失败时仅保留原始 ID 和原因。不得随意改写首尾空格，也不适合把未检查的命令自动转成调用步骤。
- 在 Petrel 2022.2 桌面测试实例中曾列出 3,468 个命令，原先仅抽查了 11 项的空白工程上下文。用 1.17.1 重新校验全部参数后可下载 3,465 份草稿。2 个 ID 含首尾空格，1 个命令会触发未保存标记。速查页生成器遇到仍放行此命令的旧报告会拒绝生成。请用新版工作台的 `/plan` 重新校验，不要在工区批量检查。
- 另一轮使用同版本 Petrel 独立引擎和 1.5.1 桥接，仅列出 1,493 项。其中 1,488 项得到上下文结果，4 项无法评估，1 项被拦截。此轮没有调用命令。目录随宿主、模块与许可证变化，命令调用仍需单独核对目标对象、工程与确认窗口。

### 构建 Ocean 端

若安装在其他目录，追加 `-PetrelRoot 'D:\Schlumberger\Petrel 2022'`。加 `-CompileOnly` 可只编译 DLL。脚本在临时目录独立编译，调用 SLB 自带的 PluginPackager.exe 创建本地开发用的 [UGSci.PetrelBridge.pip](build/UGSci.PetrelBridge.pip)，核对归档文件集合、注册类型、目标版本、启动模式和 DLL 摘要，再输出包的 SHA-256。不会复制 SLB 依赖、替换已安装插件或修改 Petrel 配置。

此构建没有发布者签名。PluginPackager 若提示缺少 Ocean SDK 的 libraries XML，当前校验不完整，需用已授权 SDK 补齐后再做发布验证。若兼容性或组织信任策略拒绝加载，应联系管理员取得匹配版本、授权或合规签名，保持原有信任策略。

### 文件交接

扩展可按已完成的第 9 步回执下载 RESQML 2.0.1 交换包。后端需要 h5py 3.10 至 3.x。仅在本机重新核对已生成的批次并打包，完全独立于 Ocean 工程写入。详情见[工作台指南](../../plugins/bundle/petrel/README.md#用-resqml-交换网格与井轨迹)。本机 Petrel 2022 连接器使用的 FESAPI 0.16 与现代版 2.15 对外部引用的内容类型要求不同，工作台提供两个选项。交换文件的读回通过后，仍需在独立项目内验证实际导入。

## 安装与独立验收

1. 保存当前工作。在 Petrel 选择 **File → Options → Ocean Plug-in manager → Install plug-in**，选取上述 .pip 文件。已装相同版本时先核对已安装项。按管理器提示关闭并重启 Petrel，核对 UGSci Petrel Bridge 版本和已加载状态。更改启用状态或卸载也通过同一管理器，重启生效。
2. 确保 QwenPaw 和 Petrel 位于同一台 Windows 机器、同一用户下，启用配套 QwenPaw 扩展。先调用 `petrel_bridge_info` 核对 pid、协议和宿主版本。多实例时在启动 QwenPaw 前将环境变量 `UGSCI_PETREL_PID` 设为目标 Petrel 的十进制进程号。
3. 用测试副本打开工程，执行 `petrel_project_info`，将返回的工程名称、可写状态和坐标系与界面对照，保留顶层 `project` 令牌。读取井、网格和工作流目录，核对对象 ID 与数量。桥接连接成功并不证明具体模块有可用许可。
4. 选用测试副本里独立的新对象名，逐项核对操作单位和参数。在首次确认框中选取消，回读确保未变更。再次主动发起该步骤，确认目标后执行，并重新读取目标与输出。工作流可自行运行外部程序、写文件或改模型，提交前检查已保存的步骤。工程保存由用户决定。
5. 不再使用时停用插件并重启。此后该进程的命名管道应消失。

## 传输与异常

仅通过当前用户的本地命名管道 `\\.\pipe\UGSci.Petrel.v1.<PID>` 通信，拒绝网络登录身份。允许同一 Windows 用户下的本地程序读取已开放的数据与目录，勿在共享登录账号下启用。客户端验证管道所有者 PID。每次连接只发送一条无 BOM 的 UTF-8 JSON 消息，以 LF 结束，单帧上限 1 MiB。读完应关闭连接。

```json
{"v":1,"id":"23036584a3ca43bf9b88b1013a8d09e4","op":"project.info","args":{},"project":""}
```

请求 ID 使用新 UUID。返回值包含 `v`、`id`、`ok`，成功时带 `project`、`result`，失败时带 `error.code`、`error.message` 和 `error.target`。请求按实例串行执行，只有 Petrel UI 线程能访问 Ocean。修改操作需匹配工程令牌，使用 Petrel 本地对话框逐次确认，并在提交前复查工程和目标。会话内已提交的修改请求 ID 不会重复执行。

- `PROJECT_MISMATCH` 或 `TARGET_CHANGED` 时停止原流程，打开原工程重新读取状态和对象，再显式重试该步骤。禁止自动将请求转向另一个工程。
- `UI_TIMEOUT` 表示进入 UI 前排队超过 15 秒。关闭阻塞对话框后刷新会话。确认框 60 秒后失效，默认取消。
- 运行中的 Ocean 调用不能安全强制中止。连接中断、响应过大、提交后复查失败或客户端超时，均要先检查原对象、运行状态及输出文件，避免重复提交。一次请求 ID 去重不跨进程重启。

## 不触碰用户工程的回归

```powershell
.\integrations\petrel\tests\test-pipe.ps1
python integrations/petrel/tests/test-client.py
.\integrations\petrel\tests\OpsTests.ps1
.\integrations\petrel\tests\OpsOceanTests.ps1
python integrations/petrel/tests/test-package.py integrations/petrel/build/petrel-1.12.0.zip
python -m pytest -q tests/unit/plugins/petrel tests/unit/plugins/petrel/windows_pipeline.py
```

前两项使用真实 Windows 管道、WinForms 消息循环和独立测试对象，覆盖拒绝、目标切换、超时、重复提交、中英文收发和重连。跨语言测试仅把候选 Petrel 进程限定到测试进程，保留真实管道所有者 PID 验证。第三项检查参数和建模计算，第四项使用本机 Ocean 值类型检查步骤目录、对象 ID 和坐标。实际加载、许可和工程内执行仍需独立验收。

最后两项在 QwenPaw 开发环境中运行。安装包测试用隔离目录从 ZIP 提取并加载扩展，注册 53 个工具，将本机公开工作步骤属性与 60 个登记项逐个核对，最后卸载。专项回归覆盖 GenUI 表单、参数约束、专家工具权限、流程草稿保存、运行与工程切换。流程测试在 Petrel 通信边界使用测试回执。

其中 `windows_pipeline.py` 在 Windows 上用真实 FlowForge 服务、Python 客户端、命名管道和 WinForms 消息循环运行面与面积模板。独立 C# 测试宿主替代现场工程和人工确认。先拒绝过期令牌，再用生产端的平面参数解析及坐标计算核对 99 个节点、同一新面 ID 和 4000 平方坐标单位的投影面积。Ocean 在真实工程中的建面和面积计算仍须按上面的安装步骤验收。

## 在 5173 复验

在仓库根目录运行 `python integrations/petrel/tests/native-5173.py`，逐个验证原生步骤按钮、表单、上下游引用、工作流绑定、旧查询节点转换和草稿重开。测试拦截所有执行请求。追加 `--live-pid <测试进程号>` 时只允许在指定的清洁未命名工程上读取一次工作流列表。`live-5173.py` 逐字段比对当前会话的 Ocean 参数与 `ui/src/native-inputs.json`，参数契约发生变化时会报告差异。

先启用独立的 Petrel 建模扩展。安装前可用 `python integrations/petrel/tests/test-pip.py` 在单独的 .NET 进程中核对 PIP 模块、版本和管道。运行下列浏览器测试需要当前 Python 环境已安装 Playwright 与 Chromium。

- `python integrations/petrel/tests/browser-5173.py` 在全新浏览器配置中验证参数错误定位、改正、平面面积、步骤引用、草稿和接口搜索。默认拦截执行请求。追加 `--model` 可用合成参数调用当前专家的模型，校验生成的两步草稿。
- 在**单独启动的 Petrel 实例**中新建未保存的空白工程。核对该进程 PID，运行 `python integrations/petrel/tests/live-5173.py --pid <测试进程号>`。仅允许清洁的未命名工程。脚本会复查会话令牌、对象目录、步骤参数、原生工作流详情和命令目录，按页读取并写出 [现场接口清单](build/Petrel-live-catalog.json)。清单不含工程令牌。
- `python integrations/petrel/tests/browser-5173.py --live-pid <测试进程号>` 在同一测试环境中额外允许一次只读的六步盘点，校验浏览器回执、会话和工程修改状态。页面截图见 [盘点回执](build/ui/live-inventory.png) 和 [试算](build/ui/preview.png)。

在 2022.2 交互模式下，桥接使用当前 UI 线程的 `DataManager.DataSourceManager`。原生步骤登记成功不保证提供可编程参数包。对于 `CreateArgumentPackage` 抛出 `NotSupportedException` 的步骤，查询回执保留阶段、原因和 `can_bind=false`。直接校验会返回 `STEP_REQUIRES_WORKFLOW`，此时可读取用户在 Petrel 中已配置好的原生工作流。不同许可和工程的能力以实际会话为准。独立工作台不依赖 FlowForge。

另见 [历史更新器回归复查范围](tests/REGRESSION.md)。
