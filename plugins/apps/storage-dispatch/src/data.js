export const profiles = {
  寒潮保供: [
    225, 246, 268, 310, 360, 415, 448, 420, 392, 362, 339, 312, 279, 241,
  ],
  夏季回注: [
    -220, -225, -235, -245, -258, -270, -275, -288, -292, -280, -260, -230,
    -215, -206,
  ],
  注采转换: [
    -150, -180, -210, -180, -120, -65, 0, 85, 135, 180, 235, 290, 320, 265,
  ],
  应急顶峰: [
    210, 220, 215, 245, 438, 520, 565, 452, 288, 255, 240, 235, 220, 215,
  ],
};
export const policies = {
  balanced: "综合优化",
  economic: "经济优先",
  reserve: "负载均衡",
  pressure: "压力跟踪",
  proportional: "逐日比例",
};
export const methods = {
  field: "单库优化曲线",
  rated: "额定能力",
  nodal: "稳态节点分析",
  simulation: "数模预测曲线",
  learning: "机器学习 · AR(1)",
};
export const colors = [
  "#087f87",
  "#5276cf",
  "#e5a244",
  "#8464bd",
  "#43a779",
  "#d46e66",
];
export const color = (i) =>
  colors[i] || "hsl(" + ((i * 137) % 360) + " 52% 49%)";
export const fmt = (n, p = 1) =>
  n == null
    ? "—"
    : Number(n).toLocaleString("zh-CN", { maximumFractionDigits: p });
export const pct = (n) => fmt(100 * n) + "%";
export function blank(name) {
  return {
    name,
    enabled: true,
    method: "rated",
    wells: [],
    series: [],
    availability: [],
  };
}
export function example() {
  const sites = [
    ["北岭库", 3400, 600, 6500, 182, 162, 0.072, 15.3, 12, 19],
    ["西川库", 3050, 550, 5800, 155, 128, 0.095, 14.2, 11, 18],
    ["东湾库", 1900, 450, 4400, 128, 111, 0.124, 12.9, 10, 17],
  ].map(
    (
      [name, stock, floor, ceiling, out, inj, costOut, pressure, pMin, pMax],
      i,
    ) => ({
      ...blank(name),
      method: "nodal",
      stock,
      floor,
      ceiling,
      out,
      inj,
      pressure,
      pMin,
      pMax,
      slope: 0.001,
      network: out + 5,
      costOut,
      costIn: costOut + 0.03,
      wells: [0.32, 0.27, 0.24, 0.19].map((portion, k) => ({
        name: "NWE"[i] + "-" + (k + 1).toString().padStart(2, "0"),
        out: Math.ceil(out * portion),
        inj: Math.ceil(inj * portion),
        extraOut: k * 0.006,
        extraIn: (3 - k) * 0.004,
        outlet: pMin - 1,
        inlet: pMax + 1,
        reservoirR:
          (0.65 * (pressure ** 2 - (pMin - 1) ** 2)) /
          (1.06 * Math.ceil(out * portion)) ** 2,
        tubingR:
          (0.35 * (pressure ** 2 - (pMin - 1) ** 2)) /
          (1.06 * Math.ceil(out * portion)) ** 2,
        enabled: true,
      })),
    }),
  );
  return {
    name: "寒潮保供 · 合成示例",
    start: "2027-01-01",
    standard: "20 °C · 101.325 kPa",
    demand: profiles.寒潮保供,
    sites,
    trunk: 445,
    margin: 3,
    economy: 60,
    peak: 0,
  };
}
export function download(name, text, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function exportSchedule(plan, result) {
  const rows = [
    [
      "日期",
      "库名",
      "对象",
      "目标(全局)",
      "计划(采正注负)",
      "缺口(全局)",
      "上限",
      "期末库存",
      "期末压力(MPa)",
      "运行费(万元)",
      "触限原因",
      "井附加费(万元，已计入库费)",
    ],
  ];
  for (const day of result.days)
    for (const s of day.sites) {
      rows.push([
        day.date,
        s.name,
        "库合计",
        day.target,
        s.flow,
        day.gap,
        s.capacity,
        s.stock,
        s.pressure,
        s.cost,
        [...s.binding, ...(day.trunkBound ? ["干线"] : [])].join("/"),
      ]);
      for (const w of s.wells)
        rows.push([
          day.date,
          s.name,
          w.name,
          null,
          w.flow,
          null,
          w.limit,
          null,
          null,
          null,
          null,
          w.extra,
        ]);
    }
  const quote = (v) => {
    if (typeof v === "number") return +v.toFixed(7);
    const value = String(v ?? "");
    return (
      '"' +
      (/^[\s]*[=+@-]/.test(value) ? "'" : "") +
      value.replaceAll('"', '""') +
      '"'
    );
  };
  download(
    plan.name + "-" + policies[result.id] + ".csv",
    "\ufeff" + rows.map((r) => r.map(quote).join(",")).join("\r\n"),
    "text/csv;charset=utf-8",
  );
}
export function sequence(text) {
  if (!text.trim()) return [];
  return text
    .trim()
    .split(/[\s,，;；]+/)
    .map((v) => {
      if (!Number.isFinite(Number(v)))
        throw Error("请使用数字，以逗号、空格或换行分隔");
      return Number(v);
    });
}
export function curve(text) {
  if (!text.trim()) return [];
  return text
    .trim()
    .split(/\r?\n/)
    .map((row, i) => {
      const pair = row.split(/[,，\t]/);
      if (pair.length !== 2) throw Error("第 " + (i + 1) + " 行需要采、注两列");
      const [out, inj] = pair.map((v) => (v.trim() ? Number(v) : null));
      if ([out, inj].some((v) => v !== null && (!Number.isFinite(v) || v < 0)))
        throw Error("第 " + (i + 1) + " 行能力须为非负数");
      return { out, inj };
    });
}
