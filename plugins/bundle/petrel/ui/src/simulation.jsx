import {CaseChecks} from "./receipts.jsx";
import {Chart} from "./CaseChart.jsx";
import {checkedReader,curveKey,inspectProject,selectCurve} from "./caseData.js";
import {readSummary} from "./eclSummary.js";
import {SimulationLog} from "./SimulationLog.jsx";
import {SimulationSlices} from "./SimulationSlices.jsx";
import css from "./simulation.css";

const React=window.QwenPaw.host.React;
const {useEffect,useRef,useState,useMemo}=React;
const pages=[["ocean","Petrel 方案"],["local","本机摘要"],["slice","动态场切片"],["log","计算日志"]];
const hints={
  RESULTS_NOT_LOADED:"当前方案没有已加载的汇总曲线。请在 Petrel 核实需要的结果或改读本机文件。空间结果可能单独存在。",
  SERIES_NOT_UNIQUE:"请在 Petrel 区分同名结果，刷新目录后再选。",
  PROJECT_MISMATCH:"当前工程已变化，请先重新检测连接。",
  PROJECT_REQUIRED:"请先选择实例并打开工程。",
  NO_CASE_RUNNER:"请检查模拟模块和方案定义。已存的本机结果可离线查看。",
  BRIDGE_IO:"确认 Petrel 没有阻塞对话框，再重读当前目标。",
  SUMMARY_TOO_LARGE:"结果目录超过桥接读取上限。请缩小所选范围或直接读本机摘要。",
  SUMMARY_UNAVAILABLE:"该版本暂时无法提供这组曲线。可用本机摘要读取同名文件。",
};
function Problem({problem,busy}){
  if(!problem)return null;
  const {target,error,retry}=problem;
  return <div className="sim-error" role="alert">
    <b>{target} · {error.code||"READ_FAILED"}</b>
    <div>{error.message}</div>
    {hints[error.code]&&<p>{hints[error.code]}</p>}
    {retry&&<button className="pt-button" disabled={busy} onClick={retry}>仅重试此次读取</button>}
  </div>;
}
function useReading(active){
  const ref=useRef(null);
  const [state,set]=useState(""),[problem,fail]=useState(null);
  function abort(){ref.current?.abort();ref.current=null;set("")}
  useEffect(()=>{
    if(!active)abort();
    return ()=>{ref.current?.abort();ref.current=null};
  },[active]);
  function task(target,work){
    if(ref.current||!active)return;
    const controller=new AbortController(),signal=controller.signal;
    ref.current=controller;fail(null);set(target);
    const progress=(n,total)=>{
      if(!signal.aborted)set(target+" · "+n.toLocaleString("en-US")+" / "+total.toLocaleString("en-US"));
    };
    Promise.resolve().then(()=>work(signal,progress)).catch(error=>{
      if(!signal.aborted)fail({target,error,retry:["PROJECT_READ_PAUSED","SERIES_INCOMPATIBLE","SERIES_LIMIT","ECL_SOURCE","ECL_GAP","ECL_AMBIGUOUS","ECL_LIMIT"].includes(error?.code)?null:()=>task(target,work)});
    }).finally(()=>{
      if(ref.current===controller){ref.current=null;set("")}
    });
  }
  return {task,busy:!!state,clear:()=>fail(null),message:<>
    {state&&<div className="sim-row sim-working" role="status">{state}<button onClick={abort}>停止读取</button></div>}
    <Problem problem={problem} busy={!!state}/>
  </>};
}

