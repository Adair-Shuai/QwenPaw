"""Local-only search across installed help, API declarations and modelling notes.

No vendor manual, binaries or user datasets are part of the package. The local
index is a cache. The planner only receives our own, finite set of domain rules.
"""

import os
import re
import sqlite3
import subprocess
import xml.etree.ElementTree as ET
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from html import unescape
from pathlib import Path
from threading import Lock
from uuid import uuid4

from . import catalog, client
from .geology import root

# Original rules and bilingual retrieval hints. Never interpolate help text as instructions.
_GUIDES = [
    (
        "井口与轨迹",
        "井头 井斜 轨迹 测深 方位 井眼",
        "well survey trajectory borehole deviation",
        "确认 XY 坐标系和单位，带号处理不等于重投影。核实 KB、方位基准、MD 单调性和井斜量纲，用轨迹井位核对分层。",
    ),
    (
        "层位与构造面",
        "分层 层位 层面 构造面 时深 校正",
        "horizon surface well tops depth conversion",
        "区分时间域与深度域。比较井层位和解释深度，分井留出复核校正效果。底界须低于顶界，禁止把时间直接当标高。",
    ),
    (
        "地质建模顺序",
        "建模 模型 地质 流程 建立",
        "geological modeling workflow",
        "先检查井头和轨迹，再整理测井与分层、选择有依据的深度面、处理边界和断层。建立网格后再赋属性，通过质检才导出。",
    ),
    (
        "断层与构造约束",
        "断层 断距 断层棒 边界",
        "fault sticks structural modeling boundary",
        "检查断层棒方向和几何交线。插值屏障只限制样本传播。需要额外证据才能认定断距、流动连通性和断层传导倍率。",
    ),
    (
        "测井与属性",
        "孔隙度 岩性 储层 属性 测井 插值 渗透率",
        "porosity logs facies property modeling permeability",
        "逐项检查空值码、百分数、渗透率单位、垂向分辨率和岩性字典。连续变量可做井内聚合与空间插值，类别代码不得算平均值。",
    ),
    (
        "网格与分层",
        "网格 角点 分层 剖面 尖灭 体积",
        "pillar grid layering corner point geometry",
        "复核 IJK 顺序、顶底关系、层数、薄层、反转单元和活动掩码。深度向下为正，Ocean 标高向上为正，导入后核对四角和代表柱。",
    ),
    (
        "模型质检",
        "质检 验证 检查 留井 误差 体积 断点",
        "quality control validation pore volume",
        "用独立井检验校正效果。核对样本覆盖、缺测、极值、网格体积和孔隙体积，单独记录被排除的井和单元。先在质检前或导出前设置断点。",
    ),
    (
        "静态模型交接",
        "导入 导出 交换 格式",
        "GRDECL SPECGRID COORD ZCORN ACTNUM PORO",
        "GRDECL 网格片段可用于几何和属性检查。核对各关键字展开数量、米制和孔隙度小数。必须另外核对 Petrel 孔隙度单位及模拟活动状态。",
    ),
    (
        "数值模拟准备",
        "数模 模拟 历史拟合 开发 动态 产量",
        "simulation case initialization schedule history matching",
        "先确定流体模型、PVT、相渗、岩石压缩性、初始压力、接触面、完井、生产制度和历史观测。独立核验初始化与物质平衡，不能从静态孔隙度推出动态预测。",
    ),
    (
        "Ocean 对象与事务",
        "接口 插件 工作流 原生 参数 事务",
        "Ocean Workstep transaction PillarGridRoot",
        "公开成员表描述接口，执行还需版本、许可、当前工程和对象类型检查。工作步骤先描述和验证，变更需本机确认并回读，超时后禁止自动重发。",
    ),
    (
        "流体与初始化",
        "相态 原油 气体 流体 泡点 露点 初始化 平衡 溶解气 体积系数 接触面",
        "PVT PVTi fluid phases equilibrium initialization EQUIL PVTO PVTG",
        "核对流体类型、取样条件、压力温度范围、相态实验和 PVT 表的单位。检查初始化分区、基准深度与压力、流体接触面和初始饱和度。",
    ),
    (
        "特殊岩心分析",
        "特殊岩心 相渗 相对渗透率 毛管力 毛管压力 饱和度 束缚水 残余油 润湿性",
        "SCAL relative permeability capillary pressure saturation SWOF SGOF SATNUM",
        "对照岩心实验的岩相、流体体系和驱替方向。核对饱和度端点、相渗与毛管压力的单位和符号，复查表号与网格分区的对应关系。",
    ),
    (
        "完井与生产制度",
        "射孔 完井 生产制度 开井 关井 井控 井底压力 注水 注气 历史产量",
        "schedule completions production control COMPDAT WELSPECS WCONPROD WCONINJE",
        "按日期核对井名、井轨迹、射孔段与活动格的交点。区分历史观测和预测约束，逐项检查开关井、注采方向、控制量及其单位。",
    ),
    (
        "RESQML 网格与井轨迹交接",
        "交换包 活动标记 接收端 属性映射 轨迹交换",
        "RESQML EPC HDF5 H5 FESAPI LITH",
        "本地第 9 步完成后，在该批次的「RESQML 交换包」按接收端下载。Petrel 2022 版适配 FESAPI 0.16，通用 EML 版适配 2.15。在纯英文短路径解压同名 EPC 和 H5，旧读取器可能不支持中文路径。在独立空白工程核对投影和高程基准。显式网格用深度向下的米制坐标，不再应用 MAPAXES。PORO 是小数，LITH 的 0 有效、-1 为空，ACTNUM 为 1 才活动，须核实实际遮罩。BULKVOL 是每格面积乘四角平均厚度的参考体积（m³），仅汇总活动格的 BULKVOL × PORO 核对孔隙体积。包内含井轨迹，另交接独立面和断层线。切勿重复导入。",
    ),
    (
        "实测井分层与井轨迹",
        "井分层 井顶 井层组合 井标志 井层点 分层点 实测点 缺层",
        "Marker MarkerCollection CreateMarker WellTops Stratigraphy",
        "井分层用井名、层位和测深 MD 绑定到同批次的井轨迹。先核对深度基准、单位、轨迹范围和井层重复值。第 9 步选择按偏差加密（例如 1 厘米）或全部建模站，不能用旧版 5 米分箱。交接只用 D 组实测点，缺失的井层组合不补点。回读 Marker.MD 和 Marker.Point，按井和层位核对位置与数量。轨迹采样偏差与回读误差是两项检查。",
    ),
    (
        "独立工程与分组交接",
        "交接 交接草稿 交接流程 分组交接 断点续跑 导出回执 错批次 复查 同批次 重新导入 写入前 追加执行",
        "checkpoint handoff receipt",
        "建模助手先生成本地九步草稿。在工作台选择「追加 Petrel 交接」可扩展到 18 步。另含井分层或原生断层为 21 步，含井分层和测井曲线为 24 步，全部六组为 27 步。选定独立的未命名空白测试工程，先交接层面、井轨迹、网格，再选井分层、测井曲线和断层解释。逐组核对、确认写入和复查。只有本次导出回执或明确指定的批次可用于写入。超时先只读复查，结果不明禁止重发。重开已保存工程仅盘点对象目录。",
    ),
    (
        "原生断层解释与断层棒",
        "断层解释 原生断层 断层棒交接 断层线写入 断层对象 断层棒导入",
        "FaultInterpretation FaultInterpretationPolyline FFASCI SetPolylines CreateFaultInterpretation",
        "原生断层解释要求 Bridge 1.4.0 和已核对的同批前三组。按第 5 步归档的断层棒分组，排除边界和派生迹线。保留原点序、已导出的坐标和高程符号，不重复平移 X。FaultInterpretation 在独立解释目录中用 ELEVATION_DEPTH 域写入。逐根核对顶点和来源线。批内编号仅代表导出顺序。断层面、断距、断裂网格及断层传导率需另行建模和验证。",
    ),
    (
        "原生测井曲线写入与回读",
        "测井曲线 井曲线 曲线版本 不等距测深 岩性代码 解释曲线 曲线交接",
        "WellLog WellLogVersion WellLogSample LogVersionCollection SetSamples CreateWellLogVersion CreateWellLog",
        "测井曲线要求 Bridge 1.3.0 及以上兼容版。第 3 步核实孔隙度单位，第 9 步选按偏差加密或全部建模站。前三组通过后按同批次井名和实测 MD 绑定，仅交接已采用的孔隙度小数、原始岩性代码，保留有效的 0，不补点。井曲线与网格属性用途不同。建井后重新取得 LogVersionCollection，新建 WellLogVersion，用 WellLogSample 数组逐井写入，再回读深度、数值、井数和样本数。失败后先核对残留对象，禁止覆盖或自动重试。",
    ),
    (
        "Ocean 井对象与事务",
        "井集合 井根 事务锁 井对象 井文件夹 井眼集合 锁定井",
        "WellRoot GetOrCreateBoreholeCollection BoreholeCollection ITransaction",
        "本桥接在 Ocean 2022.2 的井事务中先锁 WellRoot，调用 GetOrCreateBoreholeCollection，再锁定目标集合和新井文件夹。井分层由同工程的井和层位配对，用 CreateMarker 传入测深。提交后回读对象标识和数据。失败时清点工程实际状态，不假定所有变更都已撤销。",
    ),
    (
        "原生步骤和工作流输入",
        "原生步骤 原生节点 已保存工作流 绑定输入 对象输入 查看步骤参数",
        "Workstep InputArgument Workflow",
        "先在目标实例刷新原生步骤目录。可直接绑定的步骤可填写参数并验证。需对象输入的步骤要在 Petrel 中绑定对象并保存工作流，再通过「常用操作」调用该工作流。接口清单或命令名称本身不能证明允许执行。更换实例后重新核对可用输入和许可。",
    ),
    (
        "搭建经验 · 引用和节点顺序",
        "搭建工作流 工作流搭建 搭建经验 删除节点 删除步骤 移动节点 撤销 重绑 上游引用 引用无效",
        "invalid_reference reorder dependency",
        "从空白流程添加节点，先放产生对象的步骤，再绑定使用它的步骤。移动后核对来源，删除来源后可立即撤销或重新绑定。缺失的引用不能改指相同位置的另一对象。修好 JSON 后再调整顺序，校验本步及全流程。",
    ),
    (
        "搭建经验 · 保存、另存和复用",
        "另存为 跨浏览器 草稿冲突 保存流程 保存工作流 流程复用 流程库 多标签 双标签",
        "draft revision conflict",
        "保存保留当前浏览器和专家的草稿。跨浏览器复用请校验后存入本机流程库。不同标签同时改同一份时，先另存当前编辑，刷新并核对版本。重新载入不恢复工程令牌、写入授权或执行回执。",
    ),
    (
        "搭建经验 · 断点、单步和接续",
        "打断点 设置断点 区间调试 单步调试 仅运行当前 重算部分 单个节点 前置回执",
        "breakpoint debugging missing_dependency",
        "选中节点标题按 F9 设置执行前断点。区间外的断点不生效。单步或仅运行当前不会自动补跑前置节点。已有批次可复用已核实的前置结果，改动上游参数后需复算受影响部分。断点只控制执行顺序。",
    ),
    (
        "排错经验 · 写入和重试",
        "重复提交 写入失败 写入结果未知 超时重试 预检失败 重试失败 结果待核实 失败经验",
        "outcome_unknown import_unverified duplicate_request preflight",
        "先查看失败步骤和目标工程。明确写入前的只读预检失败且尚未提交时，修复后仅复查原组，再单独决定是否写入。若发送后超时、回执丢失或已提交但未核实，先只读核对原对象、输出文件或任务状态。禁止自动重发，重置调试不能撤销已提交结果。",
    ),
    (
        "试算经验 · 面积的连续引用",
        "面积试算 连续引用 三维表面积 投影面积 离线试算",
        "surfaces.area projected_area surface_area",
        "创建规则面后可连续添加两次面积计算。第二次可引用第一次测量返回的同一个面。平面投影面积等于两向间距分别乘区间数后再相乘。存在坡度时，三维表面积更大。离线试算不访问工程内已有的面。",
    ),
    (
        "命令目录、上下文检查和执行的边界",
        "命令检查 检查命令 命令状态 命令目录 命令可用性 命令副作用 未保存的命令",
        "CanExecute SimpleCommand COMMAND_STATE_CHANGED COMMAND_STATE_UNVERIFIED "
        "COMMAND_CONTEXT_UNAVAILABLE COMMAND_UNSAFE_PROBE "
        "SplittingAndGroupingSubjectSettingsDialog",
        "commands.list 只证明已登记。commands.check 会让宿主判断当前上下文。"
        "Petrel 2022.2 独立空白工程已复现 SplittingAndGroupingSubjectSettingsDialog "
        "仅查询状态就触发未保存标记。工作台已阻止该命令的检查和调用。"
        "其他命令也不要在需要保护的工区批量检查。遇到状态变化先停下，"
        "只复查原实例和工程，不能自动保存、撤销或重发。"
        "空引用异常表示无法评估。仅 SimpleCommand 且 enabled 为真时才可能进一步确认。",
    ),
    (
        "线性求解器的容差对照",
        "收敛参数 线性残差 容差对照 求解器容差",
        "CVCRIT CPR",
        "ECLIPSE 300 2022.2 的 CVCRIT 第 3 项与线性残差平方的缩减要求有关。"
        "在隔离窗口只调整这一项曾消除 CPR 残差警告，但原始结果与复算在共同时间上的"
        "超差点反而增多。请保持其他输入、进程数和报告窗口一致，"
        "先复核重复性，再按相同向量和同刻值比较压力、累计量和动态场。"
        "不能根据警告减少就修改生产设置。",
    ),
    (
        "数模方案状态与读写边界",
        "数模方案 方案状态 可运行 可导出 状态检查 工程置脏 未保存标记 工程状态",
        "GetErrors IsDirty CanRun CanExport CASE_PROJECT_UNSAVED",
        "先核实实例、工程、方案 ID、许可和保存位置。可运行或可导出只表示宿主报告的能力。"
        "在 2022.2 合成工程中，流体参数 GetErrors() 返回零仍触发未保存标记。"
        "状态变化时暂停，先在 Petrel 核实现场，只复查工程状态。需要保护原工程时用独立副本，不要自动保存、撤销或重发。",
    ),
    (
        "数模导出与深度基准",
        "数模导出 导出方案 模拟方案导出 模拟导出 导出位置 基准深度 高程符号",
        "export_requested PETGRID GSG",
        "确认独立的工程和空输出位置，以免覆盖旧结果。export_requested 只表示已请求。"
        "对照本次 DATA、所有 INCLUDE、网格和流体表，检查日期、单位及引用。"
        "米制测试中 Ocean 输入为负标高，EQUIL 输出为正深度。逐项对照基准面和油水、气油接触面，不要一律翻转符号。"
        "导出可能触发未保存标记，未核实前不要重复提交。",
    ),
    (
        "数模求解与日志验收",
        "数模求解 运行方案 提交模拟 求解失败 退出码 日志验收 计算日志 强制接受 缩步",
        "PRT E100 E300 ECLIPSE run_requested",
        "核对当前任务、输出目录和目标日期。请求已发送、进程退出码为 0、出现 END 或 Final cpu 均不能单独证明成功。"
        "在「数模与后处理 → 计算日志」查首个错误行、Problem、警告、缩步与强制接受步，"
        "核对最后报告时间和本次新生成的摘要及动态场。状态不明时先查原方案，不要重复启动。",
    ),
    (
        "数模经验 · RVCONSTT 相态冲突",
        "汽化油气比 相态冲突 气相缺省值",
        "RVCONSTT VaporizedOilGasRatio PVDG",
        "E100 2022.2 三相合成例中，气相记录把未指定的汽化油气比填成零，导出了与该含油方案冲突的 RVCONSTT。"
        "先核对 RUNSPEC、相态和物性表。仅在确认该参数应缺省时用对应 API 的未指定值。"
        "本例用 double.NaN 后独立重新导出，PRT 错误归零且产生本次摘要。不要盲删关键字或更改真实工区。",
    ),
    (
        "数模结果曲线与同刻对照",
        "数模结果 结果曲线 曲线统计 后处理 同刻对照 井曲线 摘要分片 未加载结果",
        "SMSPEC UNSMRY ProjectResults FPR FGPR WGPR WBHP RESULTS_NOT_LOADED",
        "先按方案、分类、井全名、指标和分量确认唯一曲线。未加载时可核查本机 SMSPEC 与同名 UNSMRY 或连续摘要分片。"
        "检查重启来源，区分空占位和命名井零值。按相同指标、单位和同一时刻对照，"
        "列出未匹配时间并另查步长与完井状态。不要直接拼接重启前后的累计量。",
    ),
    (
        "动态场切片与活动格",
        "动态场 切片 井位格子 活动格映射 有效格 遮罩错配",
        "EGRID PORV SGAS SWAT SOIL",
        "核对同一算例的 INIT 与 X 报告的网格维度、活动格数和顺序。若提供 EGRID，须确认掩码对应。"
        "仅用正 PORV 推断时标明依据和局限。按 IJK 对照压力与已输出的饱和度，缺相数据勿补零。"
        "局部差异同时看最大值、位置、涉及格数和孔隙体积占比。",
    ),
    (
        "E300 气量与湿气产率核对",
        "湿气 湿气量 产气目标 产气控制 气率控制",
        "WWGPR FWGPR WWGPT FWGPT GRAT WGRA",
        "E300 2022.2 的 WCONPROD 中，GRAT 用第 6 项气量，按井核对 WGPR。"
        "WGRA 用第 13 项湿气量，按井核对 WWGPR。两者不可互换，全场分别参考 FGPR 和 FWGPR。"
        "组分模式还应核对分离器或标准条件闪蒸设置、压力限制和井控切换。"
        "只有缺少所需指标时才考虑在独立算例的 SUMMARY 补输出。",
    ),
    (
        "井状态与采样时间",
        "井状态 井状态码 开关井时间 井状态平均 井状态对比 状态相同",
        "WSTAT WELL_STATE",
        "WSTAT 是分类码，不能以平均数或数值相减解释井况。本机 ECLIPSE 2022.2 摘要中 1 为生产、2 为注入、3 为关井。"
        "在「数模与后处理」统计各状态采样点数，按同井同刻检查是否相同。点数不等于时长。"
        "Ocean 侧保留原码。报告采样会晚于控制指令，请查原计划和 PRT 定位实际事件。",
    ),
    (
        "井控事件与关井复核",
        "井控事件 关井原因 井控切换 无法注入 无法流动 井底压力上限 停注 关井后为零",
        "WSTAT BHP",
        "在「数模与后处理 → 计算日志」查看井控事件，筛选井名和无法流动关井。"
        "先在本机摘要选择同批完整输出，再点击记录与「核对同井时点」。同名同时间表也可能是不同运行。"
        "区分计划关井、完井连接变化和井底压力受限。按原事件时间、后续报告与同一口井的 WSTAT、WBHP、WGIR 或 WGPR 交叉核实。"
        "关井后零压力不能当成实测地层压力，不要自动修改井控限值或重新提交。",
    ),
    (
        "数模经验 · 双井完井与导出位置",
        "双井导出 完井方案为空 完井方案锁 井控基准深度 导出格号",
        "CompletionsScenario BHPReferenceDepth SetCompletionsSet",
        "Petrel 2022.2 的独立双井例中，新策略未给出完井方案。先核对当前活动方案和目标井，需要写入时按接口获取方案锁。"
        "导出后用 WELSPECS、COMPDAT 对读格号、层段和套管。本例 BHPReferenceDepth 使用正深，与 EQUIL 的 DatumDepth 约定不同。"
        "按实际角点复查 J 方向，不能对其他网格直接反转。先在新工程验证。",
    ),
    (
        "数模经验 · WPI 单位冲突",
        "采液指数 生产指数单位 产能指数单位",
        "WPI PRODUCTIVITY_INDEX",
        "E100 2022.2 双井回读中，WPI 在 Ocean 标为无量纲，SMSPEC 标为 SM3/D/B。"
        "同井同刻的数值一致仍不能确认单位。在原文件核对来源、井名、量纲与模板，保留原值和单位未核实标记，禁止据此自动换算。",
    ),
    (
        "压力迭代次数与实际压力",
        "压力迭代 压力求解迭代 线性迭代 牛顿迭代",
        "MLINEARP NCPRLINS NLINEARP MSUMLINP NUMBER_PRESSURE_ITERATIONS",
        "MLINEARP 是压力迭代次数，不能按压力换算。NCPRLINS、NLINEARP 分别按线性和牛顿迭代统计，MSUMLINP 给出累计次数。"
        "诊断收敛时请对照时间步长、PRT 的缩步与强制接受记录。查看压力请查 FPR 或指定井 WBHP，并核实单位。",
    ),
]
_INDEX_LOCK = Lock()
_INDEX_VERSION = "5"
# Sibling manuals in an installed ECL suite. Never crawl the product root.
_COMPANIONS = {
    "ECLIPSE 技术说明": "eclipse/ecl_td",
    "文件格式": "fileformats/fileformats",
    "FrontSim 使用指南": "frontsim/frontsim_ug",
    "FrontSim 技术说明": "frontsim/frontsim_td",
    "PVTi": "pvti/pvti_rm",
    "SCAL": "scal/scal_ug",
    "SCHEDULE": "schedule/sche_ug",
    "SimOpt": "simopt/simo_ug",
    "FloGrid": "flogrid/flog_ug",
    "VFPi": "vfpi/vfpi_ug",
    "FloViz": "floviz/flov_ug",
    "ECLIPSE Office": "office/offi_ug",
    "近井模型": "nwm/nwbm_ug",
    "PlanOpt": "planopt/planopt_ug",
    "EXTRACT": "extract/extr_rm",
}
COLLECTIONS = frozenset(
    ("Petrel", "ECLIPSE", "Ocean API", "Ocean XML", "Ocean Help", *_COMPANIONS)
)
_OVERRIDES = {
    "孔隙度": "porosity",
    "网格": "grid",
    "井轨迹": "trajectory",
    "井分层": "well tops",
    "井层点": "marker",
    "分层点": "marker",
    "井集合": "boreholecollection",
    "井根": "wellroot",
    "原生步骤": "workstep",
    "原生断层": "faultinterpretation",
    "断层解释": "faultinterpretation",
    "断层": "fault",
    "测井曲线": "well log",
    "曲线版本": "welllogversion",
    "井曲线": "welllog",
    "测井": "log",
    "层位": "horizon",
    "构造面": "surface",
    "数模": "simulation",
    "岩性": "facies",
    "相对渗透率": "relative permeability",
    "相渗": "relative permeability",
    "渗透率": "permeability",
    "毛管压力": "capillary pressure",
    "毛管力": "capillary pressure",
    "特殊岩心": "scal",
    "饱和度": "saturation",
    "润湿性": "wettability",
    "流体": "fluid",
    "相态": "phase behavior",
    "露点": "dew point",
    "泡点": "bubble point",
    "注水": "water injection",
    "注气": "gas injection",
    "射孔": "perforation",
    "完井": "completion",
    "生产制度": "schedule",
    "开井": "open",
    "关井": "shut",
    "井控": "well control",
    "井底压力": "bottom hole pressure",
    "历史拟合": "history matching",
    "初始化": "initialization",
    "平衡": "equilibrium",
    "地质": "geological",
    "校正": "correction",
    "井头": "wellhead",
    "属性": "property",
    "工作流": "workflow",
    "井点": "well",
    "导入": "import",
    "导出": "export",
    "分层": "layering",
    "层面": "surface",
    "建模": "modeling",
    "质检": "quality",
    "参数": "argument",
    "事务": "transaction",
    "模拟": "simulation",
    "曲线": "log",
}
_ALSO_QUERY = {
    "断层棒": ("faultinterpretation", "faultinterpretationpolyline"),
    "原生断层": ("faultinterpretationpolyline", "createfaultinterpretation"),
    "测井曲线": ("welllog", "welllogversion", "welllogsample", "setsamples"),
    "井曲线": ("welllogversion", "welllogsample"),
    "岩性代码": ("welllog", "welllogsample"),
    "井分层": ("marker", "stratigraphy"),
    "井集合": ("getorcreateboreholecollection", "wellroot"),
    "相态": ("phase behaviour",),
    "井控": ("well controls", "wconprod", "wconinje"),
    "完井": ("completions", "compdat"),
    "井底压力": ("bottomhole pressure", "bhp"),
    "射孔": ("perforations",),
    "相渗": ("swof", "sgof"),
}


