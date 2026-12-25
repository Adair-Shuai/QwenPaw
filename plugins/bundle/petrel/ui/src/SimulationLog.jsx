import { readSimulationLog } from "./simulationLog.js";
import css from "./SimulationLog.css";
import { pairClock, wellWindow } from "./wellEventReview.js";
import { stateText } from "./caseData.js";

const React = window.QwenPaw.host.React;
const { useEffect, useMemo, useRef, useState } = React;
const fmt = (n) => n == null ? "未识别" : n.toLocaleString("zh-CN", { maximumFractionDigits: 8 });
const statusNames = {
  unknown: "无法判定",
  failed: "检测到运行错误",
  incomplete: "终止证据不足",
  review: "已见终止记录，需复核",
  terminated: "已见终止记录",
};
const labels = {
  rvconst: "RVCONSTT 与相态不兼容，请检查是否含油及气相表配置",
  pvdg: "PVDG 之前存在多余的数据，请复核上一项关键字及其数据",
  noWells: "未定义井或井数为零，请核对 WELLDIMS 和井控计划",
  cpr: "CPR 非线性收敛", nnc: "并行计算未向 INIT 输出 TRANNNC",
  connection: "完井跨并行分区", relaxed: "CPR 线性容差放宽，检查 CVCRIT",
  depth: "平衡深度", initial: "初始饱和度无法满足指定条件",
  throughput: "吞吐比超限", newton: "达到牛顿迭代上限",
  cutback: "时间步缩减", other: "未分类，请在原文核实",
};
const levels = {
  well: "井控", warning: "警告", problem: "问题", error: "错误", bug: "程序缺陷", fatal: "致命错误", message: "缩步消息",
};
const indicators = { stability: "稳定性", flash: "闪蒸", psat: "饱和压力", well: "井模型" };
const categories = [
  ["all", "全部记录"], ["issues", "警告与问题"], ["critical", "问题及错误"],
  ["cpr", "CPR 非线性收敛"], ["messages", "全部缩步消息"], ["newton", "牛顿迭代上限"],
  ["throughput", "吞吐比超限"], ["other", "其他诊断"], ["wells", "井控事件"],
];
const binNames = ["< 2", "2 至 < 5", "5 至 < 10", "10 至 < 100", "≥ 100"];
const pageSize = 16;
const rowFor = (e) => {
  if (e.factor == null) return -1;
  return [2, 5, 10, 100, Infinity].findIndex((limit) => e.factor < limit);
};

function wellReason(e) {
  const name = e.well + " · ";
  if (e.kind === "blocked") {
    if (e.bhpRole === "injector") return name + "注入井在井底压力限值下无法注入，已关井";
    if (e.bhpRole === "producer") return name + "生产井在井底压力限值下无法产出，已关井";
    return name + "无法流动，已关井。请结合原日志复核原因";
  }
  if (e.kind === "open") return name + "开井 · " +
    ({ OIL: "油量控制", WAT: "水量控制", GAS: "气量控制", BHP: "井底压力控制" })[e.mode];
  if (e.kind === "change") return name + "井控切换 " + (e.from ? e.from + " → " : "至 ") + e.mode +
    (e.mode === "BHP" ? "（井底压力控制）" : "");
  if (e.kind === "set") return name + "设置井控 " + e.mode;
  if (e.kind === "history") return name + e.keyword + " 中关井";
  if (e.kind === "shut") return name + "关井，未注明原因";
  return name + (e.kind === "openConnection" ? "打开" : "关闭") + "完井连接 " + e.connection;
}

function reason(e) {
  if (e.level === "well") return wellReason(e);
  let detail = labels[e.kind];
  if (e.factor != null) detail += " · 残差为限值的 " + e.factor + " 倍";
  if (e.ratio != null) detail += " · " + e.ratio + " > " + e.limit;
  if (e.kind === "newton") detail += " · " + e.limit + " 次";
  if (e.reducedDays != null) detail += " · 缩至 " + e.reducedDays + " 天";
  return detail;
}

