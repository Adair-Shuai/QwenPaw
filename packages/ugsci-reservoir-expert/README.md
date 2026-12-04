# UGSci 油藏数值模拟专家

2026-11-16：已在本机运行中的 QwenPaw 创建 `reservoir-simulation-expert`，显示名称为“油藏数值模拟专家”。
专家拥有独立工作区、六个启用技能、MCP 工具服务和本地知识索引。无需改动聊天页面或桌面发布流程。
模型使用平台已登记的 `deepseek/deepseek-flash`；默认专家引用的旧 `deepseek-v4-flash` 在当前模型目录不存在，未修改默认专家。

## 架构与任务路由

用户任务 → 专家系统提示与技能描述选择 → 专项技能 → 版本化证据检索 / 确定性计算 / 数模文件工具 → 报告与经验记录。

| 技能 | 任务 | 关键要求 |
| --- | --- | --- |
| reservoir-simulation-expert | 总体规划和复合任务 | 基线、证据、预算、版本及验收边界 |
| reservoir-history-calibration | 历史拟合、参数反演 | 区分受控量与独立观测，误差标准化、先验、验证集 |
| reservoir-development-optimization | 开发方案、井控、经济评价 | 可行性优先、Pareto 权衡、相同地质集合下比较 |
| reservoir-model-diagnostics | 输入/收敛/物质平衡 | 不套用统一 CFL 与迭代阈值，不改变物理参数掩盖数值问题 |
| reservoir-evidence-retrieval | 关键字、默认值、案例 | 目标版本、具体源文件、来源摘要、适用条件 |
| reservoir-experiment-management | 文件操作、实验与记录 | 输入保护、种子、失败记录、结果可追溯 |

自动选择由宿主 Agent 的技能发现与模型决策实现，不是关键词硬编码的分类器。
专业判断仍需通过项目数据和工程复核验证；本次未把技能发现测试等同于模型回答准确率评测。

## 可运行能力

`server.py` 使用 MCP SDK，已通过真实 stdio 握手、工具列表和调用测试。

- `reservoir_tool_schemas`：取得现有库八个工具的真实 JSON Schema。
- `reservoir_io_call`：调用读、写、转换、受控修改、结构检查与 deckcheck，继承工作区约束。
- `reservoir_knowledge_search`：本地全文检索，返回版本、文件、SHA-256 和短摘录。
- `reservoir_knowledge_read`：分段读取索引内的证据，源文件变化时拒绝使用旧索引。
- `reservoir_history_score`：按井/时间/变量精确对齐、核对单位，用给定 sigma 计算标准化残差，分别报告训练和验证误差。
- `reservoir_experiment_design`：线性/对数空间中有界、可复现的 Latin hypercube 设计。
- `reservoir_rank_candidates`：只纳入实际完成且明确可行的方案，计算提供目标集合下的 Pareto 前沿。
- `reservoir_economic_npv`：按明确年度时间基准、净现金流、折现率和币种计算 NPV。

观测 JSON 行：`entity,time,variable,value,unit,sigma`；可加 `split=train|validation`、
`controlled=true`、`quality`。预测行使用相同键、单位和 `value`。
日期字符串必须预先统一；不静默插值、换单位或填补缺失预测。当前误差模型假设观测独立，未实现完整协方差评分。
参数 JSON 行：`name,lower,upper,unit,transform=linear|log`。当前仅支持连续参数。
方案 JSON 行：`candidate_id,status,feasible,objectives`；不能把失败运行填成零目标。
现金流 JSON 行：`year,net_cashflow`，year 为相对估值日的非负年数。税费、价格、单位和汇率不自动猜测。

结果以新文件写入，不覆盖既有实验。拟合评分保存输入摘要和完整残差；工具响应只返回摘要与产物路径。
演示使用合成数据，明确不代表现场拟合成功或经过真实模拟器优化。

## 知识与案例

本地索引：`C:/Users/shuai/.qwenpaw/ugsci/reservoir-expert/knowledge.sqlite`。
已索引 ECLIPSE 2022.2 本地 HTML 手册 **2178 页**、2022.1 IX 示例目录 **108 个 DATA 入口**。
全文可检索不是逐页专家审读；案例入口不代表所有 INCLUDE 内容都已入库，也不等于现场验证案例。
源资料、SQLite 数据和用户模型不放进本仓库发行物。

方法依据与适用范围在 `skills/reservoir-simulation-expert/references/sources.md`，包含 OPM、MRST、ERT、CMG 与 tNavigator 官方资料。
CMG/tNavigator 私有手册尚未收到，不能用 ECLIPSE 手册替代其版本语义。

已直接检查的案例阅读卡：

| 案例 | 输入文件直接可见的事实 | 可用于验证 | 不可据此断言 |
| --- | --- | --- | --- |
| Example_1/EX1.DATA | FIELD；OIL/WATER/GAS；COMPS=11；DIMENS=25×90×8 | 组分与单位上下文、大文本读取 | 黑油等价、现场预测正确 |
| Example_2/IX.DATA | BLACKOIL；三相；PARALLEL=4；文件分拆 | INCLUDE 清单与工程版本核对 | 所有计算引擎均兼容 |
| IXF_Examples/Well_Cutback/Well_Cutback.DATA | FIELD；三相和 DISGAS；60×25×11；外部网格 INCLUDE | 井控事件分析、嵌套输入处理 | 任意削减策略可移植或已优化 |

## 执行与记忆

现有 QwenPaw 引擎层提供 `launch_simulation`、`check_simulation_status` 等入口；
专家仅在工具实际可用、引擎路径/许可证/输入明确时使用，并设置有限预算。
该 MCP 服务没有重复实现许可证管理或模拟器调度，也不会自动运行安装目录中的样例。
历史拟合、方案优化的迭代由专家组织上述工具和实际运行器，不将 LHS 设计冒充已完成优化。
ES-MDA、贝叶斯优化、伴随梯度等是技能中的方法选择参考，本服务没有声称实现这些算法。

工程记忆应记录：输入/观测摘要、模拟器版本、先验、目标函数、参数、运行状态、失败原因、
输出路径与验证结论。只有验证过且附适用条件的经验进入长期记忆；旧报告不能替代本次检查。

## 重建与测试

使用相邻数模库的已配置 Python 环境；迁移时先安装 `../ugsci-reservoir-io` 与 `requirements.txt`。
启动命令和主机路径见 `local-mcp.example.json`，迁移机器时须修改这些路径。

```text
python index_sources.py --database /local/knowledge.sqlite --manual-root /manual/html --case-root /examples --version "ECLIPSE 2022.2"
python -m unittest discover -s tests -v
python verify_deployment.py --workspace /expert/workspace --index /local/knowledge.sqlite --deckcheck /trusted/deckcheck
python server.py --workspace /expert/workspace --index /local/knowledge.sqlite --deckcheck /trusted/deckcheck
```

已通过八项测试组（含多种失败断言和真实 MCP 子进程），以及专家实际工作区内八类工具的端到端验收。
验收产物：专家工作区 `acceptance-*/acceptance.json`（最新一次包含全部八类工具）。接入前既有数模库的验证记录仍见其 `docs/verification.md`。
没有执行商业模拟器、现场历史拟合或闭环开发优化；没有对 LLM 的自动路由质量作统计性验收。
