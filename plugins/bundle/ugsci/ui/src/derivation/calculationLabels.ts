// Presentation only. Stored snapshots, identifiers, expressions and replay
// arguments must keep the spelling used by the engine.
const operations: Record<string, string> = {
  "storage.inventory.accounting": "储气库库存核算",
  "storage.inventory.effective_controlled": "有效控制库存计算",
  "storage.inventory.evaluate": "储气库库存评估",
  "storage.capacity.evaluate": "储气库库容评估",
  "storage.injection_allocation.optimize": "注气量分配优化",
  "storage.production_allocation.optimize": "采气量分配优化",
  "storage.scenario.optimize": "储气库方案优选",
  "storage.history.import": "注采历史导入",
  "storage.history.list": "注采历史",
  "storage.dynamics.analyze": "注采动态分析",
  "production.decline.fit": "产量递减拟合",
  "production.decline.forecast": "产量递减预测",
  "production.decline.eur": "最终可采量估算",
  "production.ipr.vogel": "油井产能计算",
  "production.nodal_analysis": "节点分析",
  "reservoir.volumetrics.oil_in_place": "原油地质储量计算",
  "reservoir.material_balance.oil": "油藏物质平衡",
  "reservoir.material_balance.gas_pz": "气藏物质平衡",
  "validation.conservation_check": "守恒校核",
  "units.convert": "单位换算",
  "fluid.pvt.standing_black_oil": "黑油物性计算",
  "fluid.flash": "流体闪蒸计算",
  "fluid.pvt": "流体物性计算",
  "fluid.phase_envelope": "相包络线计算",
  "pipeline.flow": "管道流动计算",
  "process.simulation": "流程模拟",
  "welllog.las.read": "读取测井数据",
  "welllog.quality.validate": "测井质量检查",
  "welllog.las.export": "导出测井数据",
  "math.symbolic": "符号计算",
  "statistics.bayesian": "贝叶斯估计",
  "statistics.modeling": "统计建模",
  "optimization.multi_objective": "多目标优化",
  "machine_learning.modeling": "机器学习建模",
  "simulation.discrete_event": "离散事件模拟",
  "graph.analysis": "网络分析",
  "geospatial.analysis": "空间分析",
  "visualization.open": "模型可视化",
  "visualization.property": "属性可视化",
  "visualization.benchmark": "可视化性能测试",
};

