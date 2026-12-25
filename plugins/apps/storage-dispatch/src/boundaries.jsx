import { fmt, sequence } from "./data.js";
import { direction, order, pending } from "./fieldViews.jsx";
const React = window.QwenPaw.host.React;
const { useState } = React;
export const scenarios = {
  normal: "正常调峰",
  peak: "冲峰能力最大",
  economic: "经济最优",
};
export function horizon(s) {
  return s.scenario === "peak" ? s.peakDays || 7 : s.targets.length;
}
export function ResourceName(s) {
  return s.mode === "out"
    ? ["产水量", "吨", "water"]
    : ["压缩耗电", "kWh", "energy"];
}
export function ScenarioBar({
  plan,
  run,
  busy,
  solution,
  report,
  settings,
  economy,
}) {
  const scene = plan.scenario || "normal";
  const [resource, unit, key] = ResourceName(plan);
  const count = report.wells.filter((w) => w.limits.some((v) => v > 0));
  const known = count.filter((w) => w[key] != null);
  const baseline = report.results.find((r) => r.id === "balance");
  const optimized = report.results.find((r) => r.id === "resource");
  const valid =
    baseline &&
    optimized &&
    baseline[key] != null &&
    optimized[key] != null &&
    Math.abs(baseline.total - optimized.total) < 0.00001;
  return (
    <section className="sx-scenarios">
      <div className="sx-choices">
        {Object.entries(scenarios).map(([id, name]) => (
          <button
            key={id}
            aria-pressed={scene === id}
            disabled={busy || (id === "peak" && plan.replay)}
            onClick={() => {
              if (scene !== id)
                run({ ...plan, scenario: id, peakDays: plan.peakDays || 7 });
            }}
          >
            <strong>{name}</strong>
            <small>
              {id === "normal"
                ? "按逐日需求保供"
                : id === "peak"
                ? "7 – 14 天连续能力"
                : plan.mode === "out"
                ? "保供后少产水"
                : "保供后降电耗"}
            </small>
          </button>
        ))}
      </div>
      {scene === "peak" ? (
        <div className="sd-actions">
          <label>
            冲峰窗口　
            <select
              aria-label="冲峰窗口"
              disabled={busy}
              value={plan.peakDays || 7}
              onChange={(e) => run({ ...plan, peakDays: +e.target.value })}
            >
              {Array.from({ length: 8 }, (_, i) => (
                <option key={i} value={i + 7}>
                  {i + 7} 天
                </option>
              ))}
            </select>
          </label>
          <small>
            不受原日目标限制　
            {plan.budget == null
              ? "未设可用量，按井站上限估算"
              : "周期上限 " + fmt(plan.budget) + " 万方"}
          </small>
          <button onClick={settings}>设置可用量</button>
        </div>
      ) : scene === "economic" ? (
        <div className="sd-actions">
          <div>
            <b>
              {resource}参数 {known.length} / {count.length} 井
            </b>
            <small>
              {valid
                ? baseline[key] - optimized[key] > 0.005
                  ? "同量下经济方案少 " +
                    fmt(baseline[key] - optimized[key], 2) +
                    " " +
                    unit
                  : "同量下与均衡方案无明显差异"
                : optimized
                ? "核对供气量与参数覆盖后比较"
                : "数据不足，显示保供方案"}
            </small>
          </div>
          <button onClick={economy}>经济参数</button>
        </div>
      ) : (
        <div className="sd-actions">
          <div>
            <b>
              {plan.start} 至 {solution.days[solution.days.length - 1].date}
            </b>
            <small>
              周期{direction[plan.mode]}{" "}
              {fmt(
                solution.total ?? solution.days.reduce((v, d) => v + d.flow, 0),
                2,
              )}{" "}
              万方
            </small>
          </div>
          <button onClick={settings}>编辑日任务</button>
        </div>
      )}
    </section>
  );
}
function NumberBox({ label, v, on, hint = "不限制" }) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        min="0"
        max="1000000000"
        value={v ?? ""}
        placeholder={hint}
        onChange={(e) => on(e.target.value === "" ? null : +e.target.value)}
      />
    </label>
  );
}
export function NodeForm({ name, station, members, plan, report, busy, run }) {
  const initial = (Object.prototype.hasOwnProperty.call(
    plan.nodes || {},
    name,
  ) &&
    plan.nodes[name]) || { wells: members || [], station };
  const [curve, write] = useState(initial.curve?.join(", ") || "");
  const [label, rename] = useState(name || ""),
    [node, draft] = useState(initial),
    [err, fail] = useState("");
  const stations = report.stations.filter((s) => s.name !== pending);
  const input = (key, text, hint) => (
    <NumberBox
      label={text}
      hint={hint}
      v={node[key]}
      on={(v) => draft({ ...node, [key]: v })}
    />
  );
  const included = report.wells.filter((w) =>
    node.station ? w.station === node.station : node.wells?.includes(w.name),
  );
  function save(remove = false) {
    const key = label.trim();
    if (!remove && (!key || key.length > 80))
      return fail("请填写 1 至 80 字的节点名称");
    if (
      !remove &&
      key !== name &&
      Object.prototype.hasOwnProperty.call(plan.nodes || {}, key)
    )
      return fail("已存在同名节点");
    if (!remove && !included.length) return fail("请选取节点所属井");
    let daily = [];
    if (!remove) {
      try {
        daily = sequence(curve);
      } catch (e) {
        return fail(e.message);
      }
      if (
        daily.length &&
        (daily.length !== horizon(plan) || daily.some((v) => v < 0))
      )
        return fail("请按计划天数填写 " + horizon(plan) + " 个非负节点上限");
    }
    const nodes = { ...plan.nodes };
    if (name) delete nodes[name];
    if (!remove)
      Object.defineProperty(nodes, key, {
        value: {
          ...node,
          curve: daily.length ? daily : null,
          wells: node.station ? [] : node.wells,
        },
        enumerable: true,
        configurable: true,
      });
    fail("");
    run({ ...plan, nodes });
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="sd-fields">
        <label>
          节点名称
          <input
            required
            maxLength="80"
            value={label}
            placeholder="例如 西区汇管"
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <label>
          节点范围
          <select
            value={node.station || ""}
            onChange={(e) =>
              draft({ ...node, station: e.target.value || null })
            }
          >
            <option value="">自选井组</option>
            {stations.map((s) => (
              <option key={s.name} value={s.name}>
                随 {s.name} 调整
              </option>
            ))}
          </select>
        </label>
        <div className="sx-members">
          <b>{included.length} 口井</b>
          <small>
            {node.station ? "按接站归属自动更新" : "按选中井的日量合计"}
          </small>
        </div>
      </div>
      {!node.station && (
        <>
          <div className="sd-actions">
            <button
              type="button"
              onClick={() =>
                draft({ ...node, wells: report.wells.map((w) => w.name) })
              }
            >
              全部井
            </button>
            {stations.map((s) => (
              <button
                type="button"
                key={s.name}
                onClick={() =>
                  draft({
                    ...node,
                    wells: report.wells
                      .filter((w) => w.station === s.name)
                      .map((w) => w.name),
                  })
                }
              >
                选取{s.name}
              </button>
            ))}
            <button type="button" onClick={() => draft({ ...node, wells: [] })}>
              清空
            </button>
          </div>
          <div className="sx-well-grid">
            {[...report.wells].sort(order).map((w) => (
              <label key={w.name} className="sd-check">
                <input
                  type="checkbox"
                  checked={(node.wells || []).includes(w.name)}
                  onChange={(e) =>
                    draft({
                      ...node,
                      wells: e.target.checked
                        ? [...(node.wells || []), w.name]
                        : node.wells.filter((x) => x !== w.name),
                    })
                  }
                />
                {w.name}
              </label>
            ))}
          </div>
        </>
      )}
      <h3>流量边界 · 万方/日</h3>
      <div className="sd-fields">
        {input("min", "日下限")}
        {input("cap", "日上限", "填 0 模拟停运")}
        {input("ramp", "每日最大增量")}
      </div>
      <label>
        逐日上限 · 万方/日（可选，{horizon(plan)} 天）
        <textarea
          aria-label="节点逐日上限"
          value={curve}
          rows={2}
          placeholder="按顺序输入每日值，逗号分隔。0 表示当日检修，与固定上限取小。"
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <h3>压力筛选 · MPa</h3>
      <div className="sd-fields">
        {input("pressure", "节点基准压力", "未提供")}
        {input("pMin", "压力下限")}
        {input("pMax", "压力上限")}
      </div>
      {plan.mode === "inj" &&
        input("energy", "压缩机单位电耗 · kWh/万方", "留空沿用井级数据")}
      <p>
        可为干线、集配站、汇管或压缩机组建立节点。同一口井经过多个节点时，各节点均须满足自身边界。设置压力范围后，基准压力缺失或越界将停配该节点。压力值按输入筛查，不计算沿程压降。
      </p>
      {err && <div role="alert">{err}</div>}
      <footer>
        {plan.nodes?.[name] && (
          <button type="button" disabled={busy} onClick={() => save(true)}>
            移除本节点边界
          </button>
        )}
        <button className="sd-primary" disabled={busy}>
          应用节点并重算
        </button>
      </footer>
    </form>
  );
}
export function Nodes({
  report,
  day,
  plan,
  edit,
  well,
  settings,
  economy,
  project,
}) {
  const nodes = Object.entries(plan.nodes || {});
  return (
    <>
      <section className="sd-panel">
        <div className="sd-line">
          <h3>
            井站与节点边界　<small>{day.date}　万方/日</small>
          </h3>
          <div className="sd-actions">
            <button onClick={settings}>全库边界</button>
            {project.network?.pipes?.some(
              (p) => p.start === "集注站" || p.end === "集注站",
            ) && (
              <button
                onClick={() =>
                  edit(
                    "集注站",
                    null,
                    report.wells.map((w) => w.name),
                  )
                }
              >
                集注站边界
              </button>
            )}
            <button onClick={economy}>经济参数</button>
            <button className="sd-primary" onClick={() => edit("")}>
              ＋ 添加节点
            </button>
          </div>
        </div>
        <p>
          标准站限作用于该站所属井。可叠加压力筛选、日下限、增量上限及跨站共享节点。各节点的流量可能包含相同的井，不可重复相加。
        </p>
        <div className="sd-scroll">
          <table>
            <thead>
              <tr>
                {[
                  "对象",
                  "成员井",
                  "当日量",
                  "日下限",
                  "日上限",
                  "最大增量",
                  "压力 / MPa",
                  "状态",
                  "操作",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>全库干线</td>
                <td>{report.wells.length}</td>
                <td>{fmt(day.flow, 2)}</td>
                <td>—</td>
                <td>{fmt(plan.trunk)}</td>
                <td>—</td>
                <td>—</td>
                <td>
                  {plan.trunk == null
                    ? "未设限"
                    : day.flow >= plan.trunk - 0.00001
                    ? "触限"
                    : "已设限"}
                </td>
                <td>
                  <button onClick={settings}>设置</button>
                </td>
              </tr>
              {day.stations.map((s, i) => (
                <tr key={"s" + s.name}>
                  <td>{s.name}</td>
                  <td>{s.count}</td>
                  <td>{fmt(s.flow, 2)}</td>
                  <td>—</td>
                  <td>{fmt(report.stations[i].limit)}</td>
                  <td>—</td>
                  <td>—</td>
                  <td>
                    {report.stations[i].manual
                      ? "指定站限"
                      : report.stations[i].limit == null
                      ? "未设限"
                      : "历史峰值"}
                  </td>
                  <td>
                    <button
                      onClick={() =>
                        s.name === pending ? settings() : edit(s.name, s.name)
                      }
                    >
                      设置
                    </button>
                  </td>
                </tr>
              ))}
              {nodes.map(([name, v]) => {
                const live = day.nodes?.find((n) => n.name === name);
                return (
                  <tr key={"n" + name}>
                    <td>{name} · 节点</td>
                    <td>{live?.count}</td>
                    <td>{fmt(live?.flow, 2)}</td>
                    <td>{fmt(v.min)}</td>
                    <td>{fmt(live?.limit ?? v.cap)}</td>
                    <td>{fmt(v.ramp)}</td>
                    <td>{fmt(v.pressure, 2)}</td>
                    <td>
                      {live?.reason ||
                        (live?.limit != null &&
                        live.flow >= live.limit - 0.00001
                          ? "上限生效"
                          : v.min != null && live?.flow <= v.min + 0.00001
                          ? "下限生效"
                          : "已纳入")}
                    </td>
                    <td>
                      <button onClick={() => edit(name)}>编辑节点</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <PipeControls {...{ project, plan, report, edit }} />
      <section className="sd-panel">
        <h3>单井边界覆盖</h3>
        <p>
          单井压力取基准日报油压，单井上下限与节点、集配站和库级约束共同生效。
        </p>
        <div className="sd-scroll">
          <table>
            <thead>
              <tr>
                {[
                  "井号",
                  "所属站",
                  "上报油压",
                  "压力下限",
                  "压力上限",
                  "日下限",
                  "日上限",
                  "日增量",
                  "状态",
                  "操作",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...report.wells].sort(order).map((w) => {
                const c = plan.controls?.[w.name] || {};
                return (
                  <tr key={w.name}>
                    <td>{w.name}</td>
                    <td>{w.station}</td>
                    <td>{fmt(w.oil, 2)}</td>
                    <td>{fmt(c.pMin)}</td>
                    <td>{fmt(c.pMax)}</td>
                    <td>{fmt(c.min)}</td>
                    <td>{fmt(c.cap)}</td>
                    <td>{fmt(c.ramp)}</td>
                    <td>{w.reason || "参与"}</td>
                    <td>
                      <button onClick={() => well(w.name)}>调整</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
function PipeControls({ project, report, plan, edit }) {
  const pipes = project.network?.pipes;
  if (!pipes?.length) return null;
  const stations = new Set(report.stations.map((s) => s.name));
  const route = (p) => {
    const names = [p.start, p.end].map((x) =>
      x.trim().replace(/(\d+)[#＃]集配站$/, "$1号集配站"),
    );
    const station = names.find((x) => stations.has(x));
    const endpoints = names.map((x) =>
      x.replace(/(?:井井场|井场|井)$/, "").toUpperCase(),
    );
    const well = report.wells.find((w) => endpoints.includes(w.name));
    const key = (p.code || "管道 " + p.row) + " · " + p.name;
    if (plan.nodes?.[key])
      return <button onClick={() => edit(key)}>编辑节点</button>;
    if (station && well?.station === station)
      return (
        <button onClick={() => edit(key, null, [well.name])}>设置支线</button>
      );
    if (
      station &&
      names.includes("集注站") &&
      p.name.includes(direction[plan.mode])
    )
      return <button onClick={() => edit(key, station)}>设置干线</button>;
    return <button onClick={() => edit(key)}>手选成员井</button>;
  };
  return (
    <section className="sd-panel">
      <details>
        <summary>从管道台账配置节点 · {pipes.length} 条</summary>
        <p>
          井场支线按井号和归属预选，干线按当前工况与站名预选。并联管道请手工指定实际成员井，避免把全站流量套用到每条管线。设计压力仅供核对。
        </p>
        <div className="sd-scroll">
          <table>
            <thead>
              <tr>
                {[
                  "名称",
                  "起点",
                  "终点",
                  "长度 km",
                  "外径 mm",
                  "设计压力 MPa",
                  "边界",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pipes.map((p) => (
                <tr key={p.row}>
                  <td>{p.name}</td>
                  <td>{p.start}</td>
                  <td>{p.end}</td>
                  <td>{fmt(p.km, 3)}</td>
                  <td>{fmt(p.diameter, 2)}</td>
                  <td>{fmt(p.design, 2)}</td>
                  <td>{route(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
export function Economics({ project, plan, report, run, busy }) {
  const out = plan.mode === "out",
    key = out ? "water" : "energy",
    limit = key + "Limit";
  const machines = project.network?.compressors || [];
  const [draft, set] = useState(plan.controls),
    [target, cap] = useState(plan[limit]),
    [raw, write] = useState(""),
    [error, fail] = useState("");
  function batch() {
    try {
      const next = { ...draft };
      const seen = new Set();
      for (const line of raw.trim().split(/\r?\n/)) {
        const [well, v, ...rest] = line.trim().split(/[\s,，]+/);
        if (
          rest.length ||
          !v ||
          !Number.isFinite(+v) ||
          +v < 0 ||
          seen.has(well) ||
          !report.wells.some((w) => w.name === well)
        )
          throw Error("请检查井号、系数及重复项 · " + line);
        seen.add(well);
        next[well] = {
          ...next[well],
          [key]: +v,
          ...(out ? {} : { energySource: "manual" }),
        };
      }
      set(next);
      write("");
      fail("");
    } catch (e) {
      fail(e.message);
    }
  }
  const reference = [
    ...new Set(machines.map((m) => m.nominalEnergy).filter((v) => v != null)),
  ];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (raw.trim()) return fail("请先应用或清空粘贴内容");
        run({ ...plan, controls: draft, [limit]: target });
      }}
    >
      <h3>{out ? "以最少产水量为目标" : "以最低压缩耗电为目标"}</h3>
      <p>
        {out
          ? "取起算日前窗口内气量为正且水量非负的配对井日，以总产水量除以总采气量。水量空白不计入，零产水保留。"
          : "可直接输入单位电耗，也可在节点边界按井组分配。单井覆盖优先。同一系数作用于所有井时，只能估算总电耗，不会产生配注节电差异。"}
      </p>
      {!out && machines.length > 0 && (
        <details open>
          <summary>管网中的注气设备 · {machines.length} 台</summary>
          <div className="sd-scroll sx-machines">
            <table>
              <thead>
                <tr>
                  {[
                    "位号",
                    "位置",
                    "功率原文",
                    "流量原文",
                    "额定点 kWh/万方",
                  ].map((v) => (
                    <th key={v}>{v}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {machines.map((m, i) => (
                  <tr key={i}>
                    <td>{m.tag}</td>
                    <td>{m.site}</td>
                    <td>{m.power}</td>
                    <td>{m.flow}</td>
                    <td>{fmt(m.nominalEnergy, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            铭牌参考按额定功率 × 24 小时 ÷
            额定日气量折算，未校验实际负荷、投运状态和压比。
          </p>
          {reference.length === 1 && (
            <button
              type="button"
              onClick={() => {
                const next = { ...draft };
                for (const w of report.wells) {
                  if (next[w.name]?.energy == null && w.energy == null)
                    next[w.name] = {
                      ...next[w.name],
                      energy: reference[0],
                      energySource: "nameplate",
                    };
                }
                set(next);
              }}
            >
              用铭牌参考值 {fmt(reference[0])} 填入缺项进行试算
            </button>
          )}
        </details>
      )}
      {!out &&
        Object.values(draft).some((v) => v.energySource === "nameplate") && (
          <button
            type="button"
            onClick={() =>
              set(
                Object.fromEntries(
                  Object.entries(draft).map(([k, v]) => [
                    k,
                    v.energySource === "nameplate"
                      ? { ...v, energy: null, energySource: null }
                      : v,
                  ]),
                ),
              )
            }
          >
            清除铭牌参考值
          </button>
        )}
      <NumberBox
        label={out ? "全库日处理水量上限 · 吨/日" : "全库日用电上限 · kWh/日"}
        v={target}
        on={cap}
      />
      <details>
        <summary>从表格粘贴单井系数</summary>
        <p>每行按井号、系数排列，使用逗号或制表符分隔。</p>
        <textarea
          rows={3}
          aria-label="批量经济系数"
          value={raw}
          onChange={(e) => write(e.target.value)}
        />
        <button type="button" disabled={!raw.trim()} onClick={batch}>
          填入下表
        </button>
      </details>
      <div className="sd-scroll sx-economic">
        <table>
          <thead>
            <tr>
              {[
                "井号",
                "集配站",
                out ? "水样本数" : "数据来源",
                "生效值",
                out ? "覆盖水气比 · 吨/万方" : "覆盖电耗 · kWh/万方",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...report.wells].sort(order).map((w) => (
              <tr key={w.name}>
                <td>{w.name}</td>
                <td>{w.station}</td>
                <td>
                  {out
                    ? w.waterSamples
                    : draft[w.name]?.energySource === "nameplate"
                    ? "铭牌参考"
                    : draft[w.name]?.energy != null
                    ? "单井输入"
                    : w.energy != null
                    ? "节点输入"
                    : "缺数据"}
                </td>
                <td>{fmt(w[key], 5)}</td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    aria-label={w.name + (out ? "水气比" : "单位电耗")}
                    placeholder="沿用估计或节点"
                    value={draft[w.name]?.[key] ?? ""}
                    onChange={(e) =>
                      set({
                        ...draft,
                        [w.name]: {
                          ...draft[w.name],
                          [key]: e.target.value === "" ? null : +e.target.value,
                          ...(out
                            ? {}
                            : {
                                energySource:
                                  e.target.value === "" ? null : "manual",
                              }),
                        },
                      })
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <div role="alert">{error}</div>}
      <footer>
        <small>仅对已知系数计算资源消耗。</small>
        <button className="sd-primary" disabled={busy}>
          应用参数并重算
        </button>
      </footer>
    </form>
  );
}