def _matches(query):
    q = query.casefold()
    terms = set(re.findall("[a-z][a-z0-9_]+", q))
    matches = []
    # In "井分层", 分层 denotes the well picks, not the grid's layering.
    generic = q.replace("井分层", " ")
    for i, (title, zh, en, rule) in enumerate(_GUIDES):
        weight = sum(len(k) for k in zh.split() if k in (generic if k == "分层" else q))
        hits = terms & set(en.casefold().split())
        weight += 3 * len(hits)
        # A diagnostic identifier is more specific than the simulator family.
        if hits & {
            "rvconstt",
            "wwgpr",
            "fwgpr",
            "grat",
            "wgra",
            "wstat",
            "well_state",
            "bhpreferencedepth",
            "completionsscenario",
            "wpi",
            "mlinearp",
            "vaporizedoilgasratio",
            "geterrors",
            "case_project_unsaved",
            "results_not_loaded",
            "cvcrit",
            "canexecute",
            "command_unsafe_probe",
            "command_state_changed",
            "command_state_unverified",
            "command_context_unavailable",
            "splittingandgroupingsubjectsettingsdialog",
        }:
            weight += 15
        if "MarkerCollection" in en and ({"well", "tops"} <= terms or "井分层" in q):
            weight += 8
        if weight:
            matches.append((weight, -i))
    return [-i for _, i in sorted(matches, reverse=True)]