const fields: Record<string, string> = {
  result: "计算结果",
  results: "计算结果",
  value: "数值",
  units: "单位",
  unit: "单位",
  input: "输入",
  derived: "推导值",
  output: "输出",
  source: "来源",
  symbol: "符号",
  variable: "变量",
  gas_volume: "气体体积",
  peak_daily_rate: "高峰日采气量",
  design_peak_daily_rate: "设计高峰日采气量",
  peak_daily_compliance_percent: "高峰日产达标率",
  design_working_gas: "设计工作气量",
  working_gas_compliance_percent: "工作气达标率",
  numerical_denominator_relative_tolerance: "分母相对容差",
  maximum_inverse_withdrawal_fraction: "采出比例倒数上限",
  high_sensitivity_warning_above: "高敏感度预警阈值",
  pressure_window: "压力范围",
  "p/z": "当前 p/Z",
  "p_i/z_i": "初始 p/Z",
  initial_pz: "初始 p/Z",
  current_pz: "当前 p/Z",
  depletion_fraction: "衰竭比例",
  rf: "采收率",
  name: "名称",
  description: "说明",
  method: "计算方法",
  status: "状态",
  type: "类型",
  count: "数量",
  total: "合计",
  passed: "是否通过",
  time: "时间",
  date: "日期",
  start: "开始时间",
  end: "结束时间",
  duration: "持续时间",
  days: "天数",
  warnings: "注意事项",
  assumptions: "计算假设",
  applicability: "适用条件",
  data: "数据",
  stats: "统计结果",
  series: "数据序列",
  curve: "曲线",
  curves: "曲线",
  forecast: "预测产量",
  rate: "产量",
  rates: "产量",
  candidate_models: "候选模型",
  model: "模型",
  recommended: "推荐模型",
  is_auto: "自动选择",
  fit_start: "拟合起点",
  fit_end: "拟合终点",
  fits: "拟合结果",
  qi: "初始产量",
  di: "初始递减率",
  b: "递减指数",
  final_rate: "期末产量",
  effective_end: "有效截止时间",
  cumulative: "累计产量",
  cumulative_production: "累计产量",
  economic_limit_used: "采用经济极限",
  forecast_end_used: "采用预测截止时间",
  data_points: "数据点数",
  forecast_points: "预测点数",
  candidate_count: "候选数",
  rmse: "均方根误差",
  mae: "平均绝对误差",
  r_squared: "决定系数",
  aic: "赤池信息准则",
  adjusted_r_squared: "调整决定系数",
  ooip: "原油地质储量",
  ogip: "原始天然气地质储量",
  estimated_ogip: "估算原始气量",
  estimated_ooip: "估算原始油量",
  oil_in_place: "原油地质储量",
  remaining_gas: "剩余气量",
  recovery_factor: "采收率",
  produced_gas: "累计产气量",
  produced_oil: "累计产油量",
  initial_p_over_z: "初始 p/Z",
  current_p_over_z: "当前 p/Z",
  initial_pressure: "初始压力",
  current_pressure: "当前压力",
  pressure: "压力",
  pressure_drop: "压降",
  initial_z_factor: "初始偏差系数",
  current_z_factor: "当前偏差系数",
  temperature: "温度",
  initial_inventory: "期初库存",
  final_inventory: "期末库存",
  cumulative_injected: "累计注气量",
  cumulative_produced: "累计采气量",
  net_change: "库存净变化",
  inventory: "库存量",
  book_inventory: "账面库存",
  effective_inventory: "有效控制库存",
  book_inventory_fill_percent: "账面库存充满率",
  book_inventory_source: "账面库存来源",
  book_minus_effective_inventory: "账面与有效库存差额",
  effective_to_book_percent: "有效库存占账面比例",
  effective_minus_book_percent: "有效与账面库存相对差",
  effective_inventory_design_compliance_percent: "有效库存达标率",
  design_capacity: "设计库容",
  maximum_capacity: "最大库容",
  minimum_inventory: "最低库存",
  working_gas: "工作气量",
  cushion_gas: "垫底气量",
  working_gas_fraction: "工作气占比",
  layers: "分层结果",
  layer: "层位",
  layer_count: "层数",
  pore_volume: "孔隙体积",
  minimum_pressure: "最低压力",
  maximum_pressure: "最高压力",
  pressure_basis: "压力基准",
  pressure_unit: "压力单位",
  gas_volume_unit: "气量单位",
  injection_end_p_over_z: "注末压力与偏差系数之比",
  evaluation_p_over_z: "评价期压力与偏差系数之比",
  p_over_z_depletion: "压力与偏差系数比值降幅",
  withdrawal_fraction: "采出比例",
  inverse_withdrawal_fraction: "采出比例倒数",
  cycle_id: "注采周期",
  injection_end_state_id: "注末状态",
  evaluation_state_id: "评价状态",
  review_status: "复核状态",
  quality_gate: "质量检查",
  equation: "计算公式",
  quantity_definition: "指标定义",
  constraint_status: "约束状态",
  feasible: "可行",
  feasibility_percent: "可行比例",
  scenario_count: "方案数",
  scenarios: "候选方案",
  feasible_scenario_count: "可行方案数",
  recommended_scenario: "推荐方案",
  pareto_count: "非支配方案数",
  score: "评分",
  direction: "方向",
  well: "井名",
  wells: "井别结果",
  available: "可用",
  available_well_count: "可用井数",
  allocated_rate: "分配流量",
  target_rate: "目标流量",
  requested_rate: "需求流量",
  minimum_rate: "最低流量",
  maximum_rate: "最大流量",
  headroom: "剩余裕量",
  aggregate_maximum_rate: "合计最大流量",
  aggregate_minimum_rate: "合计最低流量",
  oversupply_rate: "超额流量",
  unmet_rate: "缺口流量",
  residual: "残差",
  relative_error: "相对误差",
  tolerance: "容差",
  iterations: "迭代次数",
  relative_balance_error: "相对平衡误差",
  actual_final_inventory: "实际期末库存",
  expected_final_inventory: "预计期末库存",
  from_unit: "原单位",
  to_unit: "目标单位",
  absolute_open_flow_rate: "无阻流量",
  flowing_bottomhole_pressure: "井底流压",
  flowing_pressure: "流压",
  inflow_pressure: "流入压力",
  outflow_pressure: "流出压力",
  operating_rate: "工作点产量",
  bubble_point_pressure: "泡点压力",
  solution_gor: "溶解气油比",
  oil_fvf: "原油体积系数",
  oil_specific_gravity: "原油相对密度",
  pressure_to_bubble_point_ratio: "压力与泡点压力比",
  underground_withdrawal: "地下采出量",
  oil_expansion: "原油膨胀量",
  formation_water_rock_expansion: "地层水和岩石膨胀量",
  total_expansion: "总膨胀量",
  net_water_support: "净水侵量",
  water_support_fraction: "水侵贡献比例",
  hydrocarbon_pore_fraction: "含烃孔隙比例",
  derived_expression: "推导结果",
  transformed_expression: "变换结果",
  sample_count: "样本数",
  observation_count: "观测数",
  posterior_mean: "后验均值",
  posterior_std: "后验标准差",
  training_r_squared: "训练集决定系数",
  training_rmse: "训练集均方根误差",
  intercept: "截距",
  real: "实部",
  imag: "虚部",
  solution_count: "解的数量",
  roots: "方程根",
  solutions: "求解结果",
  arrivals: "到达数",
  average_wait: "平均等待时间",
  maximum_wait: "最长等待时间",
  servers: "服务台数",
  node_count: "节点数",
  edge_count: "边数",
  component_count: "分量数",
  density: "密度",
  point_count: "点数",
  depth: "深度",
  depth_unit: "深度单位",
  curve_count: "曲线数",
  well_name: "井名",
  mean: "均值",
  min: "最小值",
  max: "最大值",
  sum: "总和",
  std: "标准差",
  median: "中位数",
};