const norm=value=>String(value??"").trim().toLowerCase().replace(/\s+/g," ");
function Directory({catalog,load,busy,compare}){
  const [query,search]=useState(""),[cat,filter]=useState(""),[selection,pick]=useState(null),[size,more]=useState(65);
  const {options,all}=useMemo(()=>{
    const cats=new Set();
    const all=catalog.rows.map(r=>{
      if(r.category)cats.add(r.category);
      return {row:r,match:norm([r.metric,r.name,r.category,r.label,r.code,r.search].join(" "))};
    });
    return {all,options:Array.from(cats).sort((a,b)=>a===b?0:a==="Field"?-1:b==="Field"?1:a.localeCompare(b))};
  },[catalog]);
  const tokens=query.trim().split(/\s+/).map(norm);
  const exactCodes=new Set(all.map(x=>norm(x.row.code)).filter(Boolean));
  // A keyword is an identifier. "FPR" must never match "number of pressure iterations".
  const gasCode=k=>/^[wfg]w?g[pi][rt]$/.test(k);
  const exactGas = k => (catalog.modern||catalog.simulator===300||catalog.simulator===100)&&gasCode(k);
  const missingGas=tokens.find(k=>exactGas(k)&&!exactCodes.has(k));
  const hits=all.filter(({row,match})=>(!cat||row.category===cat)&&
    tokens.every(k=>exactCodes.has(k)||exactGas(k)?norm(row.code)===k:match.includes(k))).map(x=>x.row);
  if(query.trim())hits.sort((a,b)=>Number(norm(b.metric)===norm(query))-Number(norm(a.metric)===norm(query)));
  const chosen=hits.find(r=>r.id===selection)||hits.find(r=>!r.disabled);
  const prefer=next=>{more(65);pick(null);return next};
  return <div className="sim-directory">
    <div className="sim-row sim-title"><strong>结果目录</strong><span>{hits.length} 项 · {catalog.vectors} 个原始向量</span></div>
    <div className="sim-filters">
      <input type="search" aria-label="搜索结果指标" placeholder="压力、FGPT、井名…" value={query} onChange={e=>search(prefer(e.target.value))}/>
      <select aria-label="指标分类" value={cat} onChange={e=>filter(prefer(e.target.value))}>
        <option value="">全部分类</option>
        {options.map(o=><option key={o} value={o}>{o==="Field"?"全场 · Field":o}</option>)}
      </select>
    </div>
    <div className="sim-items pt-scroll" aria-label="结果向量">
      {hits.slice(0,size).map(r=>
        <button key={r.id} title={r.disabled||[r.metric,r.name,r.category,r.unit].filter(Boolean).join(" · ")}
          disabled={!!r.disabled||busy} aria-pressed={chosen===r} className={chosen===r?"current":""} onClick={()=>pick(r.id)}>
          <span><strong>{r.label}</strong> {r.code&&<small>{r.code}</small>}
            <span>{r.disabled||[r.category,r.column&&"第 "+r.column+" 列",r.unit].filter(Boolean).join(" · ")}</span>
          </span>
          <span>{r.count===null?"按需读取":r.count.toLocaleString("en-US")}</span>
        </button>)}
      {hits.length>size&&<button onClick={()=>more(size+100)}>再显示 {Math.min(100,hits.length-size)} 项</button>}
      {!hits.length&&(missingGas
        ? <p className="sim-hint">{catalog.modern?"当前结果目录":"本机摘要"}中没有 {missingGas.toUpperCase()} 列。请核对 SUMMARY 的输出项。气量与湿气量的定义不同，请勿用相似代码代替。</p>
        : <p className="sim-note">没有匹配的结果。请调整指标或分类，核实输出请求中是否包含所需曲线。</p>)}
    </div>
    {chosen&&<div className="sim-picked">
      <p>{chosen.code&&chosen.code+" · "}{chosen.metric} / {chosen.category}</p>
      <div className="sim-row"><button className="pt-primary" disabled={busy} onClick={()=>load(chosen,false)}>查看曲线</button>
        <button className="pt-button" disabled={busy||!compare} onClick={()=>load(chosen,true)}>加入对比</button></div>
    </div>}
  </div>;
}