function Report({ reports, index, setIndex }) {
  const item = reports[index], before = reports[index - 1];
  if (!item) return null;
  const delta = (key) => before || item.number === 1 ? fmt(item[key] - (before?.[key] || 0)) : "—";
  return (
    <div className="pt-log-report">
      <div className="pt-log-between">
        <strong>报告步</strong>
        <div className="pt-log-pager">
          <button type="button" disabled={!index} onClick={() => setIndex(index - 1)} aria-label="上个报告">‹</button>
          <input type="range" aria-label="选择报告步" min={0} max={reports.length - 1} value={index}
            onChange={(e) => setIndex(+e.target.value)} />
          <button type="button" disabled={index >= reports.length - 1} onClick={() => setIndex(index + 1)} aria-label="下个报告">›</button>
        </div>
      </div>
      <div className="pt-log-step">#{item.number} · {item.date} · 第 {fmt(item.day)} 天</div>
      <div className="pt-log-numbers">
        <span>迭代与时间步</span><span>本段</span><span>累计</span>
        {[["steps", "时间步"], ["nonlinear", "非线性迭代"], ["linear", "线性迭代"]].filter(([k]) => item[k]!=null).map(([k, title]) =>
          <React.Fragment key={k}><span>{title}</span><b>{delta(k)}</b><b>{fmt(item[k])}</b></React.Fragment>)}
      </div>
      <div className="pt-log-note">报告行 {item.line}，{item.stepLine ? "对应求解步行 "+item.stepLine : "累计行 "+item.totalsLine}。本段取相邻报告的累计差。</div>
    </div>
  );
}

function Residuals({ data, highlight, bin, jump }) {
  const { stats } = data;
  const maximum = Math.max(1, ...stats.residuals);
  return (
    <div className="pt-log-residuals">
      <div className="pt-log-between">
        <strong>CPR 残差倍数 · {fmt(stats.cpr)} 条</strong>
        {stats.peak && <button type="button" onClick={() => jump(stats.peak)}>
          最高 {stats.peak.factor} 倍 · 行 {stats.peak.line}
        </button>}
      </div>
      {stats.residuals.map((n, i) => (
        <button key={i} type="button" className="pt-log-bin" aria-pressed={i === bin}
          onClick={() => highlight(i === bin ? -1 : i)} disabled={!n}>
          <span>{binNames[i]}</span><i><i style={{ width: 100 * n / maximum + "%" }} /></i><b>{fmt(n)}</b>
        </button>
      ))}
      <div className="pt-log-note">点击条形筛选。数值取日志打印的超限倍数，分组仅供定位。未列倍数 {stats.cpr - stats.residuals.reduce((a, b) => a + b, 0)} 条。</div>
    </div>
  );
}

function WellEventSamples({data, event, summary, sameName, chooseSummary}) {
  const [checked, setChecked] = useState(null);
  const panel = useRef(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const host = panel.current?.closest(".pt-log");
    if (!host) return;
    const bounds = host.getBoundingClientRect(), box = panel.current.getBoundingClientRect();
    const start = box.top - bounds.top - 5;
    if (start < 0 || box.bottom > bounds.bottom)
      host.scrollTop += start < 0 ? start : Math.min(start, box.bottom - bounds.bottom + 5);
  }, [checked, error]);
  function review() {
    try {
      const clock = pairClock(data, summary, sameName ? summary.name : null);
      const result = wellWindow(clock, data, summary, event);
      if (!result.ok) { setError(result.reason); return; }
      setError("");
      setChecked(result);
    } catch {
      setError("无法核实本次采样。请重新选择完整的同批摘要。");
    }
  }
  return <section ref={panel} className="pt-log-samples" aria-label="同井时点核对">
    <div className="pt-log-between">
      <strong>{event.well} · {event.date} · 第 {event.day} 天 · 日志行 {event.line}</strong>
      <div className="pt-log-actions">
        {summary && !checked && <button type="button" onClick={review}>核对同井时点</button>}
        {checked && <button type="button" onClick={() => setChecked(null)}>收起核对</button>}
        <button type="button" onClick={chooseSummary}>{summary ? "改选本机摘要" : "打开本机摘要"}</button>
      </div>
    </div>
    {!summary ? <p className="pt-log-note">选择同批次的 .SMSPEC 和完整摘要文件，再回到计算日志查看该井的状态、井底压力和注采率。</p> :
      <p className="pt-log-note">当前摘要 {summary.name}。请核实来自同一次计算。同名、同一报告时间表仍可能属于不同批次。</p>}
    {error && <p role="alert" className="pt-log-mismatch">{error}</p>}
    {checked && <>
      <div className="pt-log-window" tabIndex={0} role="region" aria-label="井控前后原始采样">
        <table><thead><tr><th scope="col">原始指标</th>{checked.samples.map(p => (
          <th key={p.day} scope="col">
            {p.position}<br/><b>{p.date.replace("T"," ").replace(/ 00:00:00\.000$/,"")}</b>
            <br/>报告 {p.group} · 第 {p.day} 天
          </th>
        ))}</tr></thead><tbody>
          {checked.cols.map((r,i) => <tr key={r.code}>
            <th scope="row">{r.code} · {r.label}{r.unit && <small>{r.unit}</small>}</th>
            {checked.samples.map(p => {
              const value = p.values[i];
              return <td key={p.day} title={value == null ? "缺测" : String(value)}
                data-sample={p.position+"\n"+p.date.replace("T"," ").replace(/ 00:00:00\.000$/,"")+" · #"+p.group}>
                {value == null ? "缺测" : r.code === "WSTAT" ?
                  stateText({code:r.code, origin:"eclipse", simulator:summary.simulator}, value) :
                  String(Number(value.toPrecision(8)))}
              </td>;
            })}
          </tr>)}
        </tbody></table>
      </div>
      <p className="pt-log-note">
        {!checked.before && "未覆盖事件之前或同刻的采样。"}{!checked.after && "没有更晚的采样。"}
        按日志打印天数定位，只列出同井已有的采样，不插值。报告末点可能晚于事件。关井后的零井底压力不能代表地层压力。
      </p>
    </>}
  </section>;
}