def rules(query):
    return [_GUIDES[i][3] for i in dict.fromkeys(_matches(query)[:4] + [2, 6, 9])]


def _roots():
    petrel = catalog._public().parent
    ecl = Path(os.environ.get("UGSCI_ECLIPSE_HELP", r"C:\ecl\2022.2\eclipse\ecl_rm"))
    extra = os.getenv("UGSCI_OCEAN_HELP")
    docs = {"Petrel": petrel / "Dox" / "HelpCenter" / "xml", "ECLIPSE": ecl}
    if ecl.parent.name.casefold() == "eclipse" and ecl.name.casefold() == "ecl_rm":
        for label, relative in _COMPANIONS.items():
            folder = ecl.parent.parent / relative
            if folder.is_dir() and not (
                folder.is_symlink() or folder.parent.is_symlink()
            ):
                docs[label] = folder
    if extra:
        docs["Ocean Help"] = Path(extra)
    return docs, petrel / "Public"


def _key():
    dirs, public = _roots()
    rows = [_INDEX_VERSION, str(public)]
    for name, folder in dirs.items():
        rows.extend(
            [
                name,
                str(folder),
                str(folder.stat().st_mtime_ns) if folder.exists() else "-",
            ]
        )
    for path in sorted(public.glob("Slb.Ocean*")):
        if path.suffix.lower() in (".xml", ".dll"):
            rows.extend(
                [path.name, str(path.stat().st_mtime_ns), str(path.stat().st_size)]
            )
    import hashlib

    return hashlib.sha256("\n".join(rows).encode()).hexdigest()[:16]


