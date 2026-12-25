import { fmt, pct, download } from "./data.js";
const React = window.QwenPaw.host.React;
const { useState, useEffect } = React;
export const strategy = {
  balance: "均衡负载",
  smooth: "最小调量",
  cost: "费用优先",
  proportional: "逐日比例",
  firm: "持续日平台最大",
  volume: "窗口累计量最大",
  resource: "资源消耗最小",
};
export const direction = { out: "采气", inj: "注气" };
export const pending = "待核对";
const shade = ["#20c4b4", "#73a3ff", "#f5b754", "#d083fc", "#b9cbdc"];
const ink = (site, groups) =>
  site === pending
    ? "#c08afb"
    : shade[groups.findIndex((g) => g.name === site) % shade.length];
export const order = (a, b) =>
  a.name.localeCompare(b.name, "zh-CN", { numeric: true });
export function schedule(project, plan, r, solution) {
  const header = [
    "储气库",
    "工况",
    "策略",
    "日期",
    "气量目标(万方)",
    "全库分配(万方)",
    "缺口(万方)",
    "集配站",
    "归属来源",
    "井号",
    "井日配量(万方)",
    "上限(万方/日)",
    "基准油压(MPa)",
    "基准套压(MPa)",
    "基准行号",
    "观测量(万方)",
    "状态",
    "基准日",
    "源文件SHA256",
    "目标场景",
    "水气比(吨/万方)",
    "预计井日产水(吨)",
    "单位电耗(kWh/万方)",
    "预计井日耗电(kWh)",
    "能耗来源",
    "节点",
    "触限项",
  ];
  const rows = solution.days.flatMap((d, t) =>
    r.wells.map((w, i) => [
      project.name,
      direction[plan.mode],
      strategy[solution.id],
      d.date,
      plan.scenario === "peak" ? null : d.target,
      d.flow,
      d.gap,
      w.station,
      w.reassigned ? "人工" : w.station === pending ? "未核" : "管网",
      w.name,
      d.rates[i],
      w.limits[t],
      w.oil,
      w.casing,
      w.row,
      d.observed[i],
      w.reason || "参与",
      r.cut,
      project.modes[plan.mode].digest,
      plan.scenario === "peak"
        ? "冲峰能力最大"
        : plan.scenario === "economic"
        ? "经济最优"
        : "正常调峰",
      w.water,
      w.water == null ? null : w.water * d.rates[i],
      w.energy,
      w.energy == null ? null : w.energy * d.rates[i],
      w.energy == null
        ? ""
        : w.energySource === "nameplate"
        ? "铭牌参考"
        : plan.controls[w.name]?.energy != null
        ? "单井参数"
        : "节点参数",
      (r.nodes || [])
        .filter((n) => n.wells.includes(w.name))
        .map((n) => n.name)
        .join("、"),
      d.binding?.join("、"),
    ]),
  );
  const quote = (v) =>
    typeof v === "number"
      ? +v.toFixed(6)
      : '"' +
        (/^[\s]*[=+@-]/.test(String(v)) ? "'" : "") +
        String(v ?? "").replaceAll('"', '""') +
        '"';
  download(
    project.name +
      "-" +
      direction[plan.mode] +
      "-" +
      strategy[solution.id] +
      "-" +
      plan.start +
      ".csv",
    "\ufeff" +
      [header, ...rows].map((row) => row.map(quote).join(",")).join("\r\n"),
    "text/csv;charset=utf-8",
  );
}
export function FieldMap({
  map,
  wells,
  day,
  chosen,
  select,
  filter,
  stations,
  editNode,
}) {
  const [zoom, setZoom] = useState(1),
    [route, toggle] = useState(true);
  if (!map || !wells.some((w) => map.points[w.name]?.xy))
    return (
      <div className="sd-empty">
        未提供场景坐标，可在分井配量中查看和编辑各井。
      </div>
    );
  const points = [
    ...Object.values(map.points)
      .map((p) => p.xy)
      .filter(Boolean),
    ...Object.values(map.stations),
  ];
  const X = points.map((p) => p[0]),
    Y = points.map((p) => p[1]);
  const minX = Math.min(...X),
    maxX = Math.max(...X),
    minY = Math.min(...Y),
    maxY = Math.max(...Y);
  const ratio = Math.min(
    910 / Math.max(1, maxX - minX),
    320 / Math.max(1, maxY - minY),
  );
  const project = ([x, y]) => [
    500 + ratio * (x - (minX + maxX) / 2),
    217 - ratio * (y - (minY + maxY) / 2),
  ];
  const where = map.points[chosen.name]?.xy;
  const center = where ? project(where) : [500, 217];
  const path = map.segments
    .map(
      ([a, b, c, d]) =>
        "M" + project([a, b]).join(" ") + "L" + project([c, d]).join(" "),
    )
    .join(" ");
  const marks = wells
    .map((w, i) => ({ ...w, i }))
    .filter((w) => map.points[w.name]?.xy)
    .sort(
      (a, b) => Number(a.name === chosen.name) - Number(b.name === chosen.name),
    );
  const at = marks.find((w) => w.name === chosen.name);
  const lines = route
    ? marks.filter(
        (w) => map.stations[w.station] && (!filter || w.station === filter),
      )
    : [];
  return (
    <div className="sf-map">
      <svg
        role="group"
        aria-label="工区井站分布"
        viewBox={[
          (zoom === 1 ? 500 : center[0]) - 500 / zoom,
          (zoom === 1 ? 217 : center[1]) - 217 / zoom,
          1000 / zoom,
          434 / zoom,
        ].join(" ")}
      >
        <path
          d={path}
          stroke="#7299a9"
          strokeOpacity=".55"
          strokeWidth={1.35 / zoom}
          fill="none"
        />
        {lines.map((w) => (
          <line
            key={w.name}
            x1={project(map.points[w.name].xy)[0]}
            y1={project(map.points[w.name].xy)[1]}
            x2={project(map.stations[w.station])[0]}
            y2={project(map.stations[w.station])[1]}
            stroke={ink(w.station, stations)}
            opacity={
              chosen.name === w.name ? 1 : day.rates[w.i] > 0.001 ? 0.48 : 0.18
            }
            strokeWidth={(chosen.name === w.name ? 3 : 1.7) / zoom}
            strokeDasharray={
              chosen.name === w.name ? undefined : 6 / zoom + " " + 4 / zoom
            }
          />
        ))}
        {Object.entries(map.stations).map(([s, p]) => (
          <g
            key={s}
            role="button"
            className="sf-pin"
            aria-label={"设置" + s + "节点边界"}
            tabIndex={0}
            onClick={() => editNode(s, s)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") editNode(s, s);
            }}
            transform={"translate(" + project(p) + ") scale(" + 1 / zoom + ")"}
          >
            <title>设置{s}节点边界</title>
            <rect
              x="-10"
              y="-10"
              width="20"
              height="20"
              rx="3"
              fill={ink(s, stations)}
              stroke="#f9fafc"
              strokeWidth="2"
            />
            <text
              x="14"
              y="5"
              fill="white"
              fontWeight="600"
              fontSize="15"
              stroke="#102c3e"
              paintOrder="stroke"
              strokeWidth="4"
            >
              {s}
            </text>
          </g>
        ))}
        {marks.map((w) => {
          const xy = project(map.points[w.name].xy);
          const focused = w.name === chosen.name;
          const paint = ink(w.station, stations),
            online = day.rates[w.i] > 0.00001;
          const opposite = xy[0] > 800,
            top = xy[1] < 70;
          return (
            <g
              role="button"
              aria-label={"定位" + w.name}
              tabIndex="0"
              key={w.name}
              className="sf-pin"
              opacity={filter && filter !== w.station && !focused ? 0.17 : 1}
              transform={"translate(" + xy + ") scale(" + 1 / zoom + ")"}
              onClick={() => select(w.name)}
              onKeyDown={(e) => {
                if (["Enter", " "].includes(e.key)) select(w.name);
              }}
            >
              <title>
                {w.name +
                  " · " +
                  w.station +
                  " · " +
                  fmt(day.rates[w.i], 2) +
                  " 万方/日"}
              </title>
              {focused && (
                <circle r="14" fill="none" stroke="white" strokeWidth="2" />
              )}
              <circle
                r={online ? 7 : 5}
                fill={online ? paint : "#102c3e"}
                stroke={online ? "#eef9ff" : "#89a6b8"}
                strokeWidth="1.7"
              />
              <g
                className={focused ? "sf-focus" : "sf-tip"}
                transform={
                  "translate(" +
                  (opposite ? -171 : 14) +
                  " " +
                  (top ? 9 : -42) +
                  ")"
                }
              >
                <rect width="155" height="32" rx="6" fill="#f7fcff" />
                <text
                  x="9"
                  y="21"
                  fontSize="15"
                  fontWeight="600"
                  fill="#122c41"
                >
                  {w.name}　{fmt(day.rates[w.i])}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
      <div className="sf-overlay">
        <span>工区平面　/　模型局部坐标</span>
        <div>
          <button onClick={() => toggle(!route)} aria-pressed={route}>
            {route ? "隐藏" : "显示"}归属线
          </button>
          <button disabled={!at} onClick={() => setZoom(zoom === 1 ? 2.5 : 1)}>
            {zoom === 1 ? "放大选井" : "全图"}
          </button>
        </div>
      </div>
      <div className="sf-mapnote">
        灰线为场景长构件　·　彩线表示接站关系　·　空心为当日未配量
      </div>
    </div>
  );
}
export function StationStrip({ day, stations, filter, setFilter }) {
  return (
    <div className="sf-stations">
      {day.stations.map((g, i) => (
        <button
          key={g.name}
          aria-pressed={filter === g.name}
          onClick={() => setFilter(filter === g.name ? "" : g.name)}
        >
          <div className="sd-line">
            <b>
              <i style={{ background: ink(g.name, stations) }} />
              {g.name}
            </b>
            <small>{g.count} 井</small>
          </div>
          <strong>{fmt(g.flow)}</strong>{" "}
          <small>/ {fmt(stations[i].limit)}</small>
          <div className="sf-progress">
            <div
              style={{
                width:
                  Math.min(1, g.flow / (stations[i].limit || g.capacity || 1)) *
                    100 +
                  "%",
                background: ink(g.name, stations),
              }}
            />
          </div>
          <small>
            {stations[i].manual
              ? "指定站限"
              : stations[i].limit != null
              ? "历史峰值约束"
              : "未设站限"}
          </small>
        </button>
      ))}
    </div>
  );
}
export function WellDetail({
  map,
  w,
  day,
  i,
  t,
  edit,
  history,
  choose,
  wells,
  mode,
}) {
  const pt = map?.points[w.name];
  return (
    <section className="sd-panel sf-inspect">
      <div className="sd-line">
        <select
          aria-label="定位单井"
          value={w.name}
          onChange={(e) => choose(e.target.value)}
        >
          {[...wells].sort(order).map((x) => (
            <option key={x.name}>{x.name}</option>
          ))}
        </select>
        <button className="sd-link" onClick={() => history(w.name)}>
          历史日报
        </button>
      </div>
      <p>
        {w.station} ·{" "}
        {w.reassigned ? "人工指定" : pt?.station ? "管网匹配" : "归属待核"}　
        {w.reason || "参与分配"}
      </p>
      <div className="sf-amount">
        {fmt(day.rates[i], 2)} <small>万方/日</small>
      </div>
      <div className="sf-progress">
        <div
          style={{
            width: pct(day.rates[i] / (w.limits[t] || 1)),
            background: "var(--accent)",
          }}
        />
      </div>
      <dl>
        {[
          ["可配上限", fmt(w.limits[t], 2)],
          ["基准日上报量", fmt(w.last, 2)],
          ["历史估计 / 样本", fmt(w.estimate, 2) + " / " + w.samples],
          ["油压 / 套压 · MPa", fmt(w.oil, 2) + " / " + fmt(w.casing, 2)],
          ...(mode === "out"
            ? [
                ["水气比 · 吨/万方", fmt(w.water, 5)],
                [
                  "预计产水 · 吨",
                  fmt(w.water == null ? null : w.water * day.rates[i], 3),
                ],
              ]
            : [
                ["电耗 · kWh/万方", fmt(w.energy, 2)],
                [
                  "预计用电 · kWh",
                  fmt(w.energy == null ? null : w.energy * day.rates[i], 2),
                ],
              ]),
          ["上报日期", w.latest || "—"],
          ["来源行号", w.row || "—"],
          ...(day.observed[i] != null
            ? [["回放实测", fmt(day.observed[i], 3)]]
            : []),
        ].map(([key, v]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="sf-evidence">
        {pt?.tags?.join("　") || "暂无明确的注采管线归属"}
        {pt?.hints.map((h, n) => (
          <div key={n}>{h}</div>
        ))}
      </div>
      <button className="sd-primary" onClick={() => edit(w.name)}>
        调整本井约束
      </button>
    </section>
  );
}
export function WellTable({
  r,
  day,
  t,
  filter,
  setFilter,
  edit,
  history,
  choose,
  chosen,
  mode,
}) {
  const [query, search] = useState(""),
    [state, subset] = useState("");
  const rows = r.wells
    .map((w, i) => ({ ...w, i }))
    .filter(
      (w) =>
        (!filter || filter === w.station) &&
        w.name.includes(query.trim().toUpperCase()) &&
        (!state ||
          (state === "open" ? day.rates[w.i] > 1e-6 : day.rates[w.i] <= 1e-6)),
    )
    .sort(order);
  return (
    <section className="sd-panel">
      <div className="sd-line">
        <h3>
          分井清单　<small>{rows.length} 井 · 万方/日</small>
        </h3>
        <div className="sd-actions">
          <input
            aria-label="查找井号"
            placeholder="搜索井号"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="集配站筛选"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">全部站点</option>
            {r.stations.map((s) => (
              <option key={s.name}>{s.name}</option>
            ))}
          </select>
          <select
            aria-label="井状态"
            value={state}
            onChange={(e) => subset(e.target.value)}
          >
            <option value="">全部井</option>
            <option value="open">已配量</option>
            <option value="closed">未配量</option>
          </select>
        </div>
      </div>
      <div className="sd-scroll sf-rows">
        <table>
          <thead>
            <tr>
              {[
                "井号",
                "集配站",
                "当日配量",
                "可配上限",
                "利用率",
                "基准日量",
                "回放实测",
                "油压 MPa",
                mode === "out" ? "水气比 · 吨/万方" : "电耗 · kWh/万方",
                mode === "out" ? "预计水量 · 吨" : "预计用电 · kWh",
                "样本",
                "状态 / 来源",
                "操作",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((w) => (
              <tr key={w.name} className={w.name === chosen ? "sd-active" : ""}>
                <td>
                  <button className="sd-link" onClick={() => choose(w.name)}>
                    {w.name}
                  </button>
                </td>
                <td>{w.station}</td>
                <td>
                  <b>{fmt(day.rates[w.i], 2)}</b>
                </td>
                <td>{fmt(w.limits[t], 2)}</td>
                <td>{w.limits[t] ? pct(day.rates[w.i] / w.limits[t]) : "—"}</td>
                <td>{fmt(w.last, 2)}</td>
                <td>{fmt(day.observed[w.i], 2)}</td>
                <td>{fmt(w.oil, 2)}</td>
                <td>{fmt(mode === "out" ? w.water : w.energy, 5)}</td>
                <td>
                  {fmt(
                    (mode === "out" ? w.water : w.energy) == null
                      ? null
                      : (mode === "out" ? w.water : w.energy) * day.rates[w.i],
                    3,
                  )}
                </td>
                <td>{w.samples}</td>
                <td>{w.reason || (w.external ? "外部曲线" : "参与")}</td>
                <td>
                  <button onClick={() => edit(w.name)}>约束</button>{" "}
                  <button onClick={() => history(w.name)}>日报</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p>当前筛选没有匹配的井。</p>}
      </div>
    </section>
  );
}
export function History({ project, mode, name, request }) {
  const [rows, set] = useState(null),
    [error, fail] = useState(""),
    [n, retry] = useState(0);
  useEffect(() => {
    let live = true;
    fail("");
    request(
      "/fields/" +
        project.id +
        "/history?mode=" +
        mode +
        "&well=" +
        encodeURIComponent(name),
    )
      .then((rr) => {
        if (live) set(rr);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [name, n]);
  if (error)
    return (
      <div role="alert">
        {error} <button onClick={() => retry(n + 1)}>重读本井</button>
      </div>
    );
  if (!rows) return <p>正在读取本井日报…</p>;
  const info = project.modes[mode],
    pt = project.network?.points[name];
  return (
    <>
      <p>
        {info.file} · {info.sheet}　{rows.length} 条记录　
        {pt?.survey && "原始大地坐标 X / Y　" + pt.survey.join(" / ")}
      </p>
      <Series
        items={rows.filter((r) => r[0] !== info.tail).map((r) => [r[0], r[1]])}
      />
      <div className="sd-scroll">
        <table>
          <thead>
            <tr>
              {[
                "日期",
                "气量 · 万方",
                "工时",
                "油压 MPa",
                "套压 MPa",
                ...(mode === "out" ? ["产水 · 吨"] : []),
                "源行",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows
              .slice()
              .reverse()
              .map(([d, v, h, p, c, row, water]) => (
                <tr key={d}>
                  <td>
                    {d} {d === info.tail ? "截断 · 剔除" : ""}
                  </td>
                  <td>{fmt(v, 4)}</td>
                  <td>{fmt(h, 2)}</td>
                  <td>{fmt(p, 2)}</td>
                  <td>{fmt(c, 2)}</td>
                  {mode === "out" && <td>{fmt(water, 4)}</td>}
                  <td>{row}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
export function Series({ items }) {
  if (!items.length) return <p>缺少可用气量。</p>;
  const base = Date.parse(items[0][0]),
    diff = Math.max(86400000, Date.parse(items[items.length - 1][0]) - base),
    peak = Math.max(1, ...items.map((x) => x[1] || 0));
  const path = items
    .filter((x) => x[1] != null && x[1] >= 0)
    .map(
      ([d, q]) =>
        "M" +
        (1 + (998 * (Date.parse(d) - base)) / diff).toFixed(1) +
        " 119v-" +
        ((114 * q) / peak).toFixed(1),
    )
    .join("");
  return (
    <div className="sf-series">
      <div className="sd-line">
        <small>{items[0][0]}</small>
        <small>日气量 · 万方　{items.length} 个上报日</small>
        <small>{items[items.length - 1][0]}</small>
      </div>
      <svg
        role="img"
        aria-label="历史日气量"
        viewBox="0 0 1000 120"
        preserveAspectRatio="none"
      >
        <path
          d={path}
          stroke="var(--accent)"
          strokeOpacity=".73"
          strokeWidth={Math.max(0.8, Math.min(7, 700 / items.length))}
        />
      </svg>
    </div>
  );
}