const terms: Record<string, string> = {
  separated_inventory_indicator_workflow: "库存指标分项评估",
  injection_production_accounting: "注采平衡核算",
  layered_p_over_z_withdrawal: "分层压降法",
  arps_forecast: "阿普斯递减预测",
  arps_curve_fit: "阿普斯递减拟合",
  analytical_integration: "解析积分",
  las_export: "测井数据导出",
  las_read: "读取测井数据",
  ugsci_qc: "数据质量检查",
  sympy_parse: "解析公式",
  sympy_solve: "符号求解",
  sympy_subs_evalf: "代入求值",
  sympy_expand: "展开公式",
  sympy_factor: "因式分解",
  sympy_simplify: "化简公式",
  true: "是",
  false: "否",
  succeeded: "已完成",
  completed: "已完成",
  pending: "待处理",
  failed: "失败",
  passed: "已通过",
  curated: "审定公式",
  pending_review: "待复核",
  calculated_recommendation_pending_review: "待工程复核",
  injection: "注气",
  production: "采气",
  withdrawal: "采气",
  absolute: "绝对压力",
  apparent_formation: "视地层压力",
  report_defined: "报告指定基准",
  exponential: "指数递减",
  harmonic: "调和递减",
  hyperbolic: "双曲递减",
  auto: "自动选择",
  p_over_z: "压力与偏差系数比值法",
  bounded_weighted_water_filling: "带边界的加权分配法",
  pressure_envelope_ideal_gas_scaling: "按压力范围进行理想气体折算",
  constraint_screening_weighted_score_pareto: "约束筛选与加权多目标排序",
  input: "输入",
  derived: "推导",
  constant: "常量",
  user_input: "用户输入",
  freeform: "自由公式",
  library: "公式库",
};

