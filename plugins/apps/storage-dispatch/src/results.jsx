import { color, fmt, pct, policies } from "./data.js";
const React = window.QwenPaw.host.React;
const { useState } = React;
function Chart({ days, index, select, testing }) {
  const [metric, set] = useState("flow");
  const flow = metric === "flow";
  const values = flow
    ? days.map((d) => d.target)
    : days.flatMap((d) =>
        d.sites.map((s) => s[metric]).filter((v) => v != null),
      );
  const left = 60,
    right = 956,
    top = 15,
    bottom = 238;
  const low = Math.min(0, ...values),
    high = Math.max(0, ...values);
  const unit = 10 ** Math.floor(Math.log10((high - low || 1) / 4));
  const step = Math.ceil((high - low || 1) / 4 / unit) * unit;
  const min = Math.floor(low / step) * step,
    max = Math.ceil(high / step) * step || step;
  const width = (right - left) / days.length,
    x = (i) => left + (i + 0.5) * width,
    y = (v) => bottom - ((v - min) / (max - min)) * (bottom - top);
  const n = Math.round((max - min) / step);
  const sites = days[0].sites;
  return (
    <section className="sd-panel">
      <div className="sd-line">
        <h3>
          {flow
            ? "供需与分库调度"
            : metric === "stock"
            ? "期末库存"
            : "地层压力"}{" "}
          <small>
            {flow ? "万方/日" : metric === "stock" ? "万方" : "MPa"}
          </small>
        </h3>
        <div className="sd-toggle">
          {Object.entries({
            flow: "注采",
            stock: "库存",
            pressure: "压力",
          }).map(([k, label]) => (
            <button aria-pressed={k === metric} key={k} onClick={() => set(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="sd-legend">
        {flow && (
          <span>
            <i className="sd-target" />
            {testing ? "能力基准" : "净需求"}
          </span>
        )}
        {sites.map((s, i) => (
          <span key={s.name}>
            <i style={{ background: color(i) }} />
            {s.name}
          </span>
        ))}
        {flow && days.some((d) => d.gap > 1e-6) && (
          <span>
            <i style={{ background: "var(--warn)" }} />
            缺口
          </span>
        )}
      </div>
      {!values.length ? (
        <p>缺少对应的期初值或斜率，请补充库参数。</p>
      ) : (
        <svg
          className="sd-chart"
          viewBox="0 0 972 274"
          role="img"
          aria-label="日计划趋势"
        >
          {Array.from({ length: n + 1 }, (_, j) => min + j * step).map((v) => (
            <g key={v}>
              <line
                x1={left}
                x2={right}
                y1={y(v)}
                y2={y(v)}
                stroke={v === 0 ? "var(--muted)" : "var(--edge)"}
                strokeDasharray={v === 0 ? "" : "4 4"}
              />
              <text x={left - 10} y={y(v) + 5} textAnchor="end">
                {fmt(v, 3)}
              </text>
            </g>
          ))}
          <rect
            x={x(index) - width / 2}
            width={width}
            y="5"
            height={bottom}
            fill="var(--accent)"
            opacity=".08"
            rx="4"
          />
          {days.map((d, i) => {
            let base = 0;
            const w = Math.min(52, width * 0.59);
            return (
              <g key={d.date}>
                {flow &&
                  d.sites.map((s, j) => {
                    const start = base;
                    base += s.flow;
                    return (
                      <rect
                        key={j}
                        x={x(i) - w / 2}
                        width={w}
                        y={y(Math.max(start, base))}
                        height={Math.abs(y(start) - y(base))}
                        fill={color(j)}
                      />
                    );
                  })}
                {flow && d.gap > 1e-6 && (
                  <rect
                    x={x(i) - w / 2}
                    width={w}
                    y={y(Math.max(d.target, d.actual))}
                    height={Math.abs(y(d.target) - y(d.actual))}
                    fill="var(--warn)"
                    opacity=".75"
                  />
                )}
                {i % Math.ceil(days.length / 14) === 0 && (
                  <text x={x(i)} y="262" textAnchor="middle">
                    {d.date.slice(5).replace("-", "/")}
                  </text>
                )}
              </g>
            );
          })}
          {(flow ? [-1] : sites.map((_, i) => i)).map((j) => {
            const val = (d) => (flow ? d.target : d.sites[j][metric]);
            const stroke = flow ? "var(--ink)" : color(j);
            return (
              <g key={j}>
                <polyline
                  fill="none"
                  stroke={stroke}
                  strokeWidth="2.3"
                  points={days
                    .map((d, i) =>
                      val(d) == null ? "" : x(i) + "," + y(val(d)),
                    )
                    .join(" ")}
                />
                {days.map(
                  (d, i) =>
                    val(d) != null &&
                    (days.length < 40 || index === i) && (
                      <circle
                        key={i}
                        cx={x(i)}
                        cy={y(val(d))}
                        r={index === i ? 5 : 3.3}
                        fill="var(--panel)"
                        stroke={stroke}
                        strokeWidth="2"
                      />
                    ),
                )}
              </g>
            );
          })}
          {days.map((d, i) => (
            <rect
              key={i}
              x={left + i * width}
              width={width}
              y={0}
              height={bottom + 20}
              className="sd-hit"
              onClick={() => select(i)}
            >
              <title>
                {d.date +
                  " · 目标 " +
                  fmt(d.target) +
                  " · 计划 " +
                  fmt(d.actual) +
                  " · 缺口 " +
                  fmt(d.gap)}
              </title>
            </rect>
          ))}
        </svg>
      )}
    </section>
  );
}
function Replay({ result, editSite }) {
  const [index, select] = useState(0);
  const sites = result.days[0].sites;
  const simulation = result.replay[index];
  return (
    <section className="sd-panel">
      <div className="sd-line">
        <h3>单罐模型与井节点逐时复算</h3>
        <select
          aria-label="复算储气库"
          value={index}
          onChange={(e) => select(+e.target.value)}
        >
          {sites.map((site, i) => (
            <option key={i} value={i}>
              {site.name}
            </option>
          ))}
        </select>
      </div>
      <p>
        按原井量指令逐小时积分，依据库存变化更新压力，再按等效阻力校核井能力。各井受限后的减量保留到次日，不自动转派其他井。采用单一平均地层压力，未考虑井间干扰、水侵和瞬态管流。
      </p>
      {simulation.reason ? (
        <div className="sd-actions">
          {simulation.reason}
          <button onClick={() => editSite(sites[index].name)}>
            编辑库参数
          </button>
        </div>
      ) : (
        <>
          <div className="sd-line">
            <strong className={simulation.loss > 1e-6 ? "sd-danger" : ""}>
              周期累计减量　{fmt(simulation.loss, 2)} 万方
            </strong>
            <button onClick={() => editSite(sites[index].name)}>
              编辑库参数
            </button>
          </div>
          <div className="sd-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "日期",
                    "计划量",
                    "复算量",
                    "减量 / 万方",
                    "期末库存",
                    "期末压力 MPa",
                  ].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {simulation.days.map((row, t) => (
                  <tr key={t}>
                    <td>{result.days[t].date}</td>
                    <td>{fmt(result.days[t].sites[index].flow, 2)}</td>
                    <td>{fmt(row.flow, 2)}</td>
                    <td className={row.loss > 1e-6 ? "sd-danger" : ""}>
                      {fmt(row.loss, 2)}
                    </td>
                    <td>{fmt(row.stock, 2)}</td>
                    <td>{fmt(row.pressure, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
function Kpi({ label, value, unit, detail, warn }) {
  return (
    <div>
      <span>{label}</span>
      <strong className={warn ? "sd-danger" : ""}>
        {value} <small>{unit}</small>
      </strong>
      <small>{detail}</small>
    </div>
  );
}
export function Results({
  report,
  policy,
  choose,
  index,
  select,
  compare,
  editSite,
  outage,
  open,
}) {
  const selected = report.results.find((r) => r.id === policy);
  const testing = report.mode && report.mode !== "target";
  const [wells, toggle] = useState(false);
  const day = selected.days[index];
  const volume = selected.inj + selected.out;
  const target = volume + selected.gap;
  const comparable = report.results.every((r) => r.cost != null);
  const baseline = report.results.at(-1);
  const loss =
    selected.replay?.reduce((sum, site) => sum + (site.loss || 0), 0) || 0;
  return (
    <>
      {testing && (
        <div className="sd-message">
          {report.mode === "withdrawal" ? "采气" : "注气"}能力测试 ·
          按各库降额后能力之和设定每日基准，缺口表示库存、压力或干线约束造成的能力折减。
        </div>
      )}
      <div className="sd-kpis">
        <Kpi
          label="周期调度量"
          value={fmt(volume)}
          unit="万方"
          detail={"采 " + fmt(selected.out) + "　注 " + fmt(selected.inj)}
        />
        <Kpi
          label={testing ? "能力兑现率" : "需求满足率"}
          value={target ? pct(volume / target) : "—"}
          detail={(testing ? "能力基准 " : "总需求 ") + fmt(target) + " 万方"}
        />
        <Kpi
          label="累计缺口"
          value={fmt(selected.gap)}
          unit="万方"
          warn={selected.gap > 1e-6}
          detail={
            selected.days.filter((d) => d.gap > 1e-6).length + " 天未满足"
          }
        />
        <Kpi
          label="运行费用"
          value={fmt(selected.cost, 2)}
          unit="万元"
          detail={selected.cost == null ? "单价待补齐" : "仅含注采变动费"}
        />
        <Kpi
          label="最高库负载率"
          value={pct(selected.peakLoad)}
          detail="相对当日降额后能力"
        />
      </div>
      {loss > 1e-6 && compare !== "replay" && (
        <div className="sd-line sd-message">
          <span className="sd-danger">
            已复算库的预计减量为 {fmt(loss, 2)}{" "}
            万方。上方指标为原计划值，请查看动态复算。
          </span>
        </div>
      )}
      {compare === "replay" ? (
        <Replay result={selected} editSite={editSite} />
      ) : compare === "outage" ? (
        <section className="sd-panel">
          <h3>最大可用库退出 · 单日压力测试</h3>
          <p>
            逐日按原计划期初状态，移除当日可用能力最大的库，核算其余各库在干线限额内的保障能力。各日独立，缺口按绝对量排序。生成停库方案会把当天可用率设为零，再对全周期重新求解。
          </p>
          <div className="sd-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "日期",
                    "净需求",
                    "退出库",
                    "剩余能力",
                    "缺口 / 万方",
                    "",
                  ].map((v) => (
                    <th key={v}>{v}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {selected.days
                  .map((d, t) => ({ ...d, t }))
                  .filter((d) => d.target)
                  .sort((a, b) => b.outage.gap - a.outage.gap)
                  .map((d) => (
                    <tr key={d.date}>
                      <td>{d.date}</td>
                      <td>{fmt(d.target)}</td>
                      <td>{d.outage.site}</td>
                      <td>{fmt(d.outage.remaining)}</td>
                      <td className={d.outage.gap > 1e-6 ? "sd-danger" : ""}>
                        {fmt(d.outage.gap)}
                      </td>
                      <td>
                        <button onClick={() => outage(d.outage.site, d.t)}>
                          生成停库方案
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {!target && <p>当前各日需求为零。</p>}
        </section>
      ) : compare ? (
        <section className="sd-panel">
          <h3>同一输入下的策略对照</h3>
          <p>
            前三项先最大化加权供需匹配量，再分别优化组合目标、运行费或每日最高库负载率。比例法作为独立的逐日基准。
            各库节点资料齐全时，压力跟踪策略逐日用二分法求日末仍可维持的井组上限，再按可用能力调度。仅在全库完成复算时显示复算缺口。
          </p>
          <div className="sd-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "策略",
                    "采气 / 万方",
                    "注气 / 万方",
                    "计划缺口",
                    "复算缺口",
                    "计划费 / 万元",
                    "最高负载",
                    "",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.results.map((r) => (
                  <tr key={r.id} className={r === selected ? "sd-active" : ""}>
                    <td>{policies[r.id]}</td>
                    <td>{fmt(r.out)}</td>
                    <td>{fmt(r.inj)}</td>
                    <td>{fmt(r.gap)}</td>
                    <td>{fmt(r.replayGap, 2)}</td>
                    <td>{fmt(r.cost, 2)}</td>
                    <td>{pct(r.peakLoad)}</td>
                    <td>
                      <button onClick={() => choose(r.id)}>查看计划</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            当前策略较逐日基准的缺口变化为 {fmt(selected.gap - baseline.gap)}{" "}
            万方
            {comparable
              ? "，费用变化为 " +
                fmt(selected.cost - baseline.cost, 2) +
                " 万元"
              : "，存在单价缺失"}
            。缺口不同时应先核对供气保障水平。
          </p>
        </section>
      ) : (
        <>
          <Chart
            days={selected.days}
            index={index}
            select={select}
            testing={testing}
          />
          <section className="sd-panel">
            <div className="sd-line">
              <div className="sd-actions">
                <button
                  aria-label="上一日"
                  disabled={!index}
                  onClick={() => select(index - 1)}
                >
                  ‹
                </button>
                <select
                  aria-label="调度日期"
                  value={index}
                  onChange={(e) => select(+e.target.value)}
                >
                  {selected.days.map((d, i) => (
                    <option key={i} value={i}>
                      {d.date}
                    </option>
                  ))}
                </select>
                <button
                  aria-label="下一日"
                  disabled={index === selected.days.length - 1}
                  onClick={() => select(index + 1)}
                >
                  ›
                </button>
                <strong>
                  {day.target > 0 ? "采气" : day.target < 0 ? "注气" : "停运"}　
                  {fmt(Math.abs(day.actual))} / {fmt(Math.abs(day.target))} 万方
                </strong>
                {day.gap > 1e-6 && (
                  <span className="sd-danger">
                    缺口 {fmt(day.gap)} {day.trunkBound ? " · 干线触限" : ""}
                  </span>
                )}
              </div>
              <div className="sd-toggle">
                <button aria-pressed={!wells} onClick={() => toggle(false)}>
                  分库
                </button>
                <button aria-pressed={wells} onClick={() => toggle(true)}>
                  分井
                </button>
              </div>
            </div>
            <div className="sd-scroll">
              <table>
                <thead>
                  <tr>
                    {(wells
                      ? [
                          "储气库",
                          "井号",
                          "计划量",
                          "降额井限",
                          "利用率",
                          "附加费 万元",
                        ]
                      : [
                          "储气库",
                          "计划量",
                          "可用上限",
                          "负载率",
                          "期末库存",
                          "压力 MPa",
                          "费用 万元",
                          "触限项",
                        ]
                    ).map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {day.sites.map((s, i) =>
                    wells ? (
                      s.wells.length ? (
                        s.wells.map((w) => (
                          <tr key={JSON.stringify([s.name, w.name])}>
                            <td>{s.name}</td>
                            <td>{w.name}</td>
                            <td>{fmt(w.flow, 3)}</td>
                            <td>{fmt(w.limit)}</td>
                            <td>
                              {w.limit ? pct(Math.abs(w.flow) / w.limit) : "—"}
                            </td>
                            <td>{fmt(w.extra, 3)}</td>
                          </tr>
                        ))
                      ) : (
                        <tr key={i}>
                          <td>{s.name}</td>
                          <td colSpan="5">按整库调度，未提供井组</td>
                        </tr>
                      )
                    ) : (
                      <tr key={s.name}>
                        <td>
                          <i style={{ background: color(i) }} />
                          {s.name}
                        </td>
                        <td>
                          <b>{fmt(s.flow, 2)}</b>
                        </td>
                        <td title={"预测上限 " + fmt(s.predicted)}>
                          {fmt(s.capacity, 2)}
                        </td>
                        <td>
                          <span className="sd-meter">
                            <span
                              style={{
                                width: pct(s.load),
                                background: color(i),
                              }}
                            />
                          </span>
                          {pct(s.load)}
                        </td>
                        <td>
                          {s.stock == null ? "Δ " + fmt(s.delta) : fmt(s.stock)}
                        </td>
                        <td>{fmt(s.pressure, 3)}</td>
                        <td>{fmt(s.cost, 2)}</td>
                        <td>{s.binding.join(" / ") || "—"}</td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
            <small>
              采正注负 · 量为万方 · Δ 为相对期初变化量 ·
              可用上限已考虑当日库存及压力余量
            </small>
          </section>
        </>
      )}
      {report.notes.length > 0 && (
        <button className="sd-notes" onClick={open}>
          待核验 ·{" "}
          {report.notes.map((n) => n.site + "：" + n.items[0]).join("　/　")}　›
        </button>
      )}
    </>
  );
}