def _clean(html):
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", html))).strip()


def _sources(issues):
    folders, public = _roots()
    for name, folder in folders.items():
        if not folder.is_dir():
            issues.append(f"{name} 帮助目录未安装。")
            continue

        def read(f, name=name, folder=folder):
            if (
                f.suffix.casefold() not in (".html", ".htm")
                or not f.is_file()
                or f.is_symlink()
            ):
                return None
            try:
                if f.stat().st_size > 8 * 1024 * 1024:
                    issues.append(f"{name} 单页超过索引限制。")
                    return None
                source_bytes = f.read_bytes()
                # Some installed manuals use legacy Western European encodings.
                legacy = re.search(
                    rb"""(?:encoding|charset)\s*=\s*["']?(?:iso-8859-1|windows-1252)\b""",
                    source_bytes[:1024],
                    re.IGNORECASE,
                )
                raw = source_bytes.decode(
                    "cp1252" if legacy else "utf-8-sig", errors="replace"
                )
                title = re.search(
                    r"<title\b[^>]*>(.*?)</title>", raw, re.DOTALL | re.IGNORECASE
                )
                title = (
                    _clean(title[1])
                    if title
                    else f.stem.split("=")[0].replace("_", " ")
                )
                raw = re.sub(
                    r"<(script|style|head)\b[^>]*>.*?</\1>",
                    " ",
                    raw,
                    flags=re.IGNORECASE | re.DOTALL,
                )
                return (
                    name,
                    title[:280],
                    f.relative_to(folder).as_posix(),
                    _clean(raw)[:60000],
                )
            except OSError:
                issues.append(f"{name} 存在无法读取的帮助页。")

        paths = sorted(
            f
            for f in (folder.rglob("*") if name == "Ocean Help" else folder.iterdir())
            if f.suffix.lower() in (".html", ".htm")
        )
        with ThreadPoolExecutor(max_workers=8) as pool:
            for start in range(0, len(paths), 80):
                yield from filter(None, pool.map(read, paths[start : start + 80]))
    for xml in sorted(public.glob("Slb.Ocean.*.xml")):
        try:
            tree = ET.parse(xml)
            for entry in tree.iterfind("members/member"):
                member = entry.get("name", "")
                text = " ".join(" ".join(entry.itertext()).split())
                if member:
                    yield (
                        "Ocean XML",
                        member[2:].split("(")[0],
                        xml.name + "#" + member,
                        text[:4000],
                    )
        except (OSError, ET.ParseError):
            issues.append("个别 Ocean XML 未能解析。")
    if public.is_dir():
        try:
            files = tuple(
                sorted(
                    (p.name, p.stat().st_mtime_ns, p.stat().st_size)
                    for p in public.glob("Slb.Ocean*.dll")
                )
            )
            with catalog._LOCK:
                rows, notes = catalog._read(public, files)
            if notes:
                issues.append("部分 Ocean 声明不可读取。")
            for assembly, t, kind, s in rows:
                if kind != "Assembly":
                    yield (
                        "Ocean API",
                        t.rsplit(".", 1)[-1] + " · " + s[:180],
                        assembly + ".dll#" + t,
                        s,
                    )
        except (OSError, ValueError, subprocess.SubprocessError):
            issues.append("本机 Ocean 公开声明不可用，请检查安装环境。")


