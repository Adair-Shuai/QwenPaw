---
name: reservoir-experiment-management
description: 数模文件处理、实验计划、工具调用、参数与结果追踪时使用。
---

# 实验与工具

# 工具与证据

读写方法库随专家包安装到独立运行环境，由配套 MCP 服务调用；不依赖作者电脑的源码目录。
使用前调用 reservoir_tool_schemas 获取实际读写契约，并通过 reservoir_io_call 查询 reservoir_capabilities；根据返回的能力和依赖判断可用范围，不能臆造工具。

已有入口：reservoir_capabilities、reservoir_inspect、reservoir_read、reservoir_write、reservoir_convert、reservoir_patch、reservoir_validate、reservoir_check_deck。这些是 reservoir_io_call 的内部方法名，不是独立注册的 MCP 工具；由配套服务在安装环境中执行，不要求用户寻找 Python 或手动安装库。

DeckCheck 是可选能力，不随基础包提供。只有实际配置并注入 DeckCheckBackend 后才可使用，不能假定用户已有检查器路径。check_deck 的 ok 表示取得报告，仍须读取 error_count、layers 和 execution_status；没有原生模拟器校验。

修改先 inspect 获得 SHA-256，patch 默认预览，应用到候选文件再检查。大网格不送入模型上下文。CMG与ECL当前支持的是部分对象转换，不是完整工程互译；res2df/OPM 等可选格式依赖以当前能力查询及实际调用结果为准，不把作者环境的验收当作用户环境已安装。

数模读写库本身没有模拟器调度；QwenPaw 已有 launch_simulation、check_simulation_status、read_simulation_results 等入口，支持 ECLIPSE/CMG/tNavigator/OPM Flow，须先核对实际启用状态和本机引擎配置。需要运行时先发现环境中实际存在的执行器，核对参数与输出，再设定运行预算；不能捏造 job_id 或模拟结果。

每个实验记录：case_id、parent_id、模拟器及版本、输入及INCLUDE摘要、参数值和单位、工具/规则版本、观测集摘要、目标定义、运行状态、失败原因、输出路径、验证结果。缓存键包含这些影响结果的条件；相同参数而不同井史不能复用。

记忆保存有证据的适用经验、失败模式和版本边界；旧报告只能作线索。新工程必须重检输入和约束。缺乏证据的判断保存为待验证假设，不写成通用规则。

## 已接入的 MCP 工具
先 reservoir_tool_schemas 获取八个读写工具的 schema，再 reservoir_io_call 调用。
私有手册检索不随基础包提供。只有用户接入知识服务且实际发现 reservoir_knowledge_search 后才可调用；未接入时使用用户提供的资料并明确证据缺口。
reservoir_history_score 读取观测与预测 JSON，按 entity/time/variable 精确匹配，要求 unit、sigma，split=train/validation，受控数据不计入目标。
reservoir_experiment_design 读取 name/lower/upper/unit/transform 参数表，产生带种子的 LHS 候选计划。
reservoir_rank_candidates 接收 candidate_id/status/feasible/objectives 结果表，输出已完成且可行的 Pareto 前沿。
reservoir_economic_npv 读取 year/net_cashflow，显式年折现率和币种。
所有文件位于专家工作区，输出独占创建。没有模拟器输出时只可设计实验，不能把候选计划称为优化成果。