function Diagnostics({ data, link }) {
  const [filter, setFilter] = useState("issues");
  const [bin, setBin] = useState(-1);
  const [position, setPosition] = useState(0);
  const [sort, setSort] = useState("line");
  const [index, setIndex] = useState(data.reports.length - 1);
  const [focused, setFocused] = useState(null);
  const timeline = useRef(null);
  const [well, setWell] = useState("");
  const [action, setAction] = useState("");
  const wells = useMemo(() => [...new Set(data.wellEvents.map(e => e.well))].sort(), [data]);
  const blocked = useMemo(() => data.wellEvents.filter(e => e.kind === "blocked"), [data]);
  const filtered = useMemo(() => {
    const source = filter === "wells" ? data.wellEvents : filter === "all" ?
      data.events.concat(data.wellEvents).sort((a, b) => a.line - b.line) : data.events;
    const events = source.filter((e) => {
      if (filter === "wells") {
        if (well && e.well !== well) return false;
        if (action === "connections") return !!e.connection;
        if (action === "close") return ["history", "blocked", "shut"].includes(e.kind);
        return !action || e.kind === action;
      }
      if (bin !== -1 && rowFor(e) !== bin) return false;
      if (filter === "all") return true;
      if (filter === "issues") return e.level !== "message";
      if (filter === "critical") return !["message", "warning"].includes(e.level);
      if (filter === "messages") return e.level === "message";
      if (filter === "other") return e.level !== "message" && e.kind !== "cpr";
      return e.kind === filter;
    });
    if (sort === "residual") events.sort((a, b) => (b.factor ?? -1) - (a.factor ?? -1) || a.line - b.line);
    if (sort === "reverse") events.reverse();
    return events;
  }, [data, filter, bin, sort, well, action]);
  function selectFilter(value, range = -1) {
    if (value === "wells" || filter === "wells") setSort("line");
    setWell("");
    setAction("");
    setFilter(value);
    setBin(range);
    setPosition(0);
    setFocused(null);
  }
  function selectEvent(event) {
    setFocused(event.line);
    const report = data.reports.findIndex((r) => r.number === event.following);
    if (report >= 0) setIndex(report);
  }
  function jump(event) {
    selectFilter("cpr");
    setSort("residual");
    selectEvent(event);
    timeline.current?.scrollIntoView({ block: "nearest" });
  }
  const pageEvents = filtered.slice(position, position + pageSize);
  const event = pageEvents.find(e => e.line === focused && e.level === "well");
  const { stats } = data;
  return (
    <>
      <div className="pt-log-split">
        <Report reports={data.reports} index={index} setIndex={setIndex} />
        {data.family==="E300" && <Residuals data={data} bin={bin} highlight={(n) => selectFilter("cpr", n)} jump={jump} />}
      </div>
      <div className="pt-log-note">
        {data.family==="E100" ? "核对与 STEP 匹配的 BALANCE 报告、结束记录、告警和已识别的井控消息。退出码或 END 行无法单独证明求解成功。" :
          <>缩步消息共 {fmt(data.tally.message)} 条，吞吐比超限 {fmt(stats.throughput)} 条，达到牛顿迭代上限 {fmt(stats.newton)} 条。同一步可能有多条消息。</>}
        每条记录的报告号指后续打印的报告，时间取自原事件。
      </div>
      {!!wells.length && <div className="pt-log-between pt-log-wells">
        <span><b>井控与完井连接</b>　{fmt(wells.length)} 口井 · {fmt(data.wellEvents.length)} 条</span>
        <div className="pt-log-actions">
          {blocked.length > 0 && <button type="button" className="pt-log-blocked" onClick={() => {
            selectFilter("wells"); setAction("blocked"); selectEvent(blocked[0]);
            timeline.current?.scrollIntoView({ block: "nearest" });
          }}>无法流动关井 · {fmt(blocked.length)}</button>}
          <button type="button" onClick={() => selectFilter("wells")}>查看井控事件</button>
        </div>
      </div>}
      <div className="pt-log-between pt-log-filters" ref={timeline}>
        <strong>诊断定位 · {fmt(filtered.length)} 条</strong>
        <div className="pt-log-actions">
          {bin !== -1 && <button type="button" onClick={() => selectFilter("cpr")}>{binNames[bin]} 倍 ×</button>}
          <select aria-label="筛选诊断" value={filter} onChange={(e) => selectFilter(e.target.value)}>
            {categories.filter(([k])=> k === "wells" ? wells.length :
              data.family!=="E100"||["all","issues","critical","other"].includes(k)).map(([k, title]) => <option key={k} value={k}>{title}</option>)}
          </select>
          {filter === "wells" && <>
            <select aria-label="筛选井控井名" value={well} onChange={e => {
              setWell(e.target.value); setPosition(0); setFocused(null);
            }}>
              <option value="">全部井</option>
              {wells.map(id => <option value={id} key={id}>{id}</option>)}
            </select>
            <select aria-label="筛选井控类型" value={action} onChange={e => {
              setAction(e.target.value); setPosition(0); setFocused(null);
            }}>
              <option value="">全部井控事件</option>
              {data.family === "E100" ? <option value="open">开井</option> :
                <option value="set">设置井控</option>}
              <option value="change">井控切换</option>
              <option value="close">全部关井</option>
              {data.family === "E300" && <>
                <option value="blocked">无法流动关井</option>
                <option value="connections">完井连接</option>
              </>}
            </select>
          </>}
          <select aria-label="诊断排序" value={sort} onChange={(e) => { setSort(e.target.value); setPosition(0); }}>
            <option value="line">行号升序</option>
            <option value="reverse">行号降序</option>
            {data.family==="E300"&&filter!=="wells"&&<option value="residual">残差倍数降序</option>}
          </select>
        </div>
      </div>
      {filter === "wells" && <div className="pt-log-note" role="note">
        仅列出本机日志中能识别的井控消息。点击记录定位后续报告。打开本机摘要后可核对同井的 WSTAT、WBHP 和注采率。
        井控消息时间与下一个采样时刻可能不同，请勿把关井后的零值视为实际压力。
      </div>}
      {event && link.chooseSummary && <WellEventSamples
        key={JSON.stringify([event.line, link.summary?.id])}
        data={data} event={event} {...link} />}
      {!!filtered.length && <div className="pt-log-events">
        <div className="pt-log-columns"><span>行号</span><span>级别</span><span>日期 / 模拟天数</span><span>原因</span><span>报告</span></div>
        {pageEvents.map((e) => (
          <button type="button" className="pt-log-event" key={e.line} aria-pressed={e.line === focused}
            onClick={() => selectEvent(e)}>
            <b>{e.line}</b>
            <span className={"pt-log-level pt-log-" + e.level}>{levels[e.level]}</span>
            <span>{e.date || "未标时间"}{e.day != null && <small>{e.day} 天</small>}</span>
            <span>{reason(e)}{e.detailLine && e.detailLine !== e.line && <small> 详情行 {e.detailLine}</small>}</span><span>{e.following ? "#" + e.following : "—"}</span>
          </button>
        ))}
      </div>}
      {filtered.length > pageSize && <div className="pt-log-navigation">
        <button type="button" disabled={!position} onClick={() => setPosition(position - pageSize)}>上一页</button>
        <span>{position + 1}–{Math.min(filtered.length, position + pageSize)} / {fmt(filtered.length)}</span>
        <button type="button" disabled={position + pageSize >= filtered.length}
          onClick={() => setPosition(position + pageSize)}>下一页</button>
      </div>}
      {!filtered.length && <p className="pt-log-note">当前条件没有已识别的事件。</p>}
    </>
  );
}

