import { fmt, sequence, pct } from "./data.js";
import { direction, order, pending, Series, strategy } from "./fieldViews.jsx";
import { horizon, ResourceName } from "./boundaries.jsx";
const React = window.QwenPaw.host.React;
const { useState } = React;
export function init(project, mode, replay = false) {
  const m = project.modes[mode];
  return {
    mode,
    replay,
    scenario: "normal",
    peakDays: 7,
    nodes: {},
    start: replay ? m.replay : m.next,
    targets: Array(replay ? m.days : 7).fill(Math.round(m.rate || 0)),
    percentile: 90,
    window: 730,
    activeOnly: !replay,
    strict: false,
    margin: 5,
    stations: {},
    controls: {},
    empirical: true,
  };
}
function Numeric({ text, value, set, hint = "未设", max = 1e9, min = 0 }) {
  return (
    <label>
      {text}
      <input
        type="number"
        min={min}
        max={max}
        step="any"
        placeholder={hint}
        value={value ?? ""}
        onChange={(e) =>
          set(e.target.value === "" ? null : Number(e.target.value))
        }
      />
    </label>
  );
}
function Check({ text, value, set }) {
  return (
    <label className="sd-check">
      <input
        type="checkbox"
        checked={!!value}
        onChange={(e) => set(e.target.checked)}
      />
      {text}
    </label>
  );
}
export function ImportForm({ submit, busy }) {
  const [files, pick] = useState([]),
    [link, associate] = useState(false);
  return (
    <div className="sf-import">
      <h3>建立单库工程</h3>
      <p>
        选择一份或两份 Excel 97–2003 注采日报，或打开已导出的单库工程
        JSON。工程仅保存在当前工作区，每次导入建立独立版本。
      </p>
      <input
        aria-label="导入日报或单库工程"
        type="file"
        multiple
        accept=".xls,.json"
        onChange={(e) => pick(Array.from(e.target.files))}
      />
      <Check
        text="读取同工作区的地面管网和同库站外管道台账"
        value={link}
        set={associate}
      />
      <p>
        日报需有储气库、井号、日期、日采气量(万方)或日注气量(万方)。无管网时可独立配量。导入工程
        JSON 默认沿用其管网快照，勾选后将重新匹配。
      </p>
      <button
        className="sd-primary"
        disabled={busy || !files.length}
        onClick={() => {
          const form = new FormData();
          files.forEach((f) => form.append("files", f));
          form.append("network", String(link));
          submit(form);
        }}
      >
        {busy ? "校验井日与管网中…" : "导入并计算"}
      </button>
    </div>
  );
}
export function Settings({ plan, project, r, run, busy }) {
  const [s, draft] = useState(plan),
    [values, write] = useState(plan.targets.join(", ")),
    [err, fail] = useState("");
  const set = (k, v) => draft((p) => ({ ...p, [k]: v }));
  const groupNames = [
    ...new Set([
      ...(r?.stations || []).map((x) => x.name),
      ...Object.keys(s.stations),
    ]),
  ];
  const field = (text, key, hint, max, min) => (
    <Numeric
      text={text}
      value={s[key]}
      set={(v) => set(key, v)}
      hint={hint}
      max={max}
      min={min}
    />
  );
  const info = project.modes[s.mode];
  function submit(e) {
    e.preventDefault();
    try {
      const targets =
        s.replay || s.scenario === "peak" ? s.targets : sequence(values);
      if (!targets.length || targets.length > 31 || targets.some((v) => v < 0))
        throw Error("请填写 1 至 31 个非负日目标");
      fail("");
      run({ ...s, targets });
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <form onSubmit={submit}>
      <div className="sd-line">
        <h3>
          {direction[s.mode]}方向　·　{info.start} 至 {info.end}
        </h3>
        {s.scenario !== "peak" && (
          <div className="sd-toggle">
            {["日计划", "历史回放"].map((label, j) => (
              <button
                type="button"
                key={label}
                aria-pressed={s.replay === !!j}
                onClick={() => {
                  const v = init(project, s.mode, !!j);
                  draft({
                    ...s,
                    replay: v.replay,
                    targets: v.targets,
                    start: v.start,
                    activeOnly: v.activeOnly,
                  });
                  write(v.targets.join(", "));
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="sd-fields">
        <label>
          起算日期
          <input
            type="date"
            required
            value={s.start}
            onChange={(e) => set("start", e.target.value)}
          />
        </label>
        {field("取样窗口 · 天", "window", "7 – 3650", 3650, 7)}
        <label>
          满时正量分位数
          <select
            value={s.percentile}
            onChange={(e) => set("percentile", +e.target.value)}
          >
            {[50, 75, 90, 95].map((v) => (
              <option value={v} key={v}>
                P{v}
              </option>
            ))}
          </select>
        </label>
      </div>
      {s.scenario === "peak" ? (
        <p>
          连续 {horizon(s)}{" "}
          天独立求解最大恒定平台和最大累计量，忽略原逐日任务。可在下方给定可采工作气量或可注空间限制。
        </p>
      ) : s.replay ? (
        <>
          <Numeric
            text="回放天数"
            min={1}
            max={31}
            value={s.targets.length}
            set={(v) =>
              set(
                "targets",
                Array(Math.max(1, Math.min(31, Math.floor(v || 1)))).fill(0),
              )
            }
          />
          <p>
            取实报全库合计作为已知任务，逐井观测只作对照。默认允许历史井参与以覆盖跨季启停。外部曲线和人工设限应仅使用起算前已知信息。
          </p>
        </>
      ) : (
        <>
          <label>
            逐日{direction[s.mode]}目标 · 万方/日（1 至 31 天）
            <textarea
              rows={2}
              value={values}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <div className="sd-actions sf-presets">
            {[
              ["平稳 7 天", [1, 1, 1, 1, 1, 1, 1]],
              ["阶梯增量", [0.8, 0.9, 1, 1.05, 1.1, 1.15, 1.2]],
              ["短时高峰", [0.9, 1, 1.15, 1.25, 1.15, 1, 0.9]],
            ].map(([l, f]) => (
              <button
                key={l}
                type="button"
                onClick={() =>
                  write(
                    f.map((v) => Math.round((info.rate || 0) * v)).join(", "),
                  )
                }
              >
                {l}
              </button>
            ))}
            <small>按最近正量日生成</small>
          </div>
        </>
      )}
      <h3>井库边界</h3>
      <div className="sd-fields">
        {field("井能力预留 · %", "margin", "0 – 100", 100)}
        {field("干线限量 · 万方/日", "trunk")}
        {field("周期可用气量 / 空间 · 万方", "budget")}
        {field("单井日增量上限 · 万方/日", "ramp")}
        {field("基准油压下限 · MPa", "pMin")}
        {field("基准油压上限 · MPa", "pMax")}
        {s.mode === "out"
          ? field("日处理水量上限 · 吨/日", "waterLimit")
          : field("日用电上限 · kWh/日", "energyLimit")}
      </div>
      <div className="sf-checks">
        <Check
          text="仅沿用基准日正量井（人工启用除外）"
          value={s.activeOnly}
          set={(v) => set("activeOnly", v)}
        />
        <Check
          text="仅允许已确定接站的井"
          value={s.strict}
          set={(v) => set("strict", v)}
        />
        <Check
          text="按窗口内各站历史日峰值限量"
          value={s.empirical}
          set={(v) => set("empirical", v)}
        />
      </div>
      <p>
        未填压力时不筛选。填写后基准油压缺失或超界的井均退出。可用气量由使用者核定，留空不校验库存；日增量约束允许立即减产和停井。
      </p>
      <h3>站限覆盖 · 万方/日</h3>
      <div className="sd-fields">
        {groupNames.map((g) => (
          <Numeric
            key={g}
            text={g}
            value={s.stations[g]}
            hint={
              s.empirical
                ? "默认 " + fmt(r?.stations.find((v) => v.name === g)?.observed)
                : "不设限"
            }
            set={(v) => {
              const st = { ...s.stations };
              if (v == null) delete st[g];
              else st[g] = v;
              set("stations", st);
            }}
          />
        ))}
      </div>
      <p>
        填 0
        模拟整站停运，留空使用上方口径。历史峰值由本次分组重新汇总，不能代替核定站限。
      </p>
      {err && <div role="alert">{err}</div>}
      <footer>
        <button
          type="button"
          onClick={() => {
            const v = init(project, s.mode);
            draft(v);
            write(v.targets.join(", "));
          }}
        >
          恢复默认参数
        </button>
        <button className="sd-primary" disabled={busy}>
          应用并重算
        </button>
      </footer>
    </form>
  );
}
export function WellForm({ name, plan, r, project, run, busy }) {
  const pt = project.network?.points[name],
    w = r.wells.find((w) => w.name === name);
  const [c, draft] = useState(plan.controls[name] || {}),
    [curve, write] = useState(c.curve?.join(", ") || ""),
    [err, fail] = useState("");
  const set = (k, v) => draft((p) => ({ ...p, [k]: v }));
  function finish(e) {
    e.preventDefault();
    try {
      const values = sequence(curve);
      if (
        values.length &&
        (values.length !== horizon(plan) || values.some((x) => x < 0))
      )
        throw Error("曲线需填 " + horizon(plan) + " 个非负日能力值");
      const controls = {
        ...plan.controls,
        [name]: { ...c, curve: values.length ? values : null },
      };
      fail("");
      run({ ...plan, controls });
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <form onSubmit={finish}>
      <p>
        {direction[plan.mode]} · 历史 P{plan.percentile} 估计{" "}
        {fmt(w.estimate, 2)} 万方/日 · {w.samples} 个样本　{w.reason}
      </p>
      <div className="sd-fields">
        <label>
          参配状态
          <select
            value={c.status || "auto"}
            onChange={(e) => set("status", e.target.value)}
          >
            <option value="auto">自动</option>
            <option value="off">手动停井</option>
            <option value="on">允许参配</option>
          </select>
        </label>
        <label>
          接站归属
          <select
            value={c.station || ""}
            onChange={(e) => set("station", e.target.value || null)}
          >
            <option value="">原始 · {pt?.station || pending}</option>
            {[...new Set([...r.stations.map((s) => s.name), pending])].map(
              (g) => (
                <option key={g}>{g}</option>
              ),
            )}
          </select>
        </label>
        <Numeric
          text="井上限 · 万方/日"
          value={c.cap}
          set={(v) => set("cap", v)}
        />
        <Numeric
          text="变动成本 · 元/万方"
          value={c.cost}
          set={(v) => set("cost", v)}
        />
        <Numeric
          text="井下限 · 万方/日"
          value={c.min}
          set={(v) => set("min", v)}
        />
        <Numeric
          text="日增量上限 · 万方/日"
          value={c.ramp}
          set={(v) => set("ramp", v)}
        />
        <Numeric
          text="本井油压下限 · MPa"
          value={c.pMin}
          set={(v) => set("pMin", v)}
        />
        <Numeric
          text="本井油压上限 · MPa"
          value={c.pMax}
          set={(v) => set("pMax", v)}
        />
        {plan.mode === "out" ? (
          <Numeric
            text="水气比 · 吨/万方"
            hint={"历史 " + fmt(w.waterRate, 5)}
            value={c.water}
            set={(v) => set("water", v)}
          />
        ) : (
          <Numeric
            text="单位电耗 · kWh/万方"
            value={c.energy}
            set={(v) =>
              draft({
                ...c,
                energy: v,
                energySource: v == null ? null : "manual",
              })
            }
          />
        )}
      </div>
      <label>
        数模、节点分析或 AI 输出的日能力 · 万方/日
        <textarea
          placeholder="可选，按日逗号分隔"
          rows={2}
          value={curve}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <p>
        外部曲线替代历史分位数。人工井上限与预测取小，无预测可单独设限，最后统一扣减预留。允许参配仍需满足压力与站限。
      </p>
      <p>
        {pt?.tags?.join("　")} {pt?.hints?.join("　")}
      </p>
      {err && <div role="alert">{err}</div>}
      <footer>
        <button
          type="button"
          onClick={() => {
            draft({});
            write("");
          }}
        >
          清空本井覆盖
        </button>
        <button className="sd-primary" disabled={busy}>
          应用并重算
        </button>
      </footer>
    </form>
  );
}
export function Compare({
  report,
  solution,
  setPolicy,
  day,
  plan,
  run,
  busy,
  setDay,
}) {
  const [prices, write] = useState(""),
    [err, fail] = useState("");
  const available = report.wells.filter((w) => w.limits.some((v) => v > 0));
  const peak = plan.scenario === "peak";
  const [resource, unit, key] = ResourceName(plan);
  function apply() {
    try {
      const controls = { ...plan.controls };
      const seen = new Set();
      for (const ln of prices.trim().split(/\r?\n/)) {
        const [w, v, ...rest] = ln.trim().split(/[\s,，]+/);
        if (
          rest.length ||
          !v ||
          !Number.isFinite(+v) ||
          +v < 0 ||
          seen.has(w) ||
          !report.wells.some((x) => x.name === w)
        )
          throw Error("井号、单价或重复项有误 · " + ln);
        seen.add(w);
        controls[w] = { ...controls[w], cost: +v };
      }
      fail("");
      run({ ...plan, controls });
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <>
      <section className="sd-panel">
        <h3>{peak ? "持续冲峰与窗口总量" : "全周期优化与逐日比例基准"}</h3>
        <p>
          {peak
            ? "恒定平台要求窗口内每天达到同一气量，最大累计允许逐日变化。当前窗口内没有给定日目标。"
            : "线性规划先最大化周期满足量，再侧重均衡井负载、减少调量、费用或资源消耗。缺报井的初始参考量按零处理。经济策略仅比较系数已知的井，请同时核对供需缺口。"}
        </p>
        <div className="sd-scroll">
          <table>
            <thead>
              <tr>
                {[
                  "策略",
                  "累计 · 万方",
                  peak ? "最低日量 · 万方" : "总缺口 · 万方",
                  resource + " · " + unit,
                  "最高利用率",
                  "调量合计 · 万方",
                  "变动成本 · 元",
                  "回放井日 MAE",
                  "",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.results.map((s) => (
                <tr
                  key={s.id}
                  className={s.id === solution.id ? "sd-active" : ""}
                >
                  <td>{strategy[s.id]}</td>
                  <td>{fmt(s.total, 2)}</td>
                  <td>{fmt(peak ? s.floorRate : s.gap, 2)}</td>
                  <td>{fmt(s[key], 2)}</td>
                  <td>{pct(s.peak)}</td>
                  <td>{fmt(s.change, 2)}</td>
                  <td>{fmt(s.cost, 2)}</td>
                  <td>{fmt(s.mae, 2)}</td>
                  <td>
                    <button onClick={() => setPolicy(s.id)}>查看策略</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!peak && (
          <details>
            <summary>
              变动成本已填 {available.filter((w) => w.price != null).length} /{" "}
              {available.length} 井　·　批量填写
            </summary>
            <p>
              每行一口井，井号和单价（元/万方）用逗号或制表符分隔。参配井成本齐全才计算经济策略。
            </p>
            <button
              onClick={() =>
                write(
                  [...available]
                    .sort(order)
                    .map((w) => [w.name, w.price ?? ""].join(","))
                    .join("\n"),
                )
              }
            >
              生成井号列表
            </button>
            <textarea
              aria-label="批量井价"
              value={prices}
              rows={6}
              onChange={(e) => write(e.target.value)}
            />
            {err && <div role="alert">{err}</div>}
            <button disabled={busy || !prices} onClick={apply}>
              更新成本并重算
            </button>
          </details>
        )}
      </section>
      <section className="sd-panel">
        <h3>
          单站停运筛查　<small>{day.date} · 万方/日</small>
        </h3>
        <p>
          仅按当日井站和干线静态上限测算，未计周期气量和增量限制。待核井仍按当前口径处理。点击停站将站限设为零，重新求解全周期。
        </p>
        <div className="sd-actions">
          {day.outages.map((g) => (
            <button
              key={g.name}
              disabled={busy || plan.stations[g.name] === 0}
              onClick={() =>
                run({ ...plan, stations: { ...plan.stations, [g.name]: 0 } })
              }
            >
              停用{g.name}　预计缺口 {fmt(g.gap)}
            </button>
          ))}
          {!day.outages.length && <small>没有已匹配的站点</small>}
        </div>
      </section>
      <section className="sd-panel">
        <h3>逐日计划 · 万方/日</h3>
        <p>按站堆叠显示计划量，斜纹表示当日缺口。选择日期可查看分井结果。</p>
        <div className="sf-columns">
          {solution.days.map((d, t) => {
            const maximum = Math.max(1, ...solution.days.map((v) => v.target));
            return (
              <button
                key={d.date}
                aria-label={"查看 " + d.date}
                aria-pressed={d === day}
                title={
                  d.date + "　目标 " + fmt(d.target) + "　缺口 " + fmt(d.gap)
                }
                onClick={() => setDay(t)}
              >
                <span className="sf-stack">
                  {d.stations.map((g, j) => (
                    <i
                      key={g.name}
                      style={{
                        height: pct(g.flow / maximum),
                        background:
                          g.name === pending
                            ? "#c08afb"
                            : ["#149b91", "#6697ed", "#e3a73f"][j % 3],
                      }}
                    />
                  ))}
                  <i
                    style={{ height: pct(d.gap / maximum) }}
                    className="sf-hatch"
                  />
                </span>
                <small>
                  {solution.days.length > 14
                    ? d.date.slice(-2)
                    : d.date.slice(5)}
                </small>
              </button>
            );
          })}
        </div>
        <div className="sd-scroll">
          <table>
            <thead>
              <tr>
                {[
                  "日期",
                  peak ? "最低日量" : "目标",
                  "计划",
                  peak ? "偏离最低日量" : "缺口",
                  "静态上限",
                  ...day.stations.map((g) => g.name),
                  resource + " · " + unit,
                  "期末可用量 · 万方",
                  "约束触发项",
                ].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {solution.days.map((d, t) => (
                <tr
                  key={d.date}
                  className={d.date === day.date ? "sd-active" : ""}
                >
                  <td>
                    <button className="sd-link" onClick={() => setDay(t)}>
                      {d.date}
                    </button>
                  </td>
                  <td>{fmt(peak ? solution.floorRate : d.target)}</td>
                  <td>{fmt(d.flow)}</td>
                  <td>{fmt(peak ? d.flow - solution.floorRate : d.gap)}</td>
                  <td>{fmt(d.staticCapacity)}</td>
                  {d.stations.map((s) => (
                    <td key={s.name}>{fmt(s.flow)}</td>
                  ))}
                  <td>{fmt(d[key], 2)}</td>
                  <td>{fmt(d.remaining, 2)}</td>
                  <td>{d.binding?.join("、") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
export function Audit({ project, plan, report }) {
  const m = project.modes[plan.mode],
    map = project.network;
  const missing = report.wells.filter((w) => w.station === pending);
  return (
    <>
      <section className="sd-panel">
        <h3>{direction[plan.mode]}历史 · 上报气量合计</h3>
        <Series items={m.daily} />
        <p>
          空白气量不补零。正工时缺量、负量日期不参与全库回放，图中间断表示没有可用合计。单井估计仅取起算前窗口内
          {m.hours ? " 24 小时" : ""}
          正量样本；数值是经验调度边界，不能据此认定实际产能。
        </p>
        {Object.values(project.modes).map((a) => (
          <details key={a.digest} open={a === m}>
            <summary>
              {a.file}　·　{fmt(a.count)} 条　{a.start} 至 {a.end}
            </summary>
            <p>
              {a.wells} 井　气量留空 {fmt(a.missing)} 条　异常工时 {a.oddHours}{" "}
              条　全库合计不可用 {a.invalid} 日　无正量井{" "}
              {a.noFlow.join("、") || "无"}
              {a.waterAvailable && (
                <>
                  <br />
                  正气量配对水量 {fmt(a.waterSamples)} 条，其中零产水{" "}
                  {fmt(a.waterZero)} 条，缺水量 {fmt(a.waterMissing)} 条。
                </>
              )}
              <br />
              {a.tail &&
                a.tail +
                  " 仅 " +
                  a.tailRows +
                  " 条，达到 .xls 行数上限且井数下降，剔除整日。"}
              <br />
              {a.sheet} · SHA-256　{a.digest}
            </p>
          </details>
        ))}
      </section>
      <section className="sd-panel">
        <h3>管网匹配与证据</h3>
        <p>
          {map ? map.name + " · " + map.revision : "没有关联管网"}
          <br />
          井位匹配 {
            report.wells.filter((w) => map?.points[w.name]).length
          } / {report.wells.length}　接站待核 {missing.length} 口　
          {missing.map((w) => w.name).join("、")}
        </p>
        <p>
          按注采管道名称与同库台账起终点匹配，放空线仅供参考。位置来自场景坐标，灰线展示长构件投影，彩色连线仅表示归属。设计压力不作运行限值。点击分井约束可以人工改站。
        </p>
        {!!map?.ledger && (
          <>
            <small>
              {map.ledger} · {map.pipes.length} 条管道
            </small>
            <div className="sd-scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "台账行",
                      "管道名称",
                      "起点",
                      "终点",
                      "长度 km",
                      "外径 mm",
                      "设计压力 MPa",
                    ].map((v) => (
                      <th key={v}>{v}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {map.pipes.map((p) => (
                    <tr key={p.row}>
                      <td>{p.row}</td>
                      <td>{p.name}</td>
                      <td>{p.start}</td>
                      <td>{p.end}</td>
                      <td>{fmt(p.km, 3)}</td>
                      <td>{fmt(p.diameter, 2)}</td>
                      <td>{fmt(p.design, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}