function Inspection({status}){
  const flags=[["模拟器",status.simulator_available?"可用":"未就绪"],
    ["任务",status.running?"运行中":"未运行"],["汇总状态",status.results_loaded?"报告已加载":"未加载"],
    ["导出能力",status.can_export?"有":"无"],["提交能力",status.can_run?"有":"无"]];
  return <div className="sim-status">
    <div className="sim-row">{flags.map(([label,value])=><span key={label}>{label} · {value}</span>)}</div>
    <CaseChecks value={status}/>
    <p>状态来自当前方案。能提交或导出仍需核对数据、路径、控制条件和许可。运行完成须另查求解日志与本次输出。</p>
  </div>;
}

function Welcome({native}){
  return <div className="sim-intro">
    <span className="sim-label">{native?"OCEAN":"ECLIPSE"}　/　{native?"只读查询":"本机读取"}</span>
    <h2>{native?"从当前工程查看模拟结果":"将摘要曲线留在本机"}</h2>
    <p>{native?"读取目录后选择一个方案，检查模拟状态与可用指标。此页不会提交、导出或载入 Petrel 方案。":"选择一个算例的目录，或选中同名的 .SMSPEC 与 .UNSMRY 或连续 .S 分片。只读取所选摘要，文件不会上传。"}</p>
    <ol>
      <li><b>选择方案与指标</b><span>按井名、指标或分类查找结果。</span></li>
      <li><b>核对时间与单位</b><span>每条曲线保留自己的时刻和零值，最多同时对比三条。</span></li>
      <li><b>检查异常与原值</b><span>日期筛选后查看逐点数据，可导出原值和换算值。</span></li>
    </ol>
  </div>;
}
function Results({curves,make,busy,append,native}){
  return <section className="pt-pane pt-scroll sim-details">
    {curves.length?<Chart curves={curves} busy={busy} append={append}
      key={curveKey(curves[0])} remove={c=>make(curves.filter(v=>v!==c))}/>:<Welcome native={native}/>}
  </section>;
}