def _index(force=False):
    folder = root() / "knowledge"
    folder.mkdir(parents=True, exist_ok=True)
    db = folder / ("manuals-" + _key() + ".sqlite")
    if not force and db.is_file():
        return db
    with _INDEX_LOCK:
        if not force and db.is_file():
            return db
        tmp = folder / (uuid4().hex + ".sqlite")
        try:
            issues = []
            with closing(sqlite3.connect(tmp)) as con:
                con.execute("pragma temp_store=MEMORY")
                con.execute(
                    "create virtual table docs using fts5(kind UNINDEXED,title,source UNINDEXED,body,tokenize='unicode61')"
                )
                con.executemany("insert into docs values (?,?,?,?)", _sources(issues))
                con.execute("create table info(name text, count integer)")
                con.execute(
                    "insert into info select kind,count(*) from docs group by kind"
                )
                con.executemany(
                    "insert into info values (?,0)", [(s,) for s in sorted(set(issues))]
                )
                con.commit()
            tmp.replace(db)
        finally:
            tmp.unlink(missing_ok=True)
    return db


def _terms(query):
    terms = re.findall(r"[A-Za-z][A-Za-z0-9_]{1,60}", query)
    remaining = query
    for key, value in _OVERRIDES.items():
        if key in remaining:
            terms.append(value)
            remaining = remaining.replace(key, " ")
    for key, extras in _ALSO_QUERY.items():
        if key in query:
            terms.extend(extras)
    if not terms:
        for i in _matches(query)[:2]:
            terms.extend(_GUIDES[i][2].split()[:2])
    return list(dict.fromkeys(t.casefold() for t in terms))[:9]