function LogResult({ data, link }) {
  const last = data.reports[data.reports.length - 1];
  return (
    <>
      <div role="status" className={"pt-log-state pt-log-" + data.status}>
        <div className="pt-log-between">
          <strong>{statusNames[data.status]}</strong>
          <span>{[data.family, data.version].filter(Boolean).join(" ")} · {fmt(data.lines)} 行</span>
        </div>
        {data.reasons.map((message) => <div key={message}>{message}</div>)}
      </div>
      {data.status !== "unknown" && <>
        <div className="pt-log-facts">
          {[["最后报告", last?.date || "未识别"], ["模拟天数", fmt(last?.day)], ["报告数", fmt(data.reports.length)],
            ["时间步", fmt(last?.steps)], ["强制接受步", fmt(data.forced)], ["运行耗时（秒）", fmt(data.elapsedSeconds)]]
            .map(([k, v]) => <div key={k}><span>{k}</span><strong>{v}</strong></div>)}
        </div>
        <div className="pt-log-summary">
          <strong>末尾计数表</strong>
          {[["comments", "注释"], ["warnings", "警告"], ["problems", "问题"], ["errors", "错误"], ["bugs", "程序缺陷"]]
            .map(([key, name]) => <span key={key}>{name} <b>{fmt(data.counts[key])}</b></span>)}
        </div>
        <div className="pt-log-note">
          汇总行 {data.summaryLine || "—"} · Final cpu 行 {data.finalLine || "—"} · 强制步行 {data.forcedLine || "—"}。
          终止记录仅证明日志有结束标志，仍需核对计划终点和物质平衡。
        </div>
        {Object.keys(data.unconverged).length > 0 && <div className="pt-log-summary">
          <strong>未收敛计数（原列顺序）</strong>
          {Object.entries(data.unconverged).map(([key, entry]) => (
            <span key={key} title={"行 " + entry.line}>{indicators[key]} <b>{entry.values.join(" / ")}</b></span>
          ))}
        </div>}
        <Diagnostics data={data} link={link} />
      </>}
    </>
  );
}