function Live({active,project,projectInfo,pid,api,agent,append}){
  const [cases,list]=useState(null),[selected,pick]=useState("");
  const [status,inspect]=useState(null),[catalog,update]=useState(null),[curves,make]=useState([]);
  const {task,busy,message,clear}=useReading(active);
  const [paused,hold]=useState(false),[reviewed,record]=useState(undefined);
  const dirty=reviewed!==undefined?reviewed:typeof projectInfo?.dirty==="boolean"?projectInfo.dirty:null;
  function readerFor(signal){
    return checkedReader(api,agent,project,pid,dirty,signal,()=>{
      hold(true);record(undefined);list(null);pick("");inspect(null);update(null);make([]);suggest([]);enter("");
    });
  }
  function review(){
    task("仅复查工程状态",async signal=>{
      const next=await inspectProject(api,agent,project,pid,signal);
      if(!signal.aborted){record(next);hold(false)}
    });
  }
  const current=cases?.find(c=>c.id===selected);
  const [well,enter]=useState(""),[wells,suggest]=useState([]);
  function reset(){clear();update(null);inspect(null);enter("");suggest([])}
  function refresh(){
    reset();list(null);pick("");make([]);
    task("读取方案目录",async signal=>{
      const result=await readerFor(signal).cases();
      if(!signal.aborted){list(result);pick(result[0]?.id||"")}
    });
  }
  function check(name=""){
    clear();update(null);
    if(!name){enter("");suggest([])}
    task("检查 "+current.name+(name?" · "+name:""),async signal=>{
      const reader=readerFor(signal);
      const next=await reader.status(current);
      if(signal.aborted)return;
      inspect(next);
      if(next.results_loaded&&!next.running){
        const index=await reader.directoryFor(current,name);
        if(!signal.aborted){update(index);if(!name)suggest(index.wells)}
      }
    });
  }
  function load(row,compare){
    task(current.name+" · "+row.metric+" / "+row.category,async(signal,progress)=>{
      if(compare&&curves.length&&curves[0].metric!==row.metric)
        throw Object.assign(new Error("所选指标和图中的指标不同。请改选同一指标，或点击查看曲线单独查看。"),{code:"SERIES_INCOMPATIBLE"});
      const reader=readerFor(signal);
      const before=await reader.status(current);
      if(before.running||!before.results_loaded){
        inspect(before);update(null);
        throw new Error("方案已开始运行或汇总数据未加载。请检查方案后再读。");
      }
      const curve=await reader.series(current,row,progress);
      const after=await reader.status(current);
      if(after.running||!after.results_loaded){
        inspect(after);update(null);
        throw new Error("读取期间方案状态发生变化，未合并本次结果。请重新检查方案。");
      }
      if(!signal.aborted)make(selectCurve(curves,curve,compare));
    });
  }
  return <div className="sim-layout">
    <aside className="pt-pane pt-scroll sim-browser">
      <div className="sim-row sim-title"><h3>工程方案</h3><button className="pt-button" disabled={!project||busy||paused} onClick={refresh}>{cases?"刷新方案目录":"读取方案目录"}</button></div>
      {!project?<p>请在顶部选择 Petrel 实例并检测连接，也可直接查看本机文件。</p>:<>
        <p className="sim-note">{projectInfo.name}</p>
        {paused?<div className="sim-hint"><p>当前已暂停。建议检查 Petrel 现场或改用本机摘要。复查只查询工程状态，不会继续之前的请求。</p>
          <button className="pt-button" onClick={review} disabled={busy}>仅复查工程状态</button></div>:<>
          <p className={dirty===false?"sim-note":"sim-hint"}>{reviewed!==undefined?"已复查 · ":""}{dirty===null?"未提供工程修改标记":dirty?"工程有未保存状态":"未发现未保存状态"}</p>
          <p className="sim-note">读取前和每批回执后核对工程状态。只读查询无法阻止宿主刷新或保存。保护原件时建议使用本机摘要副本。</p>
        </>}
      </>}
      {cases&&(!cases.length?<p>工程中没有可查询的方案。</p>:<>
        <label>模拟方案<select aria-label="模拟方案" value={selected} disabled={busy} onChange={e=>{pick(e.target.value);reset()}}>
          {cases.map(c=><option value={c.id} key={c.id}>{c.name}{cases.some(v=>v.id!==c.id&&v.name===c.name)?" · "+c.id.slice(-8):""}</option>)}
        </select></label>
        <button className="pt-primary" disabled={busy||!current} onClick={()=>check()}>{status?"复查当前方案":"检查状态与结果"}</button>
      </>)}
      {status&&<Inspection status={status}/>}
      {status&&!status.results_loaded&&<p className="sim-hint">{hints.RESULTS_NOT_LOADED}</p>}
      {status?.running&&<p className="sim-hint">方案正在运行。为避免混用旧结果和新时点，待运行结束后再复查。</p>}
      {status&&!status.running&&status.results_loaded&&(catalog?.modern||wells.length>0)&&<div className="sim-scope">
        <label>单井目录 · 精确井名
          <input list="sim-well-choices" aria-label="单井精确名称" value={well} disabled={busy} onChange={e=>{clear();enter(e.target.value)}}/>
        </label>
        <datalist id="sim-well-choices">{wells.map(w=><option key={w} value={w}/>)}</datalist>
        <div className="sim-row"><button className="pt-button" disabled={busy||!well.trim()} onClick={()=>check(well.trim())}>查此井</button>
          <button disabled={busy} onClick={()=>check()}>全场目录</button></div>
        {catalog?.more&&<p className="sim-note">仅提示部分井名，可输入完整井名。</p>}
        {catalog&&<p className="sim-note">当前目录 · {catalog.well||"全场"}</p>}
      </div>}
      {message}
      {catalog&&(!catalog.rows.length?<p className="sim-hint">已加载标记没有对应的汇总向量。请核实 SUMMARY 输出和桥接版本，或查看本机摘要。</p>:
        <Directory {...{catalog,load,busy}} compare={curves.length>0}/>)}
    </aside>
    <Results {...{curves,make,busy,append}} native/>
  </div>;
}

