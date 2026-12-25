import css from "./style.css";
import { Asset, Scenario } from "./editor.jsx";
import { Results } from "./results.jsx";
import { Field } from "./field.jsx";
import {
  blank,
  color,
  download,
  example,
  exportSchedule,
  methods,
  policies,
} from "./data.js";
const Q = window.QwenPaw,
  React = Q.host.React;
const { useState, useEffect, useRef } = React;

async function request(path, body) {
  const res = await Q.host.fetch(
    "/storage-dispatch" + path,
    body instanceof FormData
      ? { method: "POST", body }
      : body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const detail = data?.detail;
    const error = Error(
      detail?.message ||
        (typeof detail === "string"
          ? detail
          : "无法读取调峰服务 · " + res.status),
    );
    error.path = detail?.path;
    throw error;
  }
  return data;
}
function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal?.();
    if (!el.showModal) el.setAttribute("open", "");
    return () => el.close?.();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="sd-line sd-modal-head">
        <h2>{title}</h2>
        <button aria-label="关闭" onClick={close}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Workbench({ single, initial, group, returnField }) {
  const [plan, setPlan] = useState(initial || example),
    [report, setReport] = useState(null),
    [modal, open] = useState(null),
    [index, select] = useState(0),
    [policy, setPolicy] = useState("balanced"),
    [compare, setCompare] = useState(false),
    [busy, working] = useState(false),
    [error, fail] = useState(null),
    [notice, say] = useState(""),
    [cases, list] = useState([]),
    [dirty, mark] = useState(!!initial);
  useEffect(() => {
    group.current = { plan, dirty, busy };
  }, [plan, dirty, busy]);
  const ticket = useRef(0);
  const input = useRef(null);
  const enabled = plan.sites.filter((s) => s.enabled);
  const selected = report?.results.find((r) => r.id === policy);
  const close = () => open(null);
  function update(next) {
    ticket.current++;
    working(false);
    mark(true);
    setPlan(next);
    setReport(null);
    select(0);
    say("");
    fail(null);
    close();
  }
  async function run(action) {
    const token = ++ticket.current;
    working(true);
    say("");
    fail(null);
    try {
      const done = await action();
      if (ticket.current === token) done();
    } catch (err) {
      if (ticket.current === token) fail(err);
    } finally {
      if (ticket.current === token) working(false);
    }
  }
  function solve(next = plan, replace = false) {
    run(async () => {
      const data = await request("/solve", next);
      return () => {
        if (replace) {
          setPlan(next);
          mark(false);
          setPolicy("balanced");
          setCompare(false);
          close();
        }
        select(0);
        if (!data.results.some((r) => r.id === policy)) setPolicy("balanced");
        setReport(data);
      };
    });
  }
  useEffect(() => {
    solve();
    return () => {
      ticket.current++;
    };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    function warn(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function save() {
    run(async () => {
      const { id } = await request("/cases", plan);
      const read = await request("/cases/" + id);
      return () => {
        mark(false);
        say("已保存快照 · " + read.name);
      };
    });
  }
  function library() {
    run(async () => {
      const data = await request("/cases");
      return () => {
        list(data);
        open({ kind: "library" });
      };
    });
  }
  function replace(next) {
    if (dirty && !window.confirm("当前参数尚未保存，确认切换方案？")) return;
    solve(next, true);
  }
  function load(id) {
    if (dirty && !window.confirm("当前参数尚未保存，确认打开快照？")) return;
    run(async () => {
      const data = await request("/cases/" + id);
      return () => replaceLoaded(data);
    });
  }
  function replaceLoaded(data) {
    setPlan(data);
    mark(false);
    setReport(null);
    setCompare(false);
    close();
    solve(data, true);
  }
  function asset(i) {
    open({ kind: "asset", i });
  }
  function changeSite(i, site) {
    const sites = plan.sites.slice();
    if (
      site &&
      sites.some(
        (other, j) => i !== j && other.name.trim() === site.name.trim(),
      )
    ) {
      fail(Error("库名重复，请为每座储气库设置不同名称"));
      return;
    }
    if (site) sites[i] = site;
    else sites.splice(i, 1);
    update({ ...plan, sites });
  }
  function choose(k) {
    setCompare(false);
    setPolicy(k);
  }
  const tag = report?.notes.length || 0;
  const target = error?.path;
  const errorBar = error && (
    <div role="alert">
      {error.message}{" "}
      {target && (
        <button
          onClick={() => {
            fail(null);
            target[0] === "sites" && Number.isInteger(target[1])
              ? asset(target[1])
              : open({ kind: "scenario" });
          }}
        >
          定位参数
        </button>
      )}
      <button onClick={() => fail(null)}>关闭</button>
    </div>
  );
  return (
    <div className="sd-app">
      <style>{css}</style>
      <header>
        <div className="sd-title">
          <b>∿</b>
          <div>
            <h2>储气库智能协同调峰</h2>
            <small>
              {plan.name} {dirty ? " · 未保存" : ""}
            </small>
          </div>
        </div>
        <div className="sd-actions">
          <button onClick={single}>单库实算</button>
          <button disabled={busy} onClick={library}>
            方案库
          </button>
          <button disabled={busy} onClick={save}>
            保存快照
          </button>
          <button onClick={() => open({ kind: "export" })}>导出</button>
          <button
            className="sd-primary"
            disabled={busy}
            onClick={() => solve()}
          >
            {busy ? "处理中…" : "▶　运行优化"}
          </button>
        </div>
      </header>
      {!modal && errorBar}
      {notice && (
        <div className="sd-message" role="status">
          {notice}
        </div>
      )}
      <div className="sd-shell">
        <aside>
          <div className="sd-line">
            <h3>调峰场景</h3>
            <button
              className="sd-link"
              onClick={() => open({ kind: "scenario" })}
            >
              编辑
            </button>
          </div>
          <strong>
            {plan.start}　·　
            {plan.mode && plan.mode !== "target"
              ? plan.horizon ?? 14
              : plan.demand.length}{" "}
            天
          </strong>
          <p>
            {plan.standard || "标况待核"}
            <br />
            干线 {plan.trunk ?? "未提供"} 万方/日　预留 {plan.margin}%
          </p>
          <hr />
          <div className="sd-line">
            <h3>
              {enabled.length > 1
                ? "多库联动"
                : enabled.length
                ? "单库调配"
                : "未启用储气库"}
            </h3>
            <button
              className="sd-link"
              onClick={() => asset(plan.sites.length)}
            >
              ＋ 添加库
            </button>
          </div>
          {plan.sites.map((s, i) => (
            <div className="sd-asset" key={i}>
              <input
                aria-label={"启用" + s.name}
                type="checkbox"
                checked={s.enabled}
                onChange={(e) =>
                  changeSite(i, { ...s, enabled: e.target.checked })
                }
              />
              <button onClick={() => asset(i)}>
                <strong>
                  {s.enabled && (
                    <i style={{ background: color(enabled.indexOf(s)) }} />
                  )}
                  {s.name}
                </strong>
                <small>
                  {methods[s.method]} ·{" "}
                  {s.wells.length ? s.wells.length + " 口井" : "整库"}
                </small>
              </button>
              <span>›</span>
            </div>
          ))}
          <hr />
          <h3>决策权重</h3>
          <p>先保障加权需求，再优化费用与负载。</p>
          <div className="sd-line">
            <b>经济 {plan.economy}%</b>
            <b>均衡 {100 - plan.economy}%</b>
          </div>
          <input
            type="range"
            aria-label="经济权重"
            value={plan.economy}
            onChange={(e) => {
              setPolicy("balanced");
              update({ ...plan, economy: +e.target.value });
            }}
          />
          <p>
            已提供的边界参与约束，缺失项见下方核验。负载均衡有助于保留各库的调节余量。
          </p>
          <button className="sd-audit" onClick={() => open({ kind: "audit" })}>
            模型与约束核验 {tag ? " · " + tag + " 组待核" : ""}　›
          </button>
        </aside>
        <main>
          {enabled
            .filter((s) => s.fieldLink)
            .map((s) => (
              <section className="sd-panel sd-line" key={s.name}>
                <div>
                  <h3>{s.name} · 已关联单库方案</h3>
                  <small>
                    以分井方案逐日合计为上限，库群改变配量后需按原节点和井边界复算。
                  </small>
                </div>
                <button
                  disabled={busy || !selected}
                  onClick={() => {
                    const targets = selected.days.map((d) =>
                      Math.abs(
                        d.sites.find((row) => row.name === s.name.trim())
                          ?.flow ?? 0,
                      ),
                    );
                    returnField({ link: s.fieldLink, targets, name: s.name });
                  }}
                >
                  回传分井校核
                </button>
              </section>
            ))}
          <div className="sd-line">
            <div className="sd-tabs">
              <button aria-pressed={!compare} onClick={() => setCompare(false)}>
                调度总览
              </button>
              <button
                aria-pressed={compare === true}
                onClick={() => setCompare(true)}
              >
                策略比选
              </button>
              <button
                aria-pressed={compare === "outage"}
                onClick={() => setCompare("outage")}
              >
                N−1 校核
              </button>
              <button
                aria-pressed={compare === "replay"}
                onClick={() => setCompare("replay")}
              >
                动态复算
              </button>
            </div>
            <select
              aria-label="调度策略"
              value={policy}
              onChange={(e) => choose(e.target.value)}
            >
              {Object.entries(policies)
                .filter(
                  ([k]) => !report || report.results.some((r) => r.id === k),
                )
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
          </div>
          {report ? (
            <Results
              {...{ report, policy, choose, index, select, compare }}
              editSite={(name) =>
                asset(plan.sites.findIndex((s) => s.name.trim() === name))
              }
              outage={(site, t) => {
                const next = {
                  ...plan,
                  name: plan.name.slice(0, 58) + " · 第" + (t + 1) + "日停库",
                  sites: plan.sites.map((s) => {
                    if (s.name.trim() !== site) return s;
                    const availability = Array.from(
                      { length: Math.max(s.availability.length, t + 1) },
                      (_, j) => (j === t ? 0 : s.availability[j] ?? 100),
                    );
                    return { ...s, availability };
                  }),
                };
                update(next);
                setCompare(false);
                solve(next);
              }}
              open={() => open({ kind: "audit" })}
            />
          ) : (
            <section className="sd-empty">
              <h2>{busy ? "正在计算调度方案…" : "参数已更新"}</h2>
              <p>
                {busy
                  ? "正在校核各库逐日能力与库存平衡"
                  : "运行优化以生成新的分库、分井计划与策略对照。"}
              </p>
              {!busy && (
                <button className="sd-primary" onClick={() => solve()}>
                  运行优化
                </button>
              )}
            </section>
          )}
        </main>
      </div>
      {modal && (
        <Modal
          close={close}
          title={
            {
              scenario: "调峰场景与边界",
              asset: plan.sites[modal.i]?.name || "添加储气库",
              library: "方案库",
              export: "导出方案",
              audit: "模型与约束核验",
            }[modal.kind]
          }
        >
          {errorBar}
          {modal.kind === "scenario" && <Scenario plan={plan} apply={update} />}
          {modal.kind === "asset" && (
            <Asset
              initial={plan.sites[modal.i]}
              apply={(site) => changeSite(modal.i, site)}
              remove={
                plan.sites.length > 1 && plan.sites[modal.i]
                  ? () => {
                      if (window.confirm("从当前草稿移除该库及其井组？"))
                        changeSite(modal.i, null);
                    }
                  : null
              }
            />
          )}
          {modal.kind === "library" && (
            <>
              <div className="sd-actions">
                <button
                  onClick={() => {
                    if (!dirty || window.confirm("放弃未保存参数并新建？"))
                      update({
                        name: "新建方案",
                        standard: "",
                        start: new Date().toLocaleDateString("sv-SE"),
                        sites: [blank("储气库 1")],
                        demand: [0],
                        margin: 0,
                        peak: 0,
                        economy: 50,
                      });
                  }}
                >
                  新建空白方案
                </button>
                <button onClick={() => replace(example())}>打开合成示例</button>
                <button onClick={() => input.current.click()}>
                  导入方案 JSON
                </button>
                <input
                  type="file"
                  hidden
                  ref={input}
                  accept=".json"
                  onChange={async (e) => {
                    const file = e.target.files[0];
                    e.target.value = "";
                    if (!file) return;
                    try {
                      if (file.size > 12000000) throw Error("文件超过 12 MB");
                      const data = JSON.parse(await file.text());
                      const body = data.plan || data;
                      if (!body?.sites || (!body.demand && !body.mode))
                        throw Error("请选择调峰方案 JSON");
                      if (dirty && !window.confirm("替换未保存的参数？"))
                        return;
                      run(async () => {
                        const normalized = await request("/validate", body);
                        return () => replaceLoaded(normalized);
                      });
                    } catch (err) {
                      fail(err);
                    }
                  }}
                />
              </div>
              <h3>当前专家的方案快照</h3>
              {!cases.length && <p>暂无已保存方案。</p>}
              {cases.map((c) => (
                <div key={c.id} className="sd-line sd-case">
                  <strong>{c.name}</strong>
                  <small>{new Date(c.saved).toLocaleString()}</small>
                  <button disabled={busy} onClick={() => load(c.id)}>
                    打开
                  </button>
                </div>
              ))}
            </>
          )}
          {modal.kind === "export" && (
            <div className="sd-actions">
              <button
                onClick={() =>
                  download(
                    plan.name + ".json",
                    JSON.stringify({ plan, report, policy }, null, 2),
                  )
                }
              >
                方案与全部结果 JSON
              </button>
              <button
                disabled={!selected}
                onClick={() => exportSchedule(plan, selected)}
              >
                当前策略分井计划 CSV
              </button>
            </div>
          )}
          {modal.kind === "audit" && (
            <>
              {!report && <p>运行后可查看各库缺失数据与预测回退情况。</p>}
              {report?.notes.map((n, i) => (
                <div key={i}>
                  <h3>{n.site}</h3>
                  <ul>
                    {n.items.map((v, k) => (
                      <li key={k}>{v}</li>
                    ))}
                  </ul>
                </div>
              ))}
              <h3>计算口径</h3>
              <p>
                按日净流量单向调度，统一标况。库存变化 = 注入 −
                采出，未计损耗。压力按期初压力 + 库存变化 ×
                斜率近似。井、库、预测、支线取有效上限的最小值，乘可用率与预留后比例，再受库存、压力和干线限制。管网采用输送限额，未求解瞬态水力。
              </p>
              <p>
                HiGHS 线性规划先最大化 Σ (1 + 高峰系数 × 当日绝对需求 / 峰值) ×
                完成量，再按权重最小化费用与每日最大库负载的均值组合。费用用每日目标量乘最高单价的周期总和归一化。负载分母为降额后能力。井附加费生效时同时优化井量，并将每库最高井负载按库数平均后计入负载目标。其余井组及比例基准按可用井限比例分配。
              </p>
              <p>
                示例为合成数据。结果用于方案筛选，需结合动态模拟、设备工况及现场安全边界复核。
              </p>
              {report && (
                <small>
                  求解版本 {report.version}　输入 SHA-256 {report.digest}
                </small>
              )}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
function Workspace() {
  const [page, setPage] = useState(null),
    [library, list] = useState([]),
    [unavailable, setUnavailable] = useState("");
  const [showMulti, enableMulti] = useState(false);
  const group = useRef(null),
    [incoming, receive] = useState(null),
    [seed, replace] = useState(null);
  useEffect(() => {
    let live = true;
    request("/fields")
      .then((items) => {
        if (!live) return;
        list(items);
        enableMulti(!items.length);
        setPage(items.length ? "single" : "multi");
      })
      .catch((e) => {
        if (live) {
          setUnavailable(e.message);
          enableMulti(true);
          setPage("multi");
        }
      });
    return () => {
      live = false;
    };
  }, []);
  if (!page) return <div>正在读取调峰工程…</div>;
  return (
    <>
      {showMulti && (
        <div
          style={{
            height: "100%",
            display: page === "multi" ? "block" : "none",
          }}
        >
          <Workbench
            single={() => setPage("single")}
            key={seed?.key || "multi"}
            initial={seed?.plan}
            group={group}
            returnField={(data) => {
              receive(data);
              setPage("single");
            }}
          />
        </div>
      )}
      <div
        style={{
          height: "100%",
          display: page === "single" ? "block" : "none",
        }}
      >
        <Field
          active={page === "single"}
          initialError={unavailable}
          library={library}
          list={list}
          group={group}
          incoming={incoming}
          delivered={() => receive(null)}
          join={(plan, key) => {
            replace({ plan, key });
            enableMulti(true);
            setPage("multi");
          }}
          back={() => {
            enableMulti(true);
            setPage("multi");
          }}
          request={request}
          css={css}
          Modal={Modal}
        />
      </div>
    </>
  );
}
function App() {
  const id = Q.host.useSelectedAgent?.()?.id || "default";
  return <Workspace key={id} />;
}
Q.registerRoutes("storage-dispatch", [
  {
    path: "/apps/storage-dispatch",
    component: App,
    label: "储气库智能协同调峰",
    icon: "∿",
  },
]);
