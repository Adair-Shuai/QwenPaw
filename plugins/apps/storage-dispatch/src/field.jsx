import { fmt, pct, download } from "./data.js";
import {
  FieldMap,
  WellDetail,
  StationStrip,
  WellTable,
  History,
  schedule,
  strategy,
  direction,
  pending,
} from "./fieldViews.jsx";
import {
  Settings,
  WellForm,
  Compare,
  Audit,
  ImportForm,
  init,
} from "./fieldForms.jsx";
import fieldCss from "./field.css";
import { LinkGroup } from "./fieldLink.jsx";
import {
  ScenarioBar,
  Nodes,
  NodeForm,
  Economics,
  scenarios,
  horizon,
  ResourceName,
} from "./boundaries.jsx";
const React = window.QwenPaw.host.React;
const { useEffect, useState, useRef } = React;
const tabs = ["井站总览", "分井配量", "策略与校核", "数据溯源", "节点与边界"];
const path = (p) => "/fields/" + p.id;
const stamp = (d) => new Date(d).toLocaleString("zh-CN", { hour12: false });
function constraints(plan) {
  const labels = [];
  if (plan.strict) labels.push("仅已接站井");
  if (plan.budget != null) labels.push("可用量 " + fmt(plan.budget) + " 万方");
  if (plan.waterLimit != null)
    labels.push("日产水 ≤ " + fmt(plan.waterLimit) + " 吨");
  if (plan.energyLimit != null)
    labels.push("日用电 ≤ " + fmt(plan.energyLimit) + " kWh");
  if (
    Object.values(plan.controls || {}).some(
      (c) => c.energySource === "nameplate",
    )
  )
    labels.push("铭牌参考");
  if (Object.keys(plan.nodes || {}).length)
    labels.push("节点 " + Object.keys(plan.nodes).join("、"));
  return labels.join(" · ");
}
export function Field({
  active,
  initialError,
  library,
  list,
  back,
  request,
  css,
  Modal,
  join,
  group,
  incoming,
  delivered,
}) {
  const [p, project] = useState(null),
    [plan, configure] = useState(null),
    [r, report] = useState(null),
    [busy, work] = useState(false),
    [error, fail] = useState(initialError),
    [notice, notify] = useState(""),
    [modal, open] = useState(null),
    [tab, view] = useState(0),
    [policy, setPolicy] = useState("balance"),
    [filter, setFilter] = useState(""),
    [selected, select] = useState(""),
    [t, setDay] = useState(0),
    [saved, snapshots] = useState([]),
    [dirty, mark] = useState(false);
  const job = useRef(false),
    started = useRef(false),
    again = useRef(null);
  function toggle(value) {
    if (job.current) return;
    open(value);
    fail("");
    notify("");
    again.current = null;
  }
  function close() {
    toggle(null);
  }
  async function task(fn) {
    if (job.current) return;
    job.current = true;
    work(true);
    fail("");
    notify("");
    try {
      await fn();
      again.current = null;
    } catch (e) {
      fail(e.message);
      again.current = fn;
    } finally {
      job.current = false;
      work(false);
    }
  }
  function replaceOK() {
    return !dirty || window.confirm("当前参数尚未保存，确认切换方案？");
  }
  async function execute(
    data,
    next,
    save = false,
    reset = false,
    changed = true,
  ) {
    const result = await request(
      path(data) + "/study" + (save ? "?save=true" : ""),
      next,
    );
    applyStudy(data, next, result, save, reset, changed);
  }
  function applyStudy(data, next, result, save, reset, changed) {
    project(data);
    configure(next);
    report(result);
    open(null);
    mark(!save && changed);
    setDay((d) => (reset ? 0 : Math.min(d, horizon(next) - 1)));
    if (reset) {
      select("");
      setFilter("");
      view(0);
    }
    const preferred =
      next.scenario === "peak"
        ? "firm"
        : next.scenario === "economic"
        ? "resource"
        : "balance";
    const ids = result.results.map((s) => s.id);
    setPolicy((old) =>
      !reset &&
      next.scenario === plan?.scenario &&
      ids.includes(old) &&
      !(
        preferred === "resource" && !r?.results.some((s) => s.id === "resource")
      )
        ? old
        : ids.includes(preferred)
        ? preferred
        : ids[0],
    );
    if (save) notify("已复算并保存快照 · " + next.start);
  }
  function restore(file) {
    if (!file || !replaceOK()) return;
    task(async () => {
      if (file.size > 64 * 1024 * 1024)
        throw Error("方案文件超过 64 MiB，请核对文件");
      let source;
      try {
        source = JSON.parse(await file.text());
      } catch {
        throw Error("方案读取失败，请选择导出的参数与结果 JSON");
      }
      if (!source?.plan || !Array.isArray(source.sources))
        throw Error("请选择参数与结果 JSON，单库工程请通过导入新工程打开");
      const { sources, revision, ledgerDigest, waterAvailable, plan } = source;
      const { plan: next, ...result } = await request(
        path(p) + "/study?restore=true",
        { sources, revision, ledgerDigest, waterAvailable, plan },
      );
      applyStudy(p, next, result, false, true, true);
      notify("已核对来源并复算 · " + file.name);
    });
  }
  function run(next) {
    task(() => execute(p, next));
  }
  function linkNode(name, station, members) {
    toggle({ node: name, station, members });
  }
  function connect(next, site) {
    task(async () => {
      const source = await request(path(p) + "/study?save=true", plan);
      const check = source.results.find((s) => s.id === solution.id);
      if (
        !check ||
        check.days.some(
          (d, t) => Math.abs(d.flow - site.series[t][plan.mode]) > 0.00001,
        )
      )
        throw Error("复算日量发生变化，请先复算单库方案");
      site.fieldLink.snapshot = source.snapshot;
      const linked = {
        ...next,
        sites: next.sites.map((s) =>
          s.fieldLink === site.fieldLink
            ? { ...s, fieldLink: { ...site.fieldLink } }
            : s,
        ),
      };
      const validated = await request("/validate", linked);
      open(null);
      mark(false);
      join(validated, source.snapshot);
    });
  }
  async function load(data) {
    const mode = data.modes.out ? "out" : "inj";
    const next = init(data, mode);
    await execute(data, next, false, true, false);
  }
  function selectProject(id) {
    if (replaceOK()) task(async () => load(await request("/fields/" + id)));
  }
  useEffect(() => {
    if (!incoming || !active || busy) return;
    started.current = true;
    delivered();
    if (!replaceOK()) return;
    task(async () => {
      const { link, targets, name } = incoming;
      const url = "/fields/" + link.project;
      const [data, original] = await Promise.all([
        request(url),
        request(url + "/studies/" + link.snapshot),
      ]);
      if (
        original.mode !== link.mode ||
        original.start !== link.start ||
        horizon(original) !== targets.length
      )
        throw Error("库群计划与原分井快照的工况或日期不一致，请重新加入库群");
      const next = {
        ...original,
        targets,
        replay: false,
        scenario: original.scenario === "economic" ? "economic" : "normal",
      };
      await execute(data, next, false, true, true);
      notify(name + " · 库群任务已回传，已按原分井边界复算，请检查每日缺口。");
    });
  }, [incoming, active, busy]);
  useEffect(() => {
    if (active && !started.current) {
      started.current = true;
      if (library.length) selectProject(library[0].id);
    }
  }, [active]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function submit(data) {
    if (replaceOK())
      task(async () => {
        const created = await request("/fields/import", data);
        list(await request("/fields"));
        await load(await request(path(created)));
        notify("已校验并载入 " + created.name + " 工程");
      });
  }
  function change(mode, replay) {
    if (!replaceOK()) return;
    task(() => execute(p, init(p, mode, replay), false, true, false));
  }
  function libraryPage() {
    task(async () => {
      list(await request("/fields"));
      if (p) snapshots(await request(path(p) + "/studies"));
      open("library");
    });
  }
  const solution = r?.results.find((s) => s.id === policy) || r?.results[0];
  const day = solution?.days[t];
  const i = r
    ? Math.max(
        0,
        selected
          ? r.wells.findIndex((w) => w.name === selected)
          : day.rates.indexOf(Math.max(...day.rates)),
      )
    : 0;
  const w = r?.wells[i];
  const m = p?.modes[plan.mode];
  const edit = (name) => toggle({ edit: name }),
    history = (name) => toggle({ history: name });
  const settings = () => toggle("settings");
  const economy = () => toggle("economy");
  const peak = plan?.scenario === "peak";
  const [resource, unit, key] = ResourceName(plan || {});
  const banner = error && (
    <div role="alert">
      {error}{" "}
      {again.current && (
        <button disabled={busy} onClick={() => task(again.current)}>
          重试本次操作
        </button>
      )}{" "}
      {r && !modal && <button onClick={settings}>定位参数</button>}
    </div>
  );
  function filterSite(site) {
    setFilter(site);
    if (site)
      select(
        r.wells.find((w, k) => w.station === site && day.rates[k] > 0.001)
          ?.name ||
          r.wells.find((w) => w.station === site)?.name ||
          "",
      );
  }
  const flagged = r?.wells.filter((x) => x.station === pending).length;
  const progress = busy && (
    <div className="sf-busy" role="status">
      正在核对工程数据并计算，请稍候…
    </div>
  );
  const title =
    modal?.node !== undefined
      ? "节点边界 · " + (modal.node || "新建")
      : modal?.edit
      ? "单井约束 · " + modal.edit
      : modal?.history
      ? "单井日报 · " + modal.history
      : {
          settings: "调峰任务与约束",
          economy: "产水与压缩机能耗",
          link: "单库方案加入库群",
          library: "单库工程与方案快照",
          files: "导入单库资料",
          export: "导出本地文件",
        }[modal];
  return (
    <div className="sd-app sf-app">
      <style>{css + fieldCss}</style>
      <header>
        <div className="sd-title">
          <b>∿</b>
          <div>
            <h2>储气库智能协同调峰</h2>
            <small>
              {p ? p.name + " · 单库优化" : "单库优化"}　/　
              {p ? (plan.replay ? "历史回放" : "离线方案") : "单库实算"}
              {dirty ? "　·　参数未保存" : ""}
            </small>
          </div>
        </div>
        <div className="sd-actions">
          <button disabled={busy} onClick={back}>
            多库工作台
          </button>
          {r && !plan.replay && (
            <button disabled={busy} onClick={() => toggle("link")}>
              加入库群
            </button>
          )}
          <button onClick={libraryPage} disabled={busy}>
            工程与快照
          </button>
          {r && (
            <>
              <button onClick={() => toggle("export")}>导出</button>
              <button
                disabled={busy}
                onClick={() => task(() => execute(p, plan, true))}
              >
                保存快照
              </button>
              <button className="sd-primary" disabled={busy} onClick={settings}>
                任务与约束
              </button>
            </>
          )}
        </div>
      </header>
      {!modal && (
        <>
          {progress}
          {banner}
        </>
      )}
      {notice && (
        <div className="sd-message" role="status">
          {notice}
        </div>
      )}
      {!r ? (
        <main>
          {!busy && (
            <section className="sd-panel">
              <ImportForm submit={submit} busy={busy} />
            </section>
          )}
        </main>
      ) : (
        <main>
          <div className="sd-line sf-tools">
            <div className="sd-actions">
              <div className="sd-actions sd-toggle">
                {Object.keys(direction)
                  .filter((k) => p.modes[k])
                  .map((k) => (
                    <button
                      key={k}
                      disabled={busy}
                      aria-pressed={plan.mode === k}
                      onClick={() => {
                        if (k !== plan.mode) change(k, false);
                      }}
                    >
                      {k === "out" ? "采气配产" : "注气配注"}
                    </button>
                  ))}
              </div>
              {!peak && (
                <button
                  disabled={busy}
                  onClick={() => change(plan.mode, !plan.replay)}
                >
                  {plan.replay ? "返回日计划" : "历史回放"}
                </button>
              )}
              <select
                aria-label="单库策略"
                value={solution.id}
                onChange={(e) => setPolicy(e.target.value)}
              >
                {r.results.map((s) => (
                  <option key={s.id} value={s.id}>
                    {strategy[s.id]}
                  </option>
                ))}
              </select>
              <small>
                基准日 {r.cut}　·　P{plan.percentile}　·　预留 {plan.margin}%
              </small>
            </div>
            <div className="sd-actions">
              <small>{plan.replay ? "回放日期" : "计划日期"}</small>
              <button
                disabled={!t}
                aria-label="前一日"
                onClick={() => setDay(t - 1)}
              >
                ‹
              </button>
              <select
                aria-label="计划日期"
                value={t}
                onChange={(e) => setDay(+e.target.value)}
              >
                {solution.days.map((d, j) => (
                  <option key={d.date} value={j}>
                    {d.date}　{j + 1}/{solution.days.length}
                  </option>
                ))}
              </select>
              <button
                disabled={t + 1 === solution.days.length}
                aria-label="后一日"
                onClick={() => setDay(t + 1)}
              >
                ›
              </button>
            </div>
          </div>
          <ScenarioBar
            {...{ plan, run, busy, solution, report: r, settings, economy }}
          />
          {r.notes?.length > 0 && (
            <div className="sx-info">{r.notes.join("　")}</div>
          )}
          <div className="sd-kpis">
            {[
              [
                peak ? "窗口最低日量" : plan.replay ? "历史合计" : "当日目标",
                fmt(peak ? solution.floorRate : day.target, 2),
                "万方/日",
              ],
              [
                plan.mode === "out" ? "计划采气量" : "计划注气量",
                fmt(day.flow, 2),
                "万方/日",
              ],
              peak
                ? ["窗口累计量", fmt(solution.total, 2), "万方"]
                : ["当日缺口", fmt(day.gap, 2), "万方/日"],
              [
                "参配井数",
                day.rates.filter((v) => v > 0.00001).length +
                  " / " +
                  r.wells.length,
                "口",
              ],
              plan.scenario === "economic"
                ? ["当日" + resource, fmt(day[key], 2), unit]
                : ["最高井负载", pct(day.peak), "上限利用率"],
            ].map(([k, v, u], j) => (
              <div key={k}>
                <span>{k}</span>
                <strong
                  style={{
                    color:
                      j === 1
                        ? "var(--accent)"
                        : j === 2 && day.gap > 0.00001
                        ? "var(--warn)"
                        : undefined,
                  }}
                >
                  {v} <small>{u}</small>
                </strong>
              </div>
            ))}
          </div>
          <div className="sd-line">
            <nav className="sd-tabs">
              {tabs.map((v, j) => (
                <button
                  key={v}
                  aria-pressed={tab === j}
                  onClick={() => view(j)}
                >
                  {v}
                </button>
              ))}
            </nav>
            <small>
              {peak
                ? "冲峰窗口 " + horizon(plan) + " 天"
                : plan.replay
                ? "分井 MAE " +
                  fmt(solution.mae, 2) +
                  " 万方 · " +
                  solution.pairs +
                  " 个有效井日"
                : "全周期缺口 " + fmt(solution.gap, 2) + " 万方"}
              　·　静态上限 {fmt(day.staticCapacity)} 万方/日
            </small>
          </div>
          {day.gap > 1e-5 && (
            <div className="sd-line sf-shortfall">
              <span>
                当日缺口 {fmt(day.gap, 2)} 万方　·　触及{" "}
                {day.binding?.join("、")}
              </span>
              <button onClick={settings}>检查约束</button>
            </div>
          )}
          {tab === 0 && (
            <div className="sf-grid">
              <section className="sd-panel sf-left">
                <div className="sd-line">
                  <h3>井站分布与调配</h3>
                  <small>{filter || "全部站点"}　·　配量 / 站限　万方/日</small>
                </div>
                <FieldMap
                  map={p.network}
                  wells={r.wells}
                  day={day}
                  chosen={w}
                  select={select}
                  filter={filter}
                  stations={r.stations}
                  editNode={linkNode}
                />
                <StationStrip
                  day={day}
                  stations={r.stations}
                  filter={filter}
                  setFilter={filterSite}
                />
              </section>
              <WellDetail
                map={p.network}
                w={w}
                day={day}
                i={i}
                t={t}
                choose={select}
                edit={edit}
                history={history}
                wells={r.wells}
                mode={plan.mode}
              />
            </div>
          )}
          {tab === 1 && (
            <WellTable
              r={r}
              day={day}
              t={t}
              filter={filter}
              setFilter={setFilter}
              edit={edit}
              history={history}
              choose={(name) => {
                select(name);
                view(0);
              }}
              chosen={w.name}
              mode={plan.mode}
            />
          )}
          {tab === 2 && (
            <Compare
              report={r}
              solution={solution}
              setPolicy={setPolicy}
              day={day}
              plan={plan}
              run={run}
              busy={busy}
              setDay={setDay}
            />
          )}
          {tab === 3 && <Audit project={p} plan={plan} report={r} />}
          {tab === 4 && (
            <Nodes
              {...{
                project: p,
                report: r,
                day,
                plan,
                edit: linkNode,
                well: edit,
                settings,
                economy,
              }}
            />
          )}
          <div className="sf-boundary">
            <b>计算边界</b>　{m.tail && m.tail + " 日报截断已剔除。"}
            {flagged > 0 &&
              flagged +
                " 口井接站待核，" +
                (plan.strict ? "已排除。" : "仅计入库级配量。")}
            {plan.budget == null
              ? "未设周期可用气量。"
              : "日末剩余可用量 " + fmt(day.remaining, 2) + " 万方。"}
            {solution.cost == null && "未核算成本。"}
            气量沿用日报万方口径。方案以历史记录或外部曲线为依据，未校核实时井况、地层压力和全网水力，供离线比选。
          </div>
        </main>
      )}
      {modal && (
        <Modal title={title} close={close}>
          {progress}
          {banner}
          {modal === "link" && (
            <LinkGroup
              project={p}
              plan={plan}
              solution={solution}
              current={group.current}
              send={connect}
              busy={busy}
            />
          )}
          {modal?.node !== undefined && (
            <NodeForm
              name={modal.node}
              station={modal.station}
              members={modal.members}
              {...{ report: r, plan, run, busy }}
            />
          )}
          {modal === "economy" && (
            <Economics {...{ project: p, report: r, plan, run, busy }} />
          )}
          {modal === "settings" && (
            <Settings plan={plan} project={p} r={r} run={run} busy={busy} />
          )}
          {modal?.edit && (
            <WellForm
              name={modal.edit}
              plan={plan}
              r={r}
              project={p}
              run={run}
              busy={busy}
            />
          )}
          {modal?.history && (
            <History
              project={p}
              mode={plan.mode}
              name={modal.history}
              request={request}
            />
          )}
          {modal === "files" && <ImportForm submit={submit} busy={busy} />}
          {modal === "library" && (
            <>
              <div className="sd-line">
                <h3>单库工程</h3>
                <button className="sd-primary" onClick={() => toggle("files")}>
                  导入新工程
                </button>
              </div>
              {library.map((q) => (
                <div key={q.id} className="sd-line sd-case">
                  <strong>{q.name}</strong>
                  <small>{stamp(q.saved)}</small>
                  <button
                    disabled={busy || q.id === p?.id}
                    onClick={() => selectProject(q.id)}
                  >
                    {q.id === p?.id ? "当前工程" : "打开工程"}
                  </button>
                </div>
              ))}
              {p && (
                <>
                  <h3>本工程方案快照</h3>
                  <label>
                    载入方案 JSON 并复算
                    <input
                      type="file"
                      accept=".json,application/json"
                      disabled={busy}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        restore(file);
                      }}
                    />
                  </label>
                  <p>
                    选择“参数与结果
                    JSON”。核对日报、管网及台账来源后，按本工程数据重新求解。旧结果不参与计算。
                  </p>
                  {!saved.length && <p>还未保存快照。</p>}
                  {saved.map((s) => (
                    <div key={s.id} className="sd-line sd-case">
                      <b>
                        {direction[s.plan.mode]} · {s.plan.start} ·{" "}
                        {horizon(s.plan)} 天 ·{" "}
                        {scenarios[s.plan.scenario || "normal"]}
                        {s.plan.replay ? " · 回放" : ""}
                        {constraints(s.plan) && (
                          <small>{constraints(s.plan)}</small>
                        )}
                      </b>
                      <small>{stamp(s.saved)}</small>
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (replaceOK())
                            task(() => execute(p, s.plan, false, true, false));
                        }}
                      >
                        载入并复算
                      </button>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
          {modal === "export" && (
            <>
              <p>
                工程文件包含井位、管道和注采历史，请在授权范围内保存和使用。快照记录在本工作区，结果
                JSON 含本次参数与各策略结果。
              </p>
              <div className="sd-actions">
                <button onClick={() => schedule(p, plan, r, solution)}>
                  分井计划 CSV
                </button>
                <button
                  onClick={() =>
                    download(
                      p.name + "-方案-" + plan.start + ".json",
                      JSON.stringify({
                        project: p.id,
                        sources: Object.values(p.modes).map((v) => v.digest),
                        revision: p.network?.revision,
                        ledgerDigest: p.network?.ledgerDigest || "",
                        waterAvailable: !!p.modes.out?.waterAvailable,
                        plan,
                        report: r,
                      }),
                    )
                  }
                >
                  参数与结果 JSON
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    task(async () =>
                      download(
                        p.name + "-单库工程.json",
                        JSON.stringify(await request(path(p) + "/export")),
                      ),
                    )
                  }
                >
                  单库工程 JSON
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