function keyOf(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\s_.·-]+/g, "_");
}

const titles = new Map(
  Object.entries(operations).map(([key, label]) => [keyOf(key), label]),
);
titles.set("dry_gas_p/z_material_balance", "干气气藏物质平衡");
titles.set("ugsci_result", "计算结果");

export function calculationTitle(value: unknown, operation?: unknown): string {
  const text = String(value ?? "").trim();
  if (/[\u3400-\u9fff]/.test(text)) return text;
  return (
    titles.get(keyOf(text)) ||
    titles.get(keyOf(String(operation ?? ""))) ||
    "计算结果"
  );
}

export function calculationLabel(name: string): string {
  const key = keyOf(name);
  if (Object.prototype.hasOwnProperty.call(fields, key)) return fields[key];
  const match =
    /^(?:layers|rates|pressure[ _]window|quality[ _]gate|book[ _]inventory[ _]accounting)\.(.+)$/.exec(
      name,
    );
  return match ? calculationLabel(match[1]) : name;
}

const units: Record<string, string> = {
  "1e8_sm3": "亿标方",
  "1e4_sm3/d": "万标方/日",
  dimensionless: "无量纲",
  mpa: "MPa",
  kpa: "kPa",
  month: "月",
  day: "天",
  year: "年",
  hour: "小时",
};

export function calculationUnit(value: string): string {
  return Object.prototype.hasOwnProperty.call(units, value)
    ? units[value]
    : value;
}

export function measurement(value: string): string {
  return value.replace(/^(.*\d) (\S+)$/, (_, number, unit) =>
    unit === "%" ? number + "%" : number + " " + calculationUnit(unit),
  );
}

// Only numeric fractions from the recovery_factor field are percentages.
// Physical rates, z-factors and values already carrying units stay unchanged.
export function calculationMetric(value: unknown, field: unknown): string {
  const text = calculationValue(value);
  if (
    keyOf(String(field)) === "recovery_factor" &&
    /^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(text)
  ) {
    return new Intl.NumberFormat("zh-CN", {
      style: "percent",
      maximumSignificantDigits: 6,
    }).format(Number(text));
  }
  return measurement(text);
}

export function calculationValue(value: unknown): string {
  const text = String(value ?? "—");
  const key = keyOf(text);
  return Object.prototype.hasOwnProperty.call(terms, key) ? terms[key] : text;
}

