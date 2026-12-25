// Summary identifiers seen in ECLIPSE 2022.2 and their Ocean counterparts.
// These labels never grant access to an operation, change a requested metric,
// imply units, or replace the original names in a request.
const special = [
  ["TIMESTEP_LENGTH", "TIMESTEP", "时间步长"],
  ["CPU_TIME", "TCPUTS", "本步 CPU 用时"],
  ["CPU_TIME_CUML", "TCPU", "累计 CPU 用时"],
  ["CPU_TIME_PER_SIMULATION_TIME", "TCPUDAY", "每模拟日 CPU 用时"],
  ["CUML_AVERAGE_NEWTON_FLASH", "NEWTFL", "累计平均闪蒸牛顿迭代次数"],
  ["ELAPSED_TIME", "ELAPSED", "实际耗时"],
  ["FRACTION_IMPLICIT_CELLS_AIM", "NAIMFRAC", "AIM 隐式网格百分比"],
  ["MAX_CHANGE_PRESSURE", "MAXDPR", "最大压力变化"],
  ["MAX_CHANGE_SATURATION_GAS", "MAXDSG", "最大含气饱和度变化"],
  ["MAX_CHANGE_SATURATION_OIL", "MAXDSO", "最大含油饱和度变化"],
  ["MAX_CHANGE_SATURATION_WATER", "MAXDSW", "最大含水饱和度变化"],
  ["MAX_NUMBER_LINEAR_ITERATIONS_PER_NEWTON", "NLINSMAX", "单次牛顿迭代的最多线性迭代次数"],
  ["MINIMUM_NUMBER_LINEAR_ITERATIONS_PER_NEWTON", "NLINSMIN", "单次牛顿迭代的最少线性迭代次数"],
  ["NUMBER_BUGS_CUML", "MSUMBUG", "累计程序故障数"],
  ["NUMBER_CALLS_FALLBACK_ROUTINES_FLASH", "NBAKFL", "备用闪蒸方法调用次数"],
  ["NUMBER_COMMENTS_CUML", "MSUMCOMM", "累计注释数"],
  ["NUMBER_ERRORS_CUML", "MSUMERR", "累计错误数"],
  ["NUMBER_LINEAR_ITERATIONS", "MLINEARS", "线性迭代次数"],
  ["NUMBER_LINEAR_ITERATIONS_CUML", "MSUMLINS", "累计线性迭代次数"],
  ["NUMBER_LINEAR_ITERATIONS_PER_NEWTON", "NLINEARS", "每次牛顿迭代的线性迭代次数"],
  ["NUMBER_MESSAGES_CUML", "MSUMMESS", "累计消息数"],
  ["NUMBER_NEWTON_ITERATIONS", "NEWTON", "牛顿迭代次数"],
  ["NUMBER_PRESSURE_ITERATIONS", "MLINEARP", "压力迭代次数"],
  ["NUMBER_PRESSURE_ITERATIONS_PER_LINEAR", "NCPRLINS", "每次线性迭代的压力迭代次数"],
  ["NUMBER_PRESSURE_ITERATIONS_PER_NEWTON", "NLINEARP", "每次牛顿迭代的压力迭代次数"],
  ["NUMBER_PRESSURE_ITERATIONS_SINCE_START", "MSUMLINP", "累计压力迭代次数"],
  ["NUMBER_PROBLEMS_CUML", "MSUMPROB", "累计问题数"],
  ["NUMBER_WARNINGS_CUML", "MSUMWARN", "累计警告数"],
  ["TOTAL_NUMBER_NEWTON_ITERATIONS", "MSUMNEWT", "累计牛顿迭代次数"],
  ["TOTAL_NUMBER_STABILITY_TEST_CALCULATIONS_PERFORMED", "NNUMST", "相稳定性计算总次数"],
  ["TOTAL_NUMBER_TWO_PHASE_FLASH_CALCULATIONS_PERFORMED", "NNUMFL", "两相闪蒸计算总次数"],
];
const specialByMetric = new Map(special.map(([metric, code]) => [metric, code]));
const specialByCode = new Map(special.map(([, code, label]) => [code, label]));
export const fieldKeyword = metric => specialByMetric.get(metric);
export const diagnosticLabel = code => specialByCode.get(code);

// "Number of pressure iterations" is a count. Only a known quantity
// qualifies for a manual unit assumption, even if the name contains "pressure".
const pressures = new Set([
  "PRESSURE", "BOTTOM_HOLE_PRESSURE", "TUBING_HEAD_PRESSURE",
  "BOTTOM_HOLE_PRESSURE_TARGET_LIMIT", "MAX_CHANGE_PRESSURE",
  "PRESSURE_GAS_DATUM", "PRESSURE_OIL_DATUM", "PRESSURE_WATER_DATUM",
  "PRESSURE_4_POINT", "PRESSURE_5_POINT", "PRESSURE_9_POINT",
  "Pressure", "Bottom hole pressure", "Tubing head pressure", "Well block pressure",
]);
export function oceanQuantity(metric) {
  const key = String(metric).replace(/^(?:HISTORIC_|Historic )/, "");
  if (pressures.has(key) || /^(?:bottom hole |tubing head |well block )?pressure$/i.test(key))
    return "pressure";
  if (/^(?:INJECTION|PRODUCTION)_RATE_(?:GAS|OIL|WATER|WET_GAS)$/.test(key) ||
      /^(?:gas|oil|water|wet gas) (?:production|injection) rate$/i.test(key))
    return "surfaceRate";
  return null;
}