export function SimulationLog({ active, summary, chooseSummary }) {
  const selectedStem = useRef(null);
  const picker = useRef(null);
  const pending = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [percent, setPercent] = useState(null);
  useEffect(() => () => pending.current?.abort(), []);
  function reset() {
    pending.current?.abort();
    selectedStem.current = null;
    setData(null);
    setError("");
    setPercent(null);
  }
  async function open(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    reset();
    setPercent(0);
    pending.current = new AbortController();
    const { signal } = pending.current;
    try {
      const result = await readSimulationLog(file, { signal, onProgress: setPercent });
      if (!signal.aborted) {
        selectedStem.current = file.name.slice(0, -4).toUpperCase();
        setData(result);
      }
    } catch (err) {
      if (!signal.aborted) setError(err.message);
    } finally {
      if (!signal.aborted) setPercent(null);
    }
  }
  return (
    <section className="pt-log" hidden={!active} aria-label="计算日志验收">
      <style>{css}</style>
      <div className="pt-log-between pt-log-top">
        <div><strong>计算日志验收</strong>
          <div className="pt-log-note">本机只读 .PRT，不上传。井名仅在本页显示，不展示路径、许可信息或日志原文。</div>
        </div>
        <div className="pt-log-actions">
          <input type="file" accept=".prt,.PRT" hidden aria-label="选择 PRT 日志" ref={picker} onChange={open} />
          {(data || percent != null) && <button type="button" onClick={reset}>{percent == null ? "清空" : "取消读取"}</button>}
          <button type="button" className="pt-log-open" onClick={() => picker.current.click()}>
            {data || error || percent != null ? "重新选择日志" : "选择本地日志"}
          </button>
        </div>
      </div>
      {percent != null && <p role="status">正在核对报告与诊断计数 · {percent}%</p>}
      {error && <div role="alert" className="pt-log-state pt-log-failed">{error}。请核对格式并重新选择。</div>}
      {data ? <LogResult data={data} link={{summary, chooseSummary, sameName: !!summary && selectedStem.current === summary.name.toUpperCase()}} /> : percent == null && <div className="pt-log-guide">
        <strong>选择一份完整的 ECLIPSE 100 或 300 计算日志</strong>
        <p>核对末尾计数表、结束标志和强制接受步。可检查报告、时间步及已识别的井控消息。E300 还可查看迭代、收敛及无法流动关井等记录。</p>
        <div className="pt-log-note">支持已验证的 E100、E300 2022.2 英文 PRT 布局，单个文件最多 512 MiB。请在日志写完后选择。其他版式不作成功判定。</div>
      </div>}
    </section>
  );
}