function Local({active,current,select}){
  const [list,setList]=useState([]),[curves,make]=useState([]);
  const {task,busy,message,clear}=useReading(active);
  const files=useRef(null),folder=useRef(null);
  function add(e){
    const input=Array.from(e.target.files||[]);e.target.value="";
    if(!input.length||busy)return;
    task("读取本机摘要",async(signal,progress)=>{
      const next=await readSummary(input,{signal,progress});
      if(signal.aborted)return;
      if(list.some(s=>s.name.toUpperCase()===next.name.toUpperCase()))
        throw new Error("已打开同名结果。请先移除旧结果，再重新选择。");
      setList([...list,next]);select(next);
    });
  }
  function close(){
    clear();const remaining=list.filter(v=>v!==current);
    make(curves.filter(v=>v.caseId!==current.id));setList(remaining);select(remaining[0]||null);
  }
  function load(row,compare){
    task("读取 "+row.code+" · "+row.category,async signal=>{
      if(!signal.aborted)make(selectCurve(curves,current.curve(row),compare));
    });
  }
  return <div className="sim-layout">
    <aside className="pt-pane pt-scroll sim-browser">
      <h3>本机算例</h3>
      <p className="sim-note">选择同名 .SMSPEC 和连续 .S 分片或 .UNSMRY，最多打开三个算例。仅在本页内存中读取，支持非格式化二进制摘要。</p>
      <div className="sim-row">
        <input hidden aria-label="本机摘要文件" type="file" multiple ref={files} onChange={add}/>
        <input hidden aria-label="本机算例文件夹" type="file" multiple webkitdirectory="" ref={folder} onChange={add}/>
        <button className="pt-primary" disabled={busy||list.length>=3} onClick={()=>folder.current.click()}>选择算例目录</button>
        <button className="pt-button" disabled={busy||list.length>=3} onClick={()=>files.current.click()}>选择文件</button>
      </div>
      {message}
      {current&&<>
        <div className="sim-row">
          <select aria-label="本机算例" value={current.id} disabled={busy} onChange={e=>{clear();select(list.find(v=>v.id===e.target.value))}}>
            {list.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="pt-button" disabled={busy} onClick={close}>移除</button>
        </div>
        <div className="sim-status">
          <div className="sim-row">
            {current.simulator&&<span>模拟器代码 {current.simulator}</span>}
            <span>{current.loadedReports} 组报告</span>
            <span>{current.points.toLocaleString("en-US")} 个时点</span>
          </div>
          <p>{current.first.slice(0,10)} 至 {current.end.slice(0,10)}</p>
          {current.warnings.map(msg=><p key={msg} className="sim-hint">{msg}</p>)}
        </div>
        <Directory {...{load,busy}} key={current.id} catalog={current} compare={curves.length>0}/>
      </>}
    </aside>
    <Results {...{curves,make,busy}} native={false}/>
  </div>;
}

export function Simulation({active,api,agent,project,projectInfo,append,pid}){
  const [page,choose]=useState("ocean");
  const [summary,selectSummary]=useState(null);
  return <div className="pt-sim" hidden={!active}>
    <style>{css}</style>
    <div className="sim-head sim-row">
      <div className="sim-row" role="group" aria-label="结果来源">
        {pages.map(([key,label])=><button key={key} className={page===key?"current":""}
          aria-pressed={page===key} onClick={()=>choose(key)}>{label}</button>)}
      </div>
      <span>只读查看　·　不提交模拟，不写回工程</span>
    </div>
    <div hidden={page!=="ocean"} className="sim-page"><Live key={JSON.stringify([agent,pid,project])}
      active={active&&page==="ocean"} {...{api,agent,project,projectInfo,append,pid}}/></div>
    <div hidden={page!=="local"} className="sim-page"><Local active={active&&page==="local"} current={summary} select={selectSummary}/></div>
    <div hidden={page!=="log"} className="sim-page"><SimulationLog active={active&&page==="log"} summary={summary} chooseSummary={()=>choose("local")}/></div>
    <div hidden={page!=="slice"} className="sim-page"><SimulationSlices active={active&&page==="slice"}/></div>
  </div>;
}
