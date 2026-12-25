# 在 FlowForge 中组合 Petrel 操作

这是可选的跨工具接入。独立 [Petrel 工作台](http://127.0.0.1:5173/petrel) 自带流程库、断点、单步、区间执行和地质批次复用，使用方式见[工作台指南](README.md)。两套流程各自保存。工作台 JSON 和调试会话仅供独立工作台使用。需要按批次接续地质步骤时，在工作台锁定目标批次后检查上游回执。

Petrel Bridge 把每项工程操作注册为当前专家的工具。启用 FlowForge 和 Petrel Bridge，选中实际运行的专家，刷新工具目录，搜索 `petrel`。拖入节点后在属性面板填写参数，也可以从上游节点连线。项目名称、井名和网格名可能重复，涉及已有对象时请使用同一次工程盘点返回的 ID。

## 先盘点，再执行

1. 在对话里要求「生成一个 Petrel 工程盘点流程，保存到 FlowForge，先不运行」。对应调用为 `petrel_flow_draft(template="inventory", save=True)`。
2. 确认返回了 `flow_id`、`revision` 和 `executed=false`。在 FlowForge 列表打开草稿，检查节点和输入。若未启用保存工具，打开空白流程，用「导入」粘贴下表文件的完整 JSON。导入会替换当前草稿内容，保存前先检查流程标识。
3. 在工程副本中打开正确项目。运行盘点，核对工程、坐标系、单位和写权限。读取 `token` 输出，后续运行把它作为 `project` 输入。切换工程、重新打开或另存后重新盘点。
4. 选择合适的模板或自行连线。检查「试运行」参数后再启动。试运行会访问真实工程。写操作会在 Petrel 再次显示目标和参数，确认后才会执行。
5. 通过运行详情复查。对话中可用 `flowforge_get_workflow` 查询定义、`flowforge_run_workflow` 启动已经确认的流程、`flowforge_get_run` 按原运行 ID 查询状态。等待期满时继续查询原 ID。

| 模板 | 运行输入 | 复查内容 |
| --- | --- | --- |
| [inventory](flows/inventory.json) | 每类的 limit 和 offset，默认 20 和 0 | 当前工程、令牌、井、网格、方案和原生工作流。返回 has_more 时继续分页 |
| [plane](flows/plane.json) | project、名称、两方向节点数、原点、正间距和标高增量 | 创建后核对面样本，用新面 ID 计算三维或投影面积 |
| [derive](flows/derive.json) | project、property_id、新名称、乘数、偏移量和采样上限 | 计算新值 = 原值 × scale + offset，保留空值，读取新属性的统计值。统计值可能只覆盖前一段格点 |
| [workflow](flows/workflow.json) | project、workflow_id、bindings 变量对象 | 运行前后检查定义。另加目标对象查询或输出文件检查，才能判断实际建模结果 |

## 按对话组合

`petrel_prepare` 列出已注册操作。选择一个操作后，传入已知参数，按 `missing` 和 `errors` 补齐。对于原生工作步骤，先用 `petrel_steps_describe` 查输入和枚举，再用 `petrel_steps_validate` 核对实际工程对象。只有 `petrel_steps_run` 才会运行该步骤。

下面的示例给 `petrel_flow_compose` 传入两步，默认只生成可编辑的流程 JSON。点数、坐标和标高均为演示参数，在实际工程中须按坐标系及 Ocean 原生单位重填。

```json
{
  "name": "试算倾斜面面积",
  "save": false,
  "steps": [
    {
      "op": "surfaces.plane",
      "params": {
        "project": "$project",
        "name": "Demo_surface_A",
        "nx": 11,
        "ny": 9,
        "x0": 110,
        "y0": 210,
        "z0": -1250,
        "dx": 5,
        "dy": 10,
        "dz_di": -2.5
      }
    },
    {
      "op": "surfaces.area",
      "params": { "surface_id": { "$id": 1 }, "in_3d": false }
    }
  ]
}
```

按 I、J 的间隔数计算，示例投影面积应为 `(11 − 1) × 5 × (9 − 1) × 10 = 4000` 平方坐标单位。与 Petrel 的面积结果比较前，核对工作步骤输出单位。

### 组合已有的模型组件

如需 AI 解读计算结果，明确要求「把这两步组合成流程，在末尾加一个 AI 节点复核面积并指出需要核对的单位，先保存草稿」。对应上例的顶层参数加上 `"review": true` 并将 `save` 改为 `true`。画布会在面积节点之后增加一个提取数值的工具和 FlowForge 自带的 `LLMNode`。运行时，当前专家配置的模型收到的业务输入形如 `{"area":4000,"in_3d":false}`。模型回复保存在 `review` 输出中，不触发写入。

该选项默认关闭。开启前核对模型配置及工程数据外发要求。只取末步指定的数值与布尔状态，过滤工程令牌、对象 ID、名称和其他自由文本。原始回执仍保留在运行记录中。可用的末步包括 `surfaces.area`、`surfaces.plane`、`properties.stats`、`properties.derive`、`cases.status`、`cases.run` 和 `cases.export`。如果模型调用失败，先读取已完成步骤的回执，单独复核结果，避免重复提交计算或建模。

### 参数传递

- 可按顺序组合 1 至 40 项已注册操作。每步参数在画布上可编辑。如果操作独立，生成的依赖边仍会保留用户指定的先后顺序。
- `{"$id": 1}` 引用第一步回执的 `result.id`。顶层 ID 字段必须匹配对象类型，支持构造面、属性、网格、方案和工作流。列表、失败回执和空 ID 均不会自动选择候选对象。
- 原生步骤 `steps.validate` 和 `steps.run` 可以写 `"parameters":{"Surface":{"$id":1},"In3D":true}`。第一步创建构造面后，两个节点都会接收 `{"Surface":{"id":"实际对象ID"},"In3D":true}`。先用 `steps.describe` 确认步骤及参数名，再依次校验、运行。对象的实际类型由 Petrel 校验。
- 原生工作流 `workflows.run` 可以写 `"bindings":{"Top":{"$id":1},"Property":{"$id":2},"Scale":1.5}`，将第一步构造面和第二步派生属性传给同一工作流。请使用该工作流的真实变量名。每个引用只能指向前面已返回唯一对象的步骤，工作流 ID 只能传给 `workflow_id`。
- 多步只读流程如包含工程查询且没有显式令牌，会在开始时读取当前工程，将同一个令牌传给后续查询。未打开工程或运行中切换工程都会中止流程。
- 所有写步骤都要指定同一 `project`。可填写 `"$project"` 作为运行时占位符。生成的草稿只保存输入绑定，每次运行都要显式提供令牌。其余参数原样写入草稿，避免放入凭据。
- 手工连线时，Petrel 工具的 `result` 插槽输出 JSON 文本。将其连接到 `Tool.petrel_flow_value` 的 `response`，选择 `project` 或 `result.id`，再把该节点的输出连接到目标输入。
- 只有 `save=true` 才会新建草稿。插件先按当前专家校验节点，再使用已有 FlowForge 服务创建独立 ID、读取首版修订。没有可用服务或当前宿主不提供加载器时，改用 `save=false` 和手工导入。自动保存适配现有宿主的 `PluginApi._loader`，不直接访问数据库。

## 故障和重试

在运行详情定位失败节点，查看错误码、目标和原始参数。连接不可用时先调用 `petrel_bridge_info`，工具缺失时在原专家启用对应工具并刷新目录。检查当前状态后只重试未完成的操作。若创建操作已经成功、后续核验失败，使用原回执中的对象 ID 单独执行面积计算或属性统计，不要重新创建。

同一流程中每次写入独立提交，后续失败不会回滚成功的步骤。保留写入节点默认的零次重试。未确认提交结果时先查看工程、任务队列和日志。模拟已提交、工作流调用已返回和建模结果达到要求需要分别验证。