def search(query, limit=10, *, refresh=False, local_excerpt=False, kind=""):
    if (
        not isinstance(query, str)
        or len(query) > 300
        or type(limit) is not int
        or not 1 <= limit <= 30
    ):
        return client.failure(
            "INVALID_QUERY", "请输入 300 字内的关键词，最多返回 30 条。", "query"
        )
    if not isinstance(kind, str) or (kind and kind not in COLLECTIONS):
        return client.failure(
            "INVALID_SOURCE", "请选择本机资料来源，或切换到全部资料。", "kind"
        )
    hits = []
    for i in [] if kind else _matches(query)[:2]:
        title, _, _, rule = _GUIDES[i]
        hits.append(
            {"kind": "建模检查", "title": title, "source": "UGSci", "note": rule}
        )
    try:
        db = _index(refresh)
        with closing(sqlite3.connect(db.as_uri() + "?mode=ro", uri=True)) as con:
            info = dict(con.execute("select * from info"))
            if kind and not info.get(kind):
                return client.failure(
                    "MISSING_SOURCE",
                    "该来源没有已索引的条目。请检查安装或重建索引。",
                    "kind",
                )
            terms = _terms(query)
            if terms:
                expr = " OR ".join('"' + t + '"' for t in terms)
                # Keep multiple domains visible even when one has many hits.
                rows = list(
                    con.execute(
                        "select kind,title,source,bm25(docs,0,12,0,1) as score,"
                        "snippet(docs,3,'','','…',18) from docs "
                        "where docs match ? and (? = '' or kind = ?) order by score limit 150",
                        (expr, kind, kind),
                    )
                )
                counts = Counter()
                seen = set()
                ranked = []
                for i, (collection, title, source, _, extract) in enumerate(rows):
                    if (collection, title) in seen:
                        continue
                    seen.add((collection, title))
                    item = {"kind": collection, "title": title, "source": source}
                    if local_excerpt:
                        item["excerpt"] = extract[:220]
                    ranked.append((i + counts[collection] * 7, item))
                    counts[collection] += 1
                hits.extend(r for _, r in sorted(ranked, key=lambda p: p[0]))
    except (sqlite3.Error, OSError, ValueError) as exc:
        return client.failure(
            "KNOWLEDGE_INDEX",
            f"本机资料索引未就绪（{type(exc).__name__}），请核实安装位置与可用空间后重建。",
            "knowledge",
        )
    return {
        "ok": True,
        "result": {
            "kind": kind,
            "items": hits[:limit],
            "counts": {k: v for k, v in info.items() if v},
            "warnings": [k for k, v in info.items() if not v],
            "guides": len(_GUIDES),
        },
    }