const notes: Record<string, string> = {
  "At least one layer has an inverse withdrawal fraction above 20; treat the p/Z estimate as high-sensitivity and cross-check pressure and Z factors.":
    "至少一层的采出比例倒数超过 20，估算对参数敏感，请复核压力和偏差系数。",
  "At least one Z factor is outside the broad engineering screening range [0.2, 2.0]; confirm the PVT basis before use.":
    "至少一个偏差系数超出工程筛选范围 0.2～2.0，请核实流体物性数据。",
  "Pressure basis is report-defined/apparent formation pressure; this is an empirical engineering p/Z estimate. Do not reinterpret it as thermodynamic absolute pressure without independent calibration.":
    "采用报告指定压力或视地层压力。未经独立标定，不能将此经验估算中的压力视为热力学绝对压力。",
  "The effective-inventory value is a calculation/review candidate, not an approved capacity.":
    "有效库存为待复核的计算值，尚未核定为库容。",
  "Requested rate exceeds available aggregate deliverability":
    "需求流量超过可用井的合计供给能力。",
  "Requested rate is below aggregate minimum operating rates":
    "需求流量低于各井最低运行流量之和。",
  "Unavailable wells are excluded from the allocation": "分配时排除不可用井。",
  "Early-stage bounded allocation screening": "用于有上下限的初步分配筛选。",
  "Effective inventory exceeds book inventory. Review layer pressure/Z inputs and metering boundaries before interpreting the book/effective difference.":
    "有效库存超过账面库存，请先复核各层压力、偏差系数和计量边界。",
  "Working gas exceeds effective controlled inventory; verify quantity definitions and time boundaries.":
    "工作气量超过有效控制库存，请核实指标定义和统计时段。",
  "Each available well is represented by an independent rate bound":
    "每口可用井独立设置流量上下限。",
  "Residual rate is distributed proportionally to declared priority weights":
    "剩余流量按指定的优先级权重分配。",
  "No pressure, tubing, network or transient well interaction is inferred":
    "未考虑压力、油管、管网及井间瞬态相互作用。",
  "The recommendation remains pending engineering review":
    "建议方案仍需工程复核。",
  "Early-stage storage injection/production allocation screening":
    "用于储气库注采分配方案初筛。",
  "Use coupled well/network simulation for approved operating schedules":
    "核定运行计划时需进行井筒与管网耦合模拟。",
  "No scenario satisfies all declared constraints":
    "没有方案满足全部约束条件。",
  "Fewer than three feasible scenarios; ranking and Pareto coverage are limited":
    "可行方案不足三个，排序和非支配解覆盖范围有限。",
  "All volumes use the same standard reference conditions":
    "所有体积采用相同的标准参比条件。",
  "Injection and production totals share one accounting time boundary":
    "注气量和采气量使用同一核算时段。",
  "Book/accounting inventory; not effective controlled inventory":
    "此处为账面库存，与有效控制库存口径不同。",
  "Each row uses one layer, one production segment and consistent state boundaries":
    "每行对应一个层位和一个采气段，且状态边界一致。",
  "Pressure is an average equilibrium reservoir pressure for that layer":
    "压力取各层的平均平衡地层压力。",
  "Z factors correspond to the same composition, temperature and pressure states":
    "偏差系数对应相同组分及相应的温度和压力状态。",
  "Layer results are calculated independently before aggregation":
    "各层独立计算后汇总。",
  "Both states use the explicitly declared pressure basis; no pressure conversion is performed":
    "两种状态均使用指定的压力基准，不进行压力换算。",
  "Effective controlled inventory (Grm) evaluation": "用于有效控制库存评估。",
  "Not working gas, cushion gas, book inventory or Gr-Grmin":
    "需与工作气量、垫底气量、账面库存和库存差额区分。",
  "Use reservoir simulation, RTA or geological models for cross-validation when available":
    "条件允许时，使用油藏模拟、产量递减分析或地质模型交叉验证。",
  "No available well can satisfy the requested rate":
    "当前没有可满足需求流量的可用井。",
  "Effective inventory is calculated independently from book inventory and working gas":
    "有效库存独立于账面库存和工作气量计算。",
  "Calculation output is always pending review; approval is an external workflow":
    "计算结果待复核，审批需另行完成。",
  "Deterministic inventory-evaluation summary after input-data gating":
    "输入数据校验后的库存评估摘要。",
  "Each layer uses a connected pore volume and explicit maximum/minimum pressure/Z states":
    "各层使用连通孔隙体积及明确的最高、最低压力和对应偏差系数。",
  "Ideal-gas pressure/temperature scaling is used to convert reservoir volume to standard gas volume":
    "按理想气体温压关系将地层体积折算为标准气量。",
  "No water influx, geomechanics, non-equilibrium effects or well deliverability are inferred":
    "未考虑水侵、地质力学、非平衡效应及单井产能。",
  "The output is a screening estimate pending engineering review and model cross-check":
    "初筛估算需经工程复核和模型交叉验证。",
  "Early-stage pressure-envelope capacity screening":
    "用于按压力范围初筛库容。",
  "Use compositional/PVT simulation and deliverability studies for approved design capacity":
    "核定设计库容前，需开展组分模拟、流体物性模拟和产能研究。",
  "Objective metrics are commensurated only through min-max normalization across supplied scenarios":
    "目标指标仅按所给方案的最大值和最小值归一化。",
  "Constraint and objective values are treated as scalar snapshot metrics":
    "约束值和目标值按单个时点的标量处理。",
  "The recommendation is a screening result and requires engineering review":
    "推荐方案为初筛结果，需工程复核。",
  "Transparent comparison of candidate storage operating scenarios":
    "用于储气库运行方案对比。",
  "Use coupled simulation and uncertainty analysis before approving a plan":
    "方案获批前需进行耦合模拟和不确定性分析。",
  "Volumetric dry-gas p/z material balance": "定容干气气藏物质平衡",
  "No water influx, gas cap, or rock compressibility correction":
    "未进行水侵、气顶和岩石压缩性校正。",
  "Dry or near-dry gas reservoir": "适用于干气或近干气气藏。",
  "Single average pressure and z-factor per state":
    "每种状态采用一个平均压力和一个偏差系数。",
  "Estimated remaining gas is negative; review units and p/z inputs":
    "估算剩余气量为负，请复核单位、压力和偏差系数。",
  "Production data is from a single well or aggregate":
    "生产数据来自单井或汇总记录。",
  "Forecast assumes decline parameters remain constant":
    "预测期间递减参数保持不变。",
  "Forecast rates are not monotonically decreasing":
    "预测产量未呈单调递减趋势。",
  "EUR computed via integration of Arps decline equation":
    "对阿普斯递减方程积分估算最终可采量。",
  "Cumulative production is non-negative by construction":
    "计算应满足累计产量非负。",
  "For a volumetric dry-gas reservoir, produced gas is the product of OGIP and the fractional depletion of the p/z ratio.":
    "定容干气气藏的累计产气量等于原始地质储量乘以压力与偏差系数比值的相对降幅。",
  "Re-arrange the balance so the unknown OGIP is isolated: OGIP = G_p / (1 - (p/z)/(p_i/z_i)).":
    "将物质平衡方程移项，求原始地质储量 OGIP = G_p / (1 - (p/z)/(p_i/z_i))。",
  "AI-推导 / 未审校": "智能推导，未经审校",
  "此推导由 AI 自由构建，未经审校。请核实公式与单位。":
    "此推导由模型生成，未经审校，请核实公式与单位。",
  "Initial p/z ratio": "初始压力与偏差系数之比",
  "Current p/z ratio": "当前压力与偏差系数之比",
  "Initial pressure divided by initial z-factor": "初始压力除以初始偏差系数",
  "Current pressure divided by current z-factor": "当前压力除以当前偏差系数",
  "Depletion material-balance equation": "衰竭物质平衡方程",
  "Depletion denominator is well-conditioned": "衰竭项分母稳定性检查",
  "Solve for OGIP": "求解原始地质储量",
  "Original gas in place (standard volume)": "原始地质储量（标准体积）",
  "Dry-gas p/z material balance": "干气气藏物质平衡",
  "Depletion fraction": "衰竭比例",
  "Recovery factor": "采收率",
  "Remaining gas": "剩余气量",
  "Initial pressure (p_i)": "初始压力",
  "Current pressure (p)": "当前压力",
  "Produced gas (G_p)": "累计产气量",
  "Initial z-factor (z_i)": "初始偏差系数",
  "Current z-factor (z)": "当前偏差系数",
  "Initial average reservoir pressure": "初始平均地层压力",
  "Current average reservoir pressure": "当前平均地层压力",
  "Cumulative gas produced (surface volume)": "累计产气量（地面体积）",
  "Gas compressibility factor at initial state": "初始状态气体偏差系数",
  "Gas compressibility factor at current state": "当前状态气体偏差系数",
};

export function calculationNote(value: string): string {
  return value
    .split(" · ")
    .map((line) => {
      if (Object.prototype.hasOwnProperty.call(notes, line)) return notes[line];
      if (line.startsWith("parser: ")) return "解析器标识 " + line.slice(8);
      const limit =
        /^(.+); must be above ([0-9.e+-]+) for a stable OGIP estimate\.$/i.exec(
          line,
        );
      if (limit)
        return (
          limit[1] + "，该值须大于 " + limit[2] + "，才能稳定估算原始地质储量。"
        );
      if (line.startsWith("Define ")) return "定义 " + line.slice(7);
      return line;
    })
    .join(" · ");
}
