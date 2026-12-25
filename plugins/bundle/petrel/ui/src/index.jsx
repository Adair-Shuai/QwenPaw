import {OperationLibrary} from "./operationLibrary.jsx";
import {CommandNotice,commandProbe,probePrompt,useCommandHolds} from "./commandSafety.jsx";
import {Simulation} from "./simulation.jsx";
import {conflict,parseDraft,readDrafts,sameDraft,unfinished,writeDraft} from "./drafts.js";
import {changedParams,handoffs,insertSection,section} from "./sections.js";
import {ScopedEdit} from "./scopedEdit.jsx";
import {PetrelAgent,CaseHint} from "./petrelAgent.jsx";
import {SectionTools,Selection,Trials} from "./sections.jsx";
import css from "./style.css";
import {Breakpoint, Debugger, StageResult, localOnly, useDebugger} from "./debugger.jsx";
import {ProjectResult, outcome} from "./receipts.jsx";
import {groupCheck,groupLabel,guardedWrite,priorCheck,topsNote,transferLabel} from "./transfer.jsx";
import {logsNote} from "./logs.jsx";
import {faultsNote} from "./faults.jsx";
import {AppendHandoff,checkedPlan,generatedTail} from "./handoff.jsx";
import {discover,InstancePicker,pidError,releaseBindings} from "./instances.jsx";
import {GeologyPanel, SamplingInput, geologyNames, geologyLabels, geologyGroups} from "./geology.jsx";
import {lastModel, readModelHash} from "./runTarget.js";
import {WorkflowLibrary} from "./library.jsx";
import {ExperiencePanel, StepLessons, useExperience} from "./experience.jsx";
import {direct, nativeNode, nodeTitle, nodeDetail, checkNative, NativeForm, WorkflowBinding} from "./native.jsx";
const QP = window.QwenPaw, host = QP.host, React = host.React;
const {useState, useEffect, useRef} = React;
const names = {
 ...geologyNames,
 "bridge.info":"检查连接","project.info":"读取工程信息","wells.list":"井筒目录","wells.logs":"测井曲线",
 "surfaces.plane":"创建规则面","surfaces.area":"计算构造面面积","surfaces.list":"构造面目录",
 "grids.list":"角点网格目录","grids.describe":"网格属性与层位","properties.stats":"连续属性统计",
 "properties.derive":"派生连续属性","seismic.list":"地震体目录","polylines.list":"折线目录",
 "cases.list":"模拟方案目录","cases.status":"模拟状态","cases.run":"提交模拟","cases.export":"导出模拟方案",
 "cases.results":"模拟结果目录","cases.series":"读取结果曲线","steps.list":"原生步骤目录",
 "steps.describe":"查看步骤参数","steps.validate":"校验步骤参数","steps.run":"执行原生步骤",
 "commands.list":"命令目录","commands.check":"检查命令","commands.invoke":"执行命令",
 "workflows.list":"原生工作流目录","workflows.describe":"检查原生工作流","workflows.run":"执行原生工作流"
};
const labels={...geologyLabels,name:"对象名称",nx:"I 向节点数",ny:"J 向节点数",x0:"起点 X",y0:"起点 Y",z0:"起点标高 Z",
  dx:"I 向间距",dy:"J 向间距",dz_di:"I 向标高增量",dz_dj:"J 向标高增量",in_3d:"面积类型",limit:"每页数量",offset:"偏移量",
  surface_id:"构造面 ID",property_id:"属性 ID",grid_id:"网格 ID",well_id:"井筒 ID",case_id:"模拟方案 ID",
  workflow_id:"原生工作流 ID",command_id:"命令 ID",object_id:"对象 ID",scale:"乘数",max_cells:"采样上限",full_stats:"统计整条曲线",
  bindings:"工作流变量 · JSON",parameters:"步骤参数 · JSON",step:"原生步骤",metric:"指标",category:"分类"};
const groups=[
 ["构造面与属性",["surfaces.plane","surfaces.area","properties.derive","properties.stats"]],
 ...geologyGroups,
 ["工程对象",["project.info","wells.list","wells.logs","grids.list","grids.describe","surfaces.list","seismic.list","polylines.list"]],
 ["数值模拟",["cases.list","cases.status","cases.export","cases.run","cases.results","cases.series"]],
 ["原生步骤与工作流",["steps.list","steps.describe","steps.validate","steps.run","workflows.list","workflows.describe","workflows.run"]],
 ["宿主与命令",["bridge.info","commands.list","commands.check","commands.invoke"]]
];
const output={surfaces:"surface_id",properties:"property_id",grids:"grid_id",cases:"case_id",workflows:"workflow_id"};
const emits=["surfaces.plane","surfaces.area","properties.derive","properties.stats","grids.describe","cases.status","cases.run","cases.export","workflows.describe","workflows.run"];
const icons={
 trash:"M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
 layers:"M2 8 12 3 22 8 12 13Z M2 12l10 5 10-5 M2 16l10 5 10-5",
 add:"M12 5v14 M5 12h14", x:"m6 6 12 12 M18 6 6 18", up:"m6 15 6-6 6 6",down:"m6 9 6 6 6-6",
 folder:"M3 6h7l2 2h9v12H3z M3 11h18",refresh:"M20 10a8 8 0 1 0-1 7 M20 4v6h-6",
 run:"M7 4 20 12 7 20Z",check:"m4 12 5 5L20 6",book:"M9 5H4v14h5 M15 5h5v14h-5 M14 8l-4 8",
 ai:"M12 3l2.5 7L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2Z M20 1v5m-2.5-2.5h5",
 save:"M4 3h13l4 4v14H4Z M8 3v7h8V3 M8 21v-7h9v7",search:"M17 17l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
 link:"M10 13a5 5 0 0 0 7 0l3-3a5 5 0 1 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2"
};
function Icon({name="layers",size=16}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]}/></svg>}
function copy(x){return JSON.parse(JSON.stringify(x))}
async function request(path,agent,body,signal,pid){
 const token=host.getApiToken?.();
 const res=await fetch(host.getApiUrl("/petrel/"+path),{method:body?"POST":"GET",cache:"no-store",signal,
 headers:{"X-Agent-Id":agent,"X-Petrel-Studio":"1",...(pid?{"X-Petrel-Pid":String(pid)}:{}),...(body?{"Content-Type":"application/json"}:{}),...(token?{Authorization:"Bearer "+token}:{})},
 body:body?JSON.stringify(body):undefined});
 if(res.status===400||res.status===409){
  const data=await res.json().catch(()=>null),error=data?.detail||data?.error;
  if(pidError(error))return {ok:false,error:{...error,submitted:false}}
 }
 if(!res.ok)throw Error("请求失败（HTTP "+res.status+"），请检查插件和当前专家的状态。");
 if(path==="model/resqml"&&res.headers.get("Content-Type")?.split(";")[0]==="application/zip")return res;
 return res.json()
}
function issue(e){
 return [e.message, e.missing?.length?"待填 "+e.missing.map(x=>labels[x]||x).join("、"):"",
 ...Object.entries(e.errors||{}).map(([k,v])=>(labels[k]||k)+" "+v)].filter(Boolean).join(" · ")
}
const fail=e=>({ok:false,error:{message:e.message||"连接异常",code:"HTTP_ERROR"}});
function WellDecision({agent,api,params,clear}){
 const [rows,show]=useState(null),[error,fail]=useState(""),[pending,wait]=useState(false);
 const {well_units:binding,dataset,checkpoint}=params;
 if(!binding)return <small className="pt-muted">沿用统一口径。在已完成属性赋值的批次中，可打开「孔隙度单位试算 → 逐井试算与复用」。</small>;
 const verify=async()=>{
  wait(true);fail("");show(null);
  try{
   const reply=await api("model/units/inspect",agent,{dataset,run_id:checkpoint,well_units:binding});
   if(!reply.ok)throw Error(reply.error?.message||"未能核实逐井设置。");
   if(reply.result.run_id!==checkpoint||reply.result.dataset!==dataset)throw Error("核对的批次已变化，请重试。");
   show(reply.result.rows)
  }catch(e){fail(e.message)}finally{wait(false)}
 };
 return <div className="pt-decision">
  <small className="pt-muted">已为待核井单独指定口径。执行时核对原始曲线。</small>
  <div className="pt-row">
   <button className="pt-button" disabled={pending||!checkpoint} onClick={verify}>
    {pending?"正在核对…":error?"重新核对逐井设置":"核对逐井设置"}
   </button>
   <button className="pt-button" disabled={pending} onClick={clear}>清除逐井设置</button>
  </div>
  {!checkpoint&&<small className="pt-muted">要预览明细，请先指定本机起始批次。</small>}
  {error&&<small role="alert" className="pt-red">{error}</small>}
  {rows?.map(item=><small key={item.well} className="pt-muted">{item.well} · {({exclude:"隔离",percent:"按百分数",fraction:"按小数"})[item.policy]}</small>)}
 </div>
}
function Param({k,p,v,steps,idx,change,native,error,agent,tops,logs,faults,api}){
 const sources=steps.slice(0,idx).map((s,i)=>({...s,i})).filter(s=>emits.includes(s.op)&& (output[s.op.split(".")[0]]===k || (k==="object_id"&&!s.op.startsWith("workflows."))));
 const label=(steps[idx]?.op.startsWith("geology.")&&geologyLabels[k])||labels[k]||k;
 const props={"aria-label":label, value:v??"",onChange:e=>change(e.target.value)};
 let control;
 if(p.type==="bool")control=<select {...props} value={v===undefined?"":String(v)} onChange={e=>change(e.target.value===""?undefined:e.target.value==="true")}>{v===undefined&&<option value="">请选择</option>}<option value="false">{k==="in_3d"?"投影面积":"否"}</option><option value="true">{k==="in_3d"?"三维表面积":"是"}</option></select>;
 else if(k==="kind"&&["geology.import","geology.check"].includes(steps[idx]?.op))control=<select {...props}><option value="">请选择</option><option value="surfaces">层面、分层点与断层线</option><option value="wells">井轨迹</option><option value="grid">三维网格与属性</option>{(tops||v==="tops")&&<option value="tops" disabled={!tops}>井分层</option>}{(logs||v==="logs")&&<option value="logs" disabled={!logs}>测井曲线</option>}{(faults||v==="faults")&&<option value="faults" disabled={!faults}>原生断层解释</option>}</select>;
 else if(k==="ambiguous_pros")control=<select {...props} disabled={!!steps[idx]?.params?.well_units&&v==="exclude"}><option value="exclude">{steps[idx]?.params?.well_units?"按下方逐井设置":"隔离待核实井"}</option><option value="percent">按百分数解释</option><option value="fraction">按小数解释</option></select>;
 else if(k==="well_units")control=<WellDecision key={[agent,steps[idx].params.dataset,steps[idx].params.checkpoint,v].join("/")} api={api} agent={agent} params={steps[idx].params} clear={()=>change("")}/>;
 else if(k==="well_tolerance_m")control=<SamplingInput label={label} value={v} change={change}/>;
 else if(k==="estimator")control=<select {...props}><option value="idw">空间反距离加权</option><option value="well_mean">同侧等井权均值</option><option value="shrink_50">两者各占 50%</option></select>;
 else if(k==="expect")control=<select {...props}><option value="status">只查询状态</option><option value="ready">必须允许导入</option><option value="verified">必须回读一致</option></select>;
 else if(["top","base"].includes(k)&&steps[idx]?.op==="geology.surfaces")control=<select {...props}><option value="">请选择</option>{Array.from({length:7},(_,i)=><option key={i} value={"d"+(i+1)+"-1"}>D{i+1}-1</option>)}</select>;
 else if(k==="step")control=<select {...props}><option value="">选择步骤</option>{native.map(name=><option key={name}>{name}</option>)}</select>;
 else if(p.type==="dict")control=<textarea {...props} rows={5} value={typeof v==="string"?v:JSON.stringify(v??{},null,2)} onChange={e=>change(e.target.value)}/>;
 else if(sources.length)control=<><select {...props} value={v?.$id||""} onChange={e=>change(e.target.value?{$id:+e.target.value}:"")}>
 <option value="">手动填写 ID</option>{sources.map(s=><option key={s.i} value={s.i+1}>第 {s.i+1} 步 · {names[s.op]}</option>)}</select>
 {!v?.$id&&<input {...props} value={typeof v==="string"?v:""} aria-label="手动填写 ID" placeholder="输入对象 ID"/>}</>;
 else if(["int","float"].includes(p.type))control=<input {...props} type="number" min={p.minimum??undefined} max={p.maximum??undefined} step={p.type==="int"?1:"any"} onChange={e=>change(e.target.value===""?undefined:Number(e.target.value))}/>;
 else control=<input {...props} value={typeof v==="object"?"":v??""} placeholder="点击填写"/>;
 return <div className={"pt-field "+(p.type==="str"||p.type==="dict"||p.type==="bool"||k==="well_tolerance_m"?"pt-full":"")}>
 <label title={p.description}>{label}{p.required&&<em> *</em>}</label>{control}
 {error&&<small className="pt-red">{error}</small>}
 </div>
}
function DatasetBinding({agent,api,selected,steps,bind,change}){
 const [options,list]=useState(null),[pending,setPending]=useState(false),[message,warn]=useState(""),[choice,setChoice]=useState(selected.params.dataset||"");
 const all=steps.every(localOnly);
 const source=options?.find(d=>d.dataset===choice);
 const current=options?.find(d=>d.dataset===selected.params.dataset);
 async function lookup(){
  setPending(true);warn("");
  try{
   const data=await api("datasets",agent);
   if(!data.ok)throw Error(data.error.message);
   list(data.result);
   if(!data.result.some(d=>d.dataset===choice))setChoice(data.result[0]?.dataset||"")
  }catch(e){warn(e.message)}finally{setPending(false)}
 }
 return <div className="pt-binding">
  <button className="pt-button" disabled={pending} onClick={lookup}>{pending?"正在读取…":options?"刷新资料列表":"从资料库选择"}</button>
  {message&&<p className="pt-red" role="alert">{message}</p>}
  {options?.length===0&&<p className="pt-muted">请在「地质建模」页登记本机资料目录。</p>}
  {!!options?.length&&<>
   <select aria-label="选择已登记资料" value={choice} onChange={e=>setChoice(e.target.value)}>
    {options.map(d=><option value={d.dataset} key={d.dataset}>{d.name} · {d.dataset.slice(-6)}</option>)}
   </select>
   {source&&<><p className="pt-muted">{source.path} · {source.profile.wells} 口井</p>
    <div className="pt-row"><button className="pt-button" onClick={()=>bind(source,false)}>用于当前步骤</button>
     {all&&steps.length>1&&<button className="pt-button" onClick={()=>bind(source,true)}>用于全部步骤</button>}</div>
   </>}
   {current&&selected.op!=="geology.wells"&&current.runs?.length>0&&<>
    <label>单步或区间的起始批次</label>
    <select aria-label="选择起始批次" value={selected.params.checkpoint||""} onChange={e=>change("checkpoint",e.target.value)}>
     <option value="">最近批次</option>
     {selected.params.checkpoint&&!current.runs.some(r=>r.run_id===selected.params.checkpoint)&&<option value={selected.params.checkpoint}>已指定 · {selected.params.checkpoint}</option>}
     {current.runs.map(r=><option key={r.run_id} value={r.run_id}>{r.run_id.slice(0,8)} · {geologyNames["geology."+r.stage]} · {new Date(r.updated).toLocaleString()}</option>)}
    </select>
   </>}
  </>}
 </div>
}
function Editor({selected,steps,idx,change,schema,error,runSingle,remove,convert,readPage,project,agent,api,bind,restriction,checkGroup,lessons,caseHint,requiresWorkflow,commandReview}){
 if(!selected)return <aside className="pt-pane pt-inspector"><b>操作参数</b><p className="pt-muted">从组件库添加一项操作。</p></aside>;
 const spec=schema.operations[selected.op];
 const step=selected.params.step;
 const args=selected.params.parameters;
 const typed=direct(step)&&["steps.run","steps.validate"].includes(selected.op)&&args&&typeof args==="object"&&!Array.isArray(args);
 const query=selected.op==="steps.describe"&&schema.native_steps.includes(step);
 const gate=groupCheck(steps,idx+1);
 const fields=Object.entries(spec.fields).filter(([k])=>k!=="project"&&!(selected.nativeStep&&k==="workflow_id")&&!typed);
 return <aside className="pt-pane pt-inspector">
 <div className="pt-panehead"><b>操作参数</b><span>第 {idx+1} 步</span></div>
 <div className="pt-scroll"><h3>{nodeTitle(selected,names)}</h3>
 {!selected.nativeStep&&<p className="pt-muted">{spec.description}</p>}
 {selected.op.startsWith("commands.")&&<CommandNotice {...{row:selected,error,agent,api,project}} {...commandReview}/>}
 {localOnly(selected)&&<DatasetBinding {...{agent,api,selected,steps,bind,change}}/>}
 {selected.nativeStep&&<WorkflowBinding key={project+"-"+selected.nativeStep} step={selected.nativeStep} id={selected.params.workflow_id} {...{change,readPage,project,error}}/>}
 {typed?<NativeForm step={step} values={args} previous={steps.slice(0,idx)} {...{change,error,names}}/>:
 <div className="pt-fields">{fields.map(([k,p])=><Param key={k} {...{k,p,steps,idx,agent,api}} tops={schema.capabilities?.tops} logs={schema.capabilities?.logs} faults={schema.capabilities?.faults} native={schema.native_steps} change={v=>change(k,v)} v={selected.params[k]??(k==="estimator"?spec.values?.[k]:undefined)}
 error={error?.errors?.[k]||(error?.missing?.includes(k)?"必填参数":null)}/>)}</div>}
 {selected.op==="cases.series"&&selected.params.full_stats&&<p className="pt-tip">逐页读取至多 60,000 点，仅返回统计。每页数量请保留默认 50，偏移量保留 0。数值单位请对照原结果核实。</p>}
 {query&&<div className="pt-convert"><p className="pt-muted">{requiresWorkflow?"当前宿主不支持直接传参，请绑定已保存的原生工作流。":"当前节点只查询参数。转换后仍需单独提交确认。"}</p>
 <button className="pt-button" onClick={convert}>{direct(step)&&!requiresWorkflow?"改为执行节点":"改为工作流节点"}</button></div>}
 {!typed&&!fields.length&&<p className="pt-muted">此操作无需额外参数。</p>}
 {selected.params.kind==="tops"&&<p className="pt-muted">{topsNote}</p>}
 {selected.params.kind==="logs"&&<p className="pt-muted">{logsNote}</p>}
 {selected.params.kind==="faults"&&<p className="pt-muted">{faultsNote}</p>}
 {restriction&&<p className="pt-tip" role="status">{restriction}</p>}
 {!guardedWrite(selected)&&gate&&<button className="pt-button" onClick={checkGroup}>前往第 {gate.index} 步核对</button>}
 {guardedWrite(selected)&&schema.capabilities?.[selected.params.kind]&&<button className="pt-button" onClick={checkGroup}>
   {priorCheck(steps,idx+1)?"前往核对本组":"添加"+groupLabel(selected.params.kind)+"预检步骤"}</button>}
 {spec.requires_confirmation&&<div className="pt-tip">实际执行会修改工程、文件或任务状态，需要在 Petrel 确认。</div>}
  <StepLessons state={lessons} op={selected.op} names={names}/>
  {caseHint}
 </div>
 <div className="pt-row pt-end"><button onClick={remove} className="pt-red">移除</button>
 <button className="pt-button" onClick={runSingle}>校验本步</button></div></aside>
}
function Geometry({plane}){
 const d=plane?.params;
 if(!d || !d.nx || !d.ny || !d.dx || !d.dy)return null;
 const ni=d.nx-1,nj=d.ny-1;
 const scale=Math.max(1,Math.abs(d.dx*ni),Math.abs(d.dy*nj));
 const point=(i,j)=>[110+(i-.5)*78-(j-.5)*96,52+(i-.5)*33+(j-.5)*23-Math.max(-16,Math.min(16,((i-.5)*ni*(d.dz_di||0)+(j-.5)*nj*(d.dz_dj||0))*65/scale))].join(",");
 const lines=n=>Array.from({length:Math.min(18,Math.max(1,Math.ceil(n)))+1},(_,i)=>i/Math.min(18,Math.max(1,Math.ceil(n))));
 return <div className="pt-geometry"><svg viewBox="0 0 220 103" role="img" aria-label="规则面示意图">
 <polygon fill="#d5f4ed" stroke="#229884" points={[point(0,0),point(1,0),point(1,1),point(0,1)].join(" ")}/>
 {lines(ni).map(i=><polyline key={i} points={point(i,0)+" "+point(i,1)} stroke="#48b39e" strokeWidth=".8"/>)}
 {lines(nj).map(j=><polyline key={j} points={point(0,j)+" "+point(1,j)} stroke="#369e8d" strokeWidth=".8"/>)}
 <circle cx={point(0,0).split(",")[0]} cy={point(0,0).split(",")[1]} r="3.5" fill="#066659"/>
 </svg><div><strong>{d.nx} × {d.ny}</strong><div className="pt-muted">规则面示意 · {d.nx*d.ny} 个节点</div></div></div>
}


function Catalog({agent,api,initialQuery}) {
 const [q,setQ]=useState(initialQuery||"GetSurfaceArea"),[res,setRes]=useState(),[pending,set]=useState(false);
 const fetchPage=async(query,offset=0)=>{set(true);try{const x=await api("catalog?query="+encodeURIComponent(query)+"&offset="+offset,agent);setRes({...x,query})}catch(e){setRes(fail(e))}finally{set(false)}};
 useEffect(()=>{fetchPage(q)},[]);
 return <div className="pt-catalog pt-scroll"><h2>Ocean 公开接口</h2>
 <p className="pt-muted">读取本机安装目录的公开声明。检索不访问当前工程，声明不代表已授权执行。</p>
 <form className="pt-row" onSubmit={e=>{e.preventDefault();fetchPage(q)}}><input placeholder="类名、方法或参数类型" aria-label="检索接口" value={q} onChange={e=>setQ(e.target.value)}/><button className="pt-primary" disabled={pending}><Icon name="search"/>{pending?"正在检索":"检索"}</button></form>
 {res?.error&&<p className="pt-red">{issue(res.error)}</p>}
 {res?.ok&&<><div className="pt-totals">{[["程序集",Object.keys(res.result.assemblies).length],["公开类型",res.result.counts.Type],["方法",res.result.counts.Method],["属性",res.result.counts.Property]].map(([k,n])=><div key={k}><span>{k}</span><b>{n?.toLocaleString()}</b></div>)}</div>
 {!res.result.complete&&<p className="pt-red">有 {res.result.warning_count} 条声明未能完整读取。</p>}
 <div className="pt-panehead"><b>匹配 {res.result.total} 项</b><div className="pt-row">
 <button className="pt-button" disabled={pending||!res.result.offset} onClick={()=>fetchPage(res.query,Math.max(0,res.result.offset-30))}>上一页</button>
 <span>第 {res.result.offset/30+1} 页</span>
 <button className="pt-button" disabled={pending||!res.result.has_more} onClick={()=>fetchPage(res.query,res.result.offset+30)}>下一页</button></div></div>
 {res.result.items.map((it,i)=><div className="pt-api-hit" key={i}><span className="pt-chip">{it.kind}</span> <span className="pt-muted">{it.type}</span><code>{it.signature}</code></div>)}</>}
 </div>
}
function Receipt({report,changeIndex}){
 if(!report)return null;
 const {data,mode}=report,e=data.error;
 const geom=data.steps?.find(s=>s.result?.corners)?.result;
 return <div role="status" className={"pt-result "+(data.ok?"":"bad")}>
 <b>{data.ok?mode==="preview"?"离线试算完成 · 未写入工程":mode==="execute"?(data.steps?.every(localOnly)?"本机计算完成 · 未写入工程":"已收到 Petrel 回执"):"参数校验通过 · 未执行":"未完成 · "+(e?.code||"请求失败")}</b>
 {e&&<div>{e.index>0&&<button onClick={()=>changeIndex(e.index-1)}>定位第 {e.index} 步</button>} {issue(e)} {e.target&&<small>({e.target})</small>}</div>}
 {geom&&<div className="pt-resultgrid">{[["节点数",geom.sample_count],["投影面积",geom.projected_area],["三维面积",geom.surface_area]].map(([label,value])=><span key={label}>{label}<b>{+value.toFixed(4)}</b></span>)}</div>}
 {geom&&<small>面积单位为平方坐标单位</small>}
 {data.steps?.filter(s=>s.result?.summary||s.result?.transfer_status||s.result?.inventory_only||s.result?.marker_summary||s.result?.log_summary).map(s=><StageResult key={s.index} title={[names[s.op],groupLabel(s.result.kind)].filter(Boolean).join(" · ")} result={s.result}/>)}
 {mode==="execute"&&data.steps?.filter(s=>s.ok).map(s=><ProjectResult key={s.index} title={names[s.op]} op={s.op} result={s.result}/>)}
 {data.steps?.length>0&&<details><summary>查看 {data.steps.length} 步详情</summary><pre>{JSON.stringify(data.steps,null,2)}</pre></details>}
 </div>
}
function toSteps(rows,keepDrafts=false){
 return rows.map((r,i)=>{
 const params={...r.params};
 for(const k of ["parameters","bindings"]) if(typeof params[k]==="string"){
  try{params[k]=JSON.parse(params[k])}catch{
   if(!keepDrafts)throw Object.assign(Error("请检查第 "+(i+1)+" 步的 JSON 参数。"),{index:i+1})
  }
 }
 return {...r,params};
 })
}
function wireSteps(rows){
 return rows.map(({op,params})=>({op,params}))
}
function draftDoc(name,rows,keepDrafts=false){
 // Keep the transport schema identical to the chat tools. Workflow labels are
 // only editor annotations and are not interpreted by the executor.
 const workflowSteps={};
 rows.forEach((row,i)=>{if(row.nativeStep)workflowSteps[i+1]=row.nativeStep});
 const breakpoints=rows.flatMap((row,i)=>row.breakpoint?[i+1]:[]);
 return {name,steps:wireSteps(toSteps(rows,keepDrafts)),...(Object.keys(workflowSteps).length?{workflowSteps}:{}),...(breakpoints.length?{breakpoints}:{})}
}
function localDraft(name,rows,originKey){
 const withHandoff=rows.length>9,model=withHandoff?rows.slice(0,9):rows;
 return model.length&&model.every((s,i)=>s.op===geologyGroups[0][1][i])?
   {...draftDoc(name,model),withHandoff,originKey}:null
}
function exportText({name,steps,workflowSteps,breakpoints}){
 return JSON.stringify({name,steps,workflowSteps,breakpoints},null,2)
}
function download(doc){
 const url=URL.createObjectURL(new Blob([exportText(doc)],{type:"application/json"}));
 const a=document.createElement("a");a.href=url;a.download=(doc.name||"Petrel").replace(/[\\/:*?"<>|]/g,"_")+".json";
 a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function links(params){
 const fields=value=>{
  if(typeof value==="string"){try{value=JSON.parse(value)}catch{return []}}
  return value && typeof value==="object"&&!Array.isArray(value)?Object.values(value):[]
 };
 return [...new Set([...Object.values(params),...fields(params.parameters),...fields(params.bindings)]
  .filter(v=>v?.$id!==undefined).map(v=>Number.isInteger(v.$id)?v.$id:0))]
}
function hasDraftReference(value){
 // Valid bindings have already been parsed by toSteps. In an unfinished
 // object even an escaped "$id" may point at a different row after deletion.
 return typeof value==="string"&&value.replace(/\\u([\da-f]{4})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16))).includes("$id")
}
function reorder(rows,from,to,unbound=new Set(),insert=null){
 const next=rows.slice();const [moved]=insert?[insert]:next.splice(from,1); if(to!==null)next.splice(to,0,moved);
 function rebind(value,index){
  if(!value||typeof value!=="object")return value;
  if(Object.hasOwn(value,"$id")&&Number.isInteger(value.$id)&&Object.keys(value).length===1){
    const target=next.indexOf(rows[value.$id-1]);
    if(to===null&&value.$id===from+1)unbound.add(index);
    return {$id:target+1}
  }
  if(Array.isArray(value))return value.map(v=>rebind(v,index));
  return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,rebind(v,index)]))
 }
 return next.map((s,i)=>({...s,params:rebind(s.params,i)}))
}
function Studio({agent}){
 const experience=useExperience(agent,names),record=experience.record;
 const [target,setTarget]=useState(()=>readModelHash(window.location.hash));
 const [schema,setSchema]=useState(null),[conn,updateConn]=useState(null),[tab,setTab]=useState(target?"geology":"studio"),[busy,setBusy]=useState(""),
 [rows,setRows]=useState([]),[idx,select]=useState(0),[name,setName]=useState(""),[report,show]=useState(null),
 [notice,say]=useState(""),[intent,ask]=useState(""),[importText,paste]=useState(""),[dirty,mark]=useState(false),[saved,saveList]=useState([]);
 const key="petrel.studio.v1."+agent, lock=useRef(false),scroll=useRef(null),file=useRef(null);
 const [removed,setRemoved]=useState(null);
 const [appended,setAppended]=useState(null);
 const [libraryItem,setLibraryItem]=useState(null);
 const [catalogQuery,setCatalogQuery]=useState("");
 const [seenSimulation,openSimulation]=useState(false);
 const [profiles,remember]=useState({});
 const [panel,setPanel]=useState("form"),[range,setRange]=useState(null);
 const [folded,setFolded]=useState([]),[undo,setUndo]=useState(null);
 const [trial,setTrial]=useState(null);
 const [caseEpoch,bumpCases]=useState(0);
 const originKey=React.useMemo(()=>({}),[rows]);
 const setCases=React.useCallback(cases=>{
  if(Array.isArray(cases))setSchema(s=>s?{...s,case_hints:cases}:s)
 },[]);
 const grouped=React.useMemo(()=>handoffs(rows),[rows]);
 const [start,end]=range&&range[1]<=rows.length?range:[idx+1,idx+1];
 function inspect(i,extend=false){
  if(extend){setRange([Math.min(i,idx)+1,Math.max(i,idx)+1]);if(panel==="form")setPanel("section")}
  else if(panel==="form")setRange(null);
  select(i)
 }
 function reveal(n){setFolded(old=>old.some(k=>n>k&&n<=k+3)?old.filter(k=>n<=k||n>k+3):old)}
 const [instances,listInstances]=useState(null),[requesting,setRequesting]=useState(false);
 // Page-local routing only. No PID in the URL, drafts, storage or agent config.
 const pid=useRef(null),manual=useRef(false),inFlight=useRef(0),lost=useRef(null);
 const api=React.useCallback(async(path,expert,body,signal)=>{
  const target=pid.current;
  if(++inFlight.current===1)setRequesting(true);
  try{
   const reply=await request(path,expert,body,signal,target);
   if(["execute","debug","plan","edit","compose"].includes(path))bumpCases(n=>n+1);
   if(target&&target===pid.current&&pidError(reply?.error))lost.current(reply.error);
   return reply
  }finally{if(--inFlight.current===0)setRequesting(false)}
 },[]);
 async function job(id,fn){
 if(lock.current)return;lock.current=true;setBusy(id);say("");
 try{await fn()}catch(e){say(e.message||String(e))}
 finally{lock.current=false;setBusy("")}
 }
 const write=rows.some(r=>schema?.operations[r.op]?.requires_confirmation);
 const local=rows.length>0&&rows.every(localOnly);
 const hasBreakpoints=rows.some(r=>r.breakpoint);
 const canPreview=rows.length>0 && rows.every(s=>["surfaces.plane","surfaces.area"].includes(s.op));
 const selected=rows[idx],project=conn?.ok&&conn.result?.open&&conn.project||"";
 // Keep the debug session's binding during an outage, but use only a live
 // connection to enable host actions. An explicit project change invalidates it.
 const sessionProject=project||conn?.suspendedProject||"";
 const commandPid=instances?.pid||conn?.bridge?.pid;
 const {blockCommand,commandHold}=useCommandHolds(sessionProject,commandPid);
 function observeDirty(value){
  updateConn(old=>old?.ok&&old.project===project&&old.bridge?.pid===commandPid?
    {...old,result:{...old.result,dirty:value}}:old)
 }
 function setConn(next){
  const changed=["PROJECT_REQUIRED","PROJECT_MISMATCH"].includes(next?.error?.code);
  if(changed&&pid.current&&sessionProject)detach();
  const interrupted=!next?.ok&&!pidError(next?.error)&&!changed;
  updateConn(interrupted&&sessionProject?{...next,suspendedProject:sessionProject}:next)
 }
 const permission=conn?.result?.writable;
 function focus(index){
  reveal(index);
  select(index-1);
  requestAnimationFrame(()=>scroll.current?.querySelector(".selected")?.scrollIntoView({block:"nearest"}))
 }
 const projectName=(conn?.result?.name||"未命名工程")+(instances?.pid?" · PID "+instances.pid:"");
 const debug=useDebugger({agent,api,rows,idx,schema,project,sessionProject,permission,projectName,blockCommand,commandHold,
  bridge:conn?.bridge,projectInfo:conn?.result,job,say,show,focus,setConn,toSteps,wireSteps,links,record});
 const finished=lastModel(rows,report,debug.state);
 useEffect(()=>{
  const n=debug.state.active||debug.state.error?.index||debug.state.stop?.index||report?.data.error?.index;
  if(n)reveal(n)
 },[debug.state.active,debug.state.stop,debug.state.error,report]);
 function viewModel(next){
  setTarget(next);setTab("geology")
 }
 useEffect(()=>{
  const linked=()=>{
   const next=readModelHash(window.location.hash);
   if(next&&!lock.current)viewModel(next)
  };
  window.addEventListener("hashchange",linked);
  return ()=>window.removeEventListener("hashchange",linked)
 },[]);
 function commit(list,i,structuralAt,tail=false){
  if(structuralAt||list.length!==rows.length){setFolded([]);setRange(null)}
  debug.edit(list,structuralAt,tail);setRemoved(null);setAppended(null);setUndo(null);
  setRows(list);select(Math.max(0,Math.min(i,list.length-1)));show(null);mark(true);say("")
 }
 function applyChanges(before,after){
  const {next,first}=changedParams(rows,before,after);
  parseDraft(draftDoc(name,next,true),schema);
  commit(next,first-1);
  setUndo({rows,idx,after:next});focus(first);setTab("studio");
  say("已修改第 "+first+" 步起的参数，保留原断点和交接配置。未执行。")
 }
 function undoChange(){
  if(!undo||undo.after!==rows||busy)return;
  commit(undo.rows,undo.idx,undo.at);
  focus(undo.idx+1);say("已撤销草稿修改。已执行的计算和工程状态不会回滚。")
 }
 function takeSection(title){return draftDoc(title,section(toSteps(rows),start,end))}
 function insertPart(doc,at){
  const part=parseDraft(doc,schema).list;
  const next=insertSection(toSteps(rows),part,at);
  commit(next,at,at+1);
  setUndo({rows,idx,after:next,at:at+1});
  setRange([at+1,at+part.length]);focus(at+1);
  say("已插入 "+part.length+" 步并重排对象引用。请校验组合后的依赖及批次。未执行。")
 }
 async function validateHandoff(list){
  const data=await api("plan",agent,{steps:wireSteps(toSteps(list))});
  if(checkedPlan(data,list,list.length>rows.length))return true;
  if(data?.ok===false&&data.error){
   const i=data.error.index;
   if(i>=1&&i<=rows.length)focus(i);
   show({mode:"plan",data});
   say("未追加交接。"+(i?"第 "+i+" 步 · ":"")+issue(data.error))
  }else say("未追加交接。请更新本机建模服务后重新校验。");
  return false
 }
 function appendHandoff(list){
  const exported=debug.state.completed.includes(9);
  const resume=!!project&&exported&&debug.end===9;
  const first=resume?10:debug.start;
  commit(list,9,10,true);
  setAppended({idx,open:debug.open,start:debug.start,end:debug.end});
  debug.toggle(true);debug.range([first,debug.end===9?list.length:debug.end]);focus(10);
  const note=resume?"第 10 步将使用本次导出回执。":!project&&exported?
   "离线回执不能跨工程使用。可在地质建模页按批次交接，或连接后重新导出。":"运行前请连接独立的未命名空白测试工程。";
  say("已追加至 "+list.length+" 步，未提交交接。"+note+"各组先核对，写入须在 Petrel 确认。")
 }
 function undoHandoff(){
  if(!appended||lock.current)return;
  if(debug.state.history.some(e=>e.index>9)&&!confirm("仅移除草稿中的交接步骤。已提交的对象不会撤回，请在原工程核对。继续？"))return;
  commit(rows.slice(0,9),appended.idx,10,true);
  debug.toggle(appended.open);debug.range([appended.start,appended.end]);focus(appended.idx+1);
  say("已撤回追加的交接步骤，原九步参数和断点保留。")
 }
 function moveStep(from,to){
  try{commit(reorder(toSteps(rows),from,to),to,Math.min(from,to)+1)}catch(e){if(e.index)focus(e.index);say(e.message)}
 }
 function checkGroup(){
  if(!guardedWrite(selected)){
   const gate=groupCheck(rows,idx+1);
   if(!gate)return;
   debug.toggle(true);focus(gate.index);
   say(gate.issue||"已定位第 "+gate.index+" 步。确认批次后点击「仅运行当前」，不会自动提交导入。");
   return
  }
  const source=priorCheck(rows,idx+1);
  const kind=selected.params.kind;
  if(!source){
   if(rows.length>=40){say("流程已满。请在导入前安排同一批次的"+groupLabel(kind)+"核对节点，核对条件选「必须允许导入」。");return}
   try{
    const {dataset="",checkpoint=""}=selected.params;
    const check={op:"geology.check",params:{dataset,checkpoint,kind,expect:"ready"}};
    const next=reorder(toSteps(rows),null,idx,undefined,check);
    next[idx+1].breakpoint=true;
    commit(next,idx,idx+1)
   }catch(e){if(e.index)focus(e.index);say(e.message);return}
  }
  debug.toggle(true);focus(source||idx+1);
  say("已定位"+groupLabel(kind)+"预检。确认批次后点击「仅运行当前」，不会自动提交导入。")
 }
 function toggleBreakpoint(i){
  setUndo(null);
  setRows(rows.map((row,j)=>i===j?{...row,breakpoint:!row.breakpoint}:row));
  mark(true);setRemoved(null);say("");
  if(!rows[i].breakpoint)debug.toggle(true)
 }
 function removeStep(i){
  if(lock.current||!rows[i])return;
  // A raw, half-edited JSON field may still contain positional references.
  // Do not let a later syntax repair silently bind to the next object.
  const steps=toSteps(rows,true);
  const blocked=steps.findIndex((s,j)=>j>i&&["bindings","parameters"].some(k=>hasDraftReference(s.params[k])));
  if(blocked>=0){
   focus(blocked+1);
   say("未删除第 "+(i+1)+" 步。请先修正第 "+(blocked+1)+" 步的 JSON 参数，避免引用指向其他对象。");
   return
  }
  const unbound=new Set();
  const list=reorder(steps,i,null,unbound);
  const active=idx>i?idx-1:idx;
  const first=unbound.values().next().value;
  commit(list,first??active,i+1);
  setRemoved({rows,idx,dirty,at:i+1});
  const warning=unbound.size?"请重新绑定第 "+[...unbound].map(n=>n+1).join("、")+" 步的上游对象。":"";
  say("已移除「"+nodeTitle(rows[i],names)+"」。"+warning);
  if(unbound.size)requestAnimationFrame(()=>scroll.current?.querySelector(".selected")?.scrollIntoView({block:"nearest"}))
 }
 function load(doc,force=false,startAt=1,withHandoff=false){
 const {list,points}=parseDraft(doc,schema);
 if(!force&&dirty&&!window.confirm("当前草稿尚未保存，确定替换？"))return;
 setRange(null);setFolded([]);setPanel("form");setTrial(null);
 draftSource.current=saved.includes(doc)?doc:null;
 const start=Number.isInteger(startAt)&&startAt>0&&startAt<=list.length?startAt:1;
 commit(list,start-1);debug.reset();debug.toggle(points.length>0||start>1);
 if(start>1){
  debug.range([start,list.length]);
  say(start===list.length?"已选第 "+start+" 步。点击「仅运行当前」从已核对的批次接续。":"已选第 "+start+" 至 "+list.length+" 步。点击「运行区间」从已核对的批次接续。");
  focus(start)
 }
 const added=withHandoff&&generatedTail(list);
 if(added){
  setAppended({idx:start-1,open:start>1||points.some(i=>i<=9),start,end:9});
  if(start===1)say("已载入 "+list.length+" 步草稿，未执行。交接跟随本次导出，写入前须在目标 Petrel 逐组确认。")
 }
 if(unfinished({steps:list}))say("草稿含未完成的 JSON，尚未通过校验。请先修复参数，未执行任何操作。");
 setLibraryItem(null);setName(typeof doc.name==="string"?doc.name.slice(0,120):"导入的建模流程");setTab("studio");mark(!!added);return true
 }
 function detach(){
  setUndo(null);
  // Keep pending-write protection even when changing instances. An old
  // response may have been lost after a successful native transaction.
  updateConn(null);debug.reset();show(null);setRemoved(null);
  const released=releaseBindings(rows);
  if(released){
   setRows(released);mark(true);setLibraryItem(null);
   say("已清除原工程对象 ID 和调试回执。请重新绑定目标对象。草稿步骤和断点已保留。")
  }
 }
 lost.current=error=>{
  detach();
  updateConn({ok:false,error});
  listInstances(old=>old&&{...old,message:"PID "+pid.current+" 已停用。"+error.message+" 请重新检测连接。"})
 };
 async function connect(enabled=schema?.capabilities?.instances,choice=null){
  const switching=choice!==null&&choice!==pid.current;
  if(switching){
   if(pid.current!==null)detach();
   pid.current=choice;manual.current=true;
   listInstances(old=>({...old,pid:choice,message:""}))
  }
  if(enabled){
   let list;
   try{list=discover(await api("instances",agent),pid.current,manual.current)}
   catch(e){
    const message="未能核对 Petrel 实例。"+e.message;
    listInstances({pids:[],pid:pid.current,pinned:null,message});
    if(switching)updateConn(fail(e));else setConn(fail(e));return
   }
   listInstances(list);
   if(list.pids.length>1||list.pinned)manual.current=true;
   if(!list.pid||list.message){
    if(pid.current&&sessionProject&&!switching)detach();
    updateConn({ok:false,error:{code:list.message?"INSTANCE_REQUIRED":"BRIDGE_OFFLINE",
      message:list.message||"未检测到已安装桥接的 Petrel 实例。可以继续离线建模。"}});
    return
   }
   pid.current=list.pid
  }
  let next;try{next=await api("connection",agent)}catch(e){next=fail(e)}
  if(enabled&&next?.ok&&next.bridge?.pid!==pid.current){
   lost.current({code:"INSTANCE_MISMATCH",message:"返回的进程号与选择不符。"});return
  }
  if(pidError(next?.error))return;
  if(switching){updateConn(next);return}
  const token=next?.ok&&next.result?.open&&next.project||"";
  if(next?.ok&&sessionProject!==token){
   if(enabled&&sessionProject)detach();else debug.reset();
   if(report?.mode==="execute"||report?.mode==="debug")show(null)
  }else if(token&&!project&&sessionProject===token){
   if(report?.mode==="debug")show(null);
   say("已重新连接同一工程，保留原调试回执。未自动重试。")
  }
  setConn(next)
 };
 function chooseInstance(id){
  if(lock.current||inFlight.current||!instances?.pids.includes(id)||id===pid.current||
    (instances.pinned&&instances.pinned!==id))return;
  job("选择实例",()=>connect(true,id))
 }
 function boot(){job("初始化",async()=>{
 const s=await api("schema",agent);setSchema(s);const demo=s.templates.find(x=>x.id==="plane");
 setRows(copy(demo.steps));setName(demo.name);
 refreshDrafts(s);
 await connect(s.capabilities?.instances===true)
 })}
 useEffect(boot,[]);
 useEffect(()=>{
  if(!caseEpoch||!schema?.capabilities?.petrel_agent||tab!=="studio")return;
  let live=true;
  const timer=setTimeout(()=>{
   api("schema",agent).then(data=>{if(live)setCases(data.case_hints)}).catch(()=>{})
  },450);
  return ()=>{live=false;clearTimeout(timer)}
 },[caseEpoch,agent,tab,schema?.capabilities?.petrel_agent]);
 const draftSource=useRef(null);
 const [storageError,setStorageError]=useState(""),[invalidDrafts,setInvalidDrafts]=useState([]);
 function refreshDrafts(spec=schema){
  try{
   const {valid,invalid}=readDrafts(key,spec);
   saveList(valid);setInvalidDrafts(invalid);setStorageError("");
  }catch(e){setStorageError(e.message);saveList([]);setInvalidDrafts([])}
 }
 useEffect(()=>{
  if(!schema)return;
  const sync=e=>{if(e.key===key||e.key===null)refreshDrafts(schema)};
  window.addEventListener("storage",sync);
  return ()=>window.removeEventListener("storage",sync)
 },[key,schema]);
 async function store(source,target,copy=false){
  if(target)parseDraft(target,schema);
  try{await writeDraft(key,source,target,copy)}
  finally{refreshDrafts()}
 }
 function uniqueName(original){
  const proposed=window.prompt("请输入新的流程名称",original)?.trim();
  if(!proposed)return null;
  if(proposed.length>120)throw Error("流程名称最多 120 个字符。");
  if(saved.some(d=>d.name===proposed))throw Error("已存在同名草稿，请换一个名称。");
  return proposed
 }
 function save(asCopy=false){job("保存草稿",async()=>{
 const target=asCopy?uniqueName((name.trim()||"建模流程")+" 副本"):name.trim();
 if(asCopy&&!target)return;
 if(!rows.length||!target)throw Error("请填写流程名称并至少添加一个操作。");
 const doc={...draftDoc(target,rows,true),time:new Date().toLocaleString()};
 const existing=saved.find(d=>d.name===target);
 if(!asCopy&&draftSource.current?.name===target&&!sameDraft(existing,draftSource.current))throw Error(conflict);
 if(existing&&!window.confirm("已有同名草稿，确定更新它？"))return;
 await store(existing,doc);
 draftSource.current=doc;setName(target);mark(false);
 say("已保存到此浏览器的当前专家草稿。"+(unfinished(doc)?"JSON 未完成，尚未通过校验。":""))
 })}
 function manage(d,action){
  job("管理草稿",async()=>{
   if(action==="delete"){
    if(window.confirm("确定删除草稿 “"+d.name+"”？")){
     await store(d,null);
     if(sameDraft(draftSource.current,d))draftSource.current=null;
     if(d.name===name)mark(true)
    }
    return
   }
   const target=uniqueName(d.name+(action==="copy"?" 副本":""));
   if(!target)return;
   const doc={...d,name:target,time:new Date().toLocaleString()};
   await store(d,doc,action==="copy");
   if(action==="rename"&&sameDraft(draftSource.current,d)){
    draftSource.current=doc;
    if(name===d.name)setName(target)
   }
  })
 }
 function appendRow(row){
 if(rows.length>=40){say("每个流程最多 40 步。");return}
 commit([...rows,row],rows.length);
 requestAnimationFrame(()=>scroll.current?.querySelector(".selected")?.scrollIntoView({block:"nearest"}))
 }
 function add(op,extra={}){
 const params={...schema.operations[op].values,...extra};delete params.project;
  if(localOnly({op})){
   const candidates=Array.from(new Set(rows.filter(localOnly).map(s=>s.params.dataset).filter(Boolean)));
   if(candidates.length===1){
    params.dataset=candidates[0];
    const profile=profiles[params.dataset];
    if(op==="geology.wells"&&profile)params.x_prefix=profile.x_prefix;
    if(op==="geology.surfaces"&&profile?.interval)[params.top,params.base]=profile.interval
   }
  }
 for(const [k,p] of Object.entries(schema.operations[op].fields)){
 if(p.type==="dict")params[k]??={};
 const j=rows.map(s=>emits.includes(s.op)?output[s.op.split(".")[0]]:"").lastIndexOf(k);
 if(j>=0)params[k]={$id:j+1}
 }
 appendRow({op,params});
 }
 function bind(source,all){
  const replaceTarget=r=>localOnly(r)&&r.params.dataset!==source.dataset;
  const affected=(all?rows:[selected]).filter(replaceTarget);
  if(affected.some(r=>r.params.dataset)&&!window.confirm("更换资料会清除受影响步骤的批次引用，重新设置带号、建议层段和单位选项。继续？"))return;
  remember({...profiles,[source.dataset]:source.profile});
  if(!affected.length){say("所选步骤已经使用这份资料。");return}
  commit(rows.map((r,i)=>{
   if((!all&&i!==idx)||!replaceTarget(r))return r;
   const p={...r.params,dataset:source.dataset};
   delete p.checkpoint;
   if(r.op==="geology.wells")p.x_prefix=source.profile.x_prefix;
   if(r.op==="geology.logs"){p.ambiguous_pros="exclude";delete p.well_units}
   if(r.op==="geology.surfaces"&&source.profile.interval)[p.top,p.base]=source.profile.interval;
   if(r.op==="geology.export")p.restore_prefix=false;
   return {...r,params:p}
  }),idx);
  say("已绑定 "+source.name+"。请复核带号和层位。后续添加的本地步骤会沿用唯一的数据集。")
 }
 function replace(row){commit(rows.map((s,i)=>i===idx?{...row,breakpoint:s.breakpoint}:s),idx)}
 function change(k,v){
  const params={...selected.params,[k]:v};if(v===undefined)delete params[k];
  if(k==="step"&&selected.op==="steps.run"&&schema.native_steps.includes(v)){
   if(!direct(v)){replace(nativeNode(v,rows.slice(0,idx)));return}
   params.parameters={}
  }
  replace({...selected,params})
 }
 function readPage(offset,receive){job("读取工程工作流",async()=>{
  if(!project)throw Error("请先连接目标工程。");
  const reply=await api("execute",agent,{project,read_only:true,steps:[{op:"workflows.list",params:{offset,limit:50}}]});
  if(!reply.ok){
   if(["PROJECT_MISMATCH","PROJECT_REQUIRED","BRIDGE_OFFLINE"].includes(reply.error.code))setConn(reply);
   throw Error(issue(reply.error))
  }
  receive(reply.steps[0].result)
 })}
 function act(mode,one=false){job(mode,async()=>{
 let steps;
 try{steps=toSteps(one?rows.slice(0,idx+1):rows)}catch(e){
  record("plan",rows[e.index-1],{code:"INVALID_ARGUMENT"});focus(e.index);throw e
 }
 const invalid=checkNative(steps);
 if(invalid){
  const bad=steps[invalid.error.index-1];
  record("plan",bad,bad.nativeStep?{code:"STEP_REQUIRES_WORKFLOW"}:invalid.error);
  select(invalid.error.index-1);show({data:invalid,mode});
  requestAnimationFrame(()=>scroll.current?.lastElementChild?.scrollIntoView({block:"nearest"}));return
 }
 const args={steps:wireSteps(steps)};
 if(mode==="execute"){
 if(!project&&!local)throw Error("请先连接正确的 Petrel 工程。");
 if(write&&!permission)throw Error("目标工程当前不可写。");
 const held=steps.findIndex(commandHold);
 if(held>=0){focus(held+1);say("已暂停原命令，请先核对工程或更换命令 ID。");return}
 const warning=probePrompt(steps);
 if(warning&&!window.confirm("当前工程为 "+projectName+"。"+warning+"继续运行所选步骤？"))return;
 if(write&&!window.confirm("当前工程为 "+projectName+"。流程包含修改操作，可能改变模型、写入文件或启动任务。各步分别提交，已完成步骤不会自动回滚。确定发送到 Petrel 逐项确认？"))return;
 args.project=project||""; args.read_only=!write;
 debug.reset();
 }
 let data;
 const phase=mode==="execute"?"read":mode;
 try{data=await api(mode,agent,args)}catch(e){
   record(phase,steps.at(-1),{code:"HTTP_ERROR"});throw e
 }
 if(!data?.ok){
  const at=data?.error?.index||steps.length;
  blockCommand(steps[at-1],data?.error);
  record(phase,steps[at-1],data?.error||{});
 }
 else if(mode==="execute"){
  for(const r of data.steps||[])if(r.ok===true&&r.op===steps[r.index-1]?.op)
    record("read",r,null,!!outcome(r.op,r.result).review)
 }else record(phase,steps);
 if(!data.ok&&data.error?.index>0)select(data.error.index-1);
 if(["PROJECT_MISMATCH","PROJECT_REQUIRED","BRIDGE_OFFLINE","OUTCOME_UNKNOWN"].includes(data.error?.code))setConn(data);
 show({data,mode});requestAnimationFrame(()=>scroll.current?.lastElementChild?.scrollIntoView({block:"nearest"}))
 })}
 const ai=()=>job("生成草稿",async()=>{
 if(!intent.trim())throw Error("请先输入建模需求。");
 if(dirty&&!window.confirm("AI 草稿会替换当前未保存的编辑，继续？"))return;
 let data;
 try{data=await api("draft",agent,{prompt:intent})}catch(e){record("draft",null,{});throw e}
 if(!data.ok){record("draft",null,data.error||{});say(issue(data.error));return}
 record("draft",null,data.validation?.ok===true?null:data.validation?.error||{});
 load({steps:data.steps,name:intent.slice(0,52)},true);mark(true);show({data:data.validation,mode:"plan"});say("已生成可编辑草稿，请核对参数和单位。")
 });
 if(!schema)return <section className="pt-root"><style>{css}</style><div className="pt-pane">{notice||"正在准备 Petrel 建模工作台…"} {notice&&<button onClick={boot}>重试加载</button>}</div></section>;
 const error=report?.data.error || debug.state.error;
 const selectedError=commandHold(selected)?.error||(error?.index===idx+1?error:null);
 const doc=draftDoc(name,rows,true),current=localDraft(name,rows,originKey);
 const caps=schema.capabilities||{};
 const tools=[...(caps.scoped_edit?[["edit","局部修改"]]:[]),
  ...(caps.library?[["section","子流程"]]:[]),...(caps.composition?[["trials","组合试验"]]:[])];
 const sideTab=tools.find(([key])=>panel===key);
 const currentResult=debug.state.completed.includes(idx+1)?debug.latest[idx+1]:
    report?.mode==="execute"&&report.data?.steps?.find(r=>r.index===idx+1&&r.op===selected?.op&&r.ok)?.result;
 const requiresWorkflow=selected?.op==="steps.describe"&&currentResult?.step===selected.params.step&&currentResult?.can_bind===false;
 function appendStatistic(curve){
  if(!schema.operations["cases.series"]?.fields?.full_stats){say("请先更新 Petrel 工作台服务以使用完整统计。");return}
  try{
   insertPart({name:curve.caseName+" 汇总",steps:[
    {op:"cases.status",params:{case_id:curve.caseId}},
    {op:"cases.series",params:{case_id:{$id:1},metric:curve.metric,category:curve.category,full_stats:true}}
   ]},rows.length);
   setTab("studio");setPanel("form");
   say("已追加「模拟状态」和「读取结果曲线」两个只读节点。统计全部时点的原值，原流程与断点已保留。未执行。")
  }catch(e){say(e.message)}
 }
 // Workflows that can change a project or produce checkpoints always retain
 // server-side receipts, even on the first run without breakpoints.
 const traced=write||rows.some(localOnly)||rows.some(r=>r.op==="geology.check"&&["tops","logs","faults"].includes(r.params.kind))||hasBreakpoints||debug.open||!!debug.state.session;
 const paused=debug.state.stop;
 const from=paused?.index??(debug.open?debug.start:1),to=paused?.end??(debug.open?debug.end:rows.length);
 const runLabel=paused?"从第 "+from+" 步继续":from>1||to<rows.length?"运行第 "+from+(from===to?"":" 至 "+to)+" 步":
  hasBreakpoints?"按断点运行":write?"提交确认":local?"本地运行":rows.some(commandProbe)?
    (rows.length===1?"检查命令上下文":"运行流程（含命令检查）"):"只读运行";
 function startFlow(){
  if(traced)debug.run(paused?"continue":"range",from,to);
  else act("execute")
 }
 return <section className="pt-root"><style>{css}</style>
 <header className="pt-top"><div className="pt-brand"><i><Icon size={23}/></i><b>Petrel 建模</b></div>
 <nav>{[["studio","工作台"],["geology","地质建模"],["simulation","数模与后处理"],...(caps.petrel_agent?[["agent","Petrel 智能体"]]:[]),["saved","我的草稿"],["catalog","Ocean 接口"]].map(([k,v])=><button className={tab===k?"current":""} key={k} disabled={!!busy} onClick={()=>{
   if(k==="simulation")openSimulation(true);
   if(k==="geology"&&tab!==k)viewModel(finished);else setTab(k)
 }}>{v}</button>)}</nav>
 <div className="pt-row pt-instance"><InstancePicker list={instances} busy={!!busy||requesting} choose={chooseInstance}/>
 <span className={"pt-status "+(project?"on":"")} title={conn?.error?.message}>{project?conn.result.name:conn?.ok?"未打开工程":"离线模式"}</span>
 {busy==="调试"&&<button className="pt-button" onClick={debug.pause}>本步后暂停</button>}
 <button className="pt-button" disabled={!!busy||requesting} title="重新检测 Petrel 连接" onClick={()=>job("连接",connect)}><Icon name="refresh"/>检测连接</button></div></header>
 {instances?.message&&<div className="pt-instance-note" role="status">{instances.message}</div>}
 {notice&&<div className="pt-notice" role="status"><span>{notice}</span>
  {removed&&notice.startsWith("已移除")&&<button className="pt-button" onClick={()=>{commit(removed.rows,removed.idx,removed.at);mark(removed.dirty)}}>撤销</button>}
 <button aria-label="关闭提示" onClick={()=>say("")}><Icon name="x"/></button></div>}
 {seenSimulation&&<Simulation active={tab==="simulation"} {...{api,agent,project}} pid={instances?.pid} projectInfo={conn?.result} append={appendStatistic}/>}
 {tab==="simulation"?null:tab==="agent"?<PetrelAgent {...{api,agent,job,busy,say,doc}} onCases={setCases} refresh={caseEpoch} selectedIndex={idx+1} focus={i=>{if(rows[i-1]){setTab("studio");setPanel("form");focus(i)}}}/>:
 tab==="geology"?<GeologyPanel key={target?target.dataset+"/"+target.run:"default"} {...{agent,schema,api,load,say,job,project,busy,target,record}} bridge={conn?.bridge} projectInfo={conn?.result} current={current} merge={after=>applyChanges(current,after)}/>:tab==="catalog"?<Catalog agent={agent} api={api} initialQuery={catalogQuery}/>:tab==="saved"?<div className="pt-catalog pt-scroll">
 <ExperiencePanel experience={experience} names={names}/>
 {schema.capabilities?.library&&<WorkflowLibrary {...{agent,api,load,job,say,mark,busy,download}}
   active={libraryItem} setActive={r=>{setLibraryItem(r);if(r)setName(r.doc.name)}}
   current={()=>draftDoc(name.trim(),rows)}/>}
 <h2>我的草稿</h2><p className="pt-muted">保存在当前浏览器，按专家区分。草稿不保存工程令牌和执行回执。</p>
 {storageError&&<p className="pt-red" role="alert">{storageError}<button disabled={!!busy} onClick={()=>refreshDrafts()}>重新读取草稿</button></p>}
 {!!invalidDrafts.length&&<details><summary>{invalidDrafts.length} 份异常草稿已保留，可在下方修正 JSON 后另存</summary>
  {invalidDrafts.map(({doc,message},i)=><p key={i}>{message}<button className="pt-button" disabled={!!busy}
    onClick={()=>{try{paste(JSON.stringify(doc,null,2))}catch(e){say(e.message)}}}>查看原文</button></p>)}
 </details>}
 {saved.map(d=><div className="pt-saved" key={d.name}><b>{d.name}</b><span>{d.steps.length} 步 · {d.breakpoints?.length||0} 个断点 · {typeof d.time==="string"&&d.time}{unfinished(d)&&" · JSON 未完成"}</span><button className="pt-button" disabled={!!busy} onClick={()=>{try{load(d)}catch(e){say(e.message)}}}>打开</button>
 <button disabled={!!busy} onClick={()=>manage(d,"copy")}>复制</button><button disabled={!!busy} onClick={()=>manage(d,"rename")}>改名</button>
 <button disabled={!!busy} className="pt-button" onClick={()=>paste(exportText(d))}>查看 JSON</button>
 <button disabled={!!busy} onClick={()=>download(d)}>下载</button>
 <button disabled={!!busy} className="pt-red" onClick={()=>manage(d,"delete")}>删除</button></div>)}
 {!saved.length&&!invalidDrafts.length&&!storageError&&<p>尚未保存草稿。先在工作台编排步骤，或粘贴对话生成的步骤。</p>}
 <h3>导入或导出步骤</h3><textarea placeholder="可粘贴 petrel_pipeline_plan 返回的 JSON" rows={10} value={importText} onChange={e=>paste(e.target.value)}/>
 <div className="pt-row pt-import"><button disabled={!!busy} className="pt-primary" onClick={()=>{try{if(load(JSON.parse(importText)))mark(true)}catch(e){say("无法导入 · "+e.message)}}}>导入工作台</button>
 <input ref={file} disabled={!!busy} type="file" hidden accept=".json,application/json" onChange={e=>{
   const f=e.target.files[0];e.target.value="";
   if(!f)return;
   job("读取草稿",async()=>{try{const text=await f.text();paste(text);if(load(JSON.parse(text)))mark(true)}catch(x){say("无法导入 · "+x.message)}})
 }}/>
 <button disabled={!!busy} className="pt-button" onClick={()=>file.current?.click()}>导入文件</button>
 <button disabled={!!busy} className="pt-button" onClick={()=>{try{paste(exportText(draftDoc(name,rows,true)))}catch(e){say(e.message)}}}>导出当前步骤</button></div>
 </div>:<fieldset className="pt-main" disabled={!!busy}>
 <OperationLibrary {...{schema,add,rows,idx,names,labels,geologyLabels,groups,Icon}}
  addNative={step=>appendRow(nativeNode(step,rows))}
  locate={n=>{setPanel("form");focus(n)}}
  catalog={query=>{setCatalogQuery(query);setTab("catalog")}}
  error={selectedError}
  result={currentResult}/>
 <main className="pt-center">
 <div className="pt-pane pt-assistant"><div className="pt-row ps-tools"><Icon name="ai" size={19}/><b>AI 编排</b><span>只生成草稿</span>
 {tools.map(([key,label])=><button key={key} className={panel===key?"current":""} aria-pressed={panel===key}
   disabled={!rows.length&&key!=="section"} onClick={()=>{
    if(key==="trials"&&panel!=="trials"&&!range){
      const p=rows.findIndex(s=>s.op==="geology.properties");
      if(p>=0)setRange([p+1,p+(rows[p+1]?.op==="geology.qc"?2:1)])
    }
    setPanel(panel===key?"form":key)
   }}>{label}</button>)}
 </div>
 <div className="pt-row"><input aria-label="建模需求" placeholder="描述需求，例如创建一个 11 × 9 的规则面并计算投影面积" maxLength={3000} value={intent} onChange={e=>ask(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing)ai()}}/>
 <button className="pt-primary" title="仅将输入内容与操作定义交给当前专家配置的模型" disabled={!intent.trim()} onClick={ai}>{busy==="生成草稿"?"生成中…":"生成草稿"}</button></div></div>
 <div className="pt-pane pt-builder">
 <div className="pt-row pt-title"><input aria-label="流程名称" value={name} maxLength={120} placeholder="输入流程名称" onChange={e=>{setName(e.target.value);mark(true)}}/>
 <select aria-label="套用模板" value="" onChange={e=>{const d=schema.templates.find(t=>t.id===e.target.value);if(d)load(d)}}><option value="" disabled>套用模板</option>{schema.templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>
 <button title="新建空白流程" onClick={()=>{if(!dirty||confirm("确定新建？当前未保存的修改会被替换。")){commit([],0);debug.reset();debug.toggle(false);setPanel("form");setTrial(null);setLibraryItem(null);setName("新建建模流程");mark(false)}}}><Icon name="add"/>新建</button><button onClick={()=>save()} title="保存为当前浏览器草稿。在我的草稿中可存入本机流程库。"><Icon name="save"/>保存</button>
 <button disabled={!rows.length} onClick={()=>save(true)}>另存为</button>
 {undo&&undo.after===rows&&<button className="ps-undo" onClick={undoChange}>撤销修改</button>}
 {!!grouped.length&&<button onClick={()=>setFolded(folded.length?[]:grouped.map(g=>g.index))}>{folded.length?"展开交接":"收起交接"}</button>}
 </div>
 <Debugger {...{debug,rows,names,issue,busy}}/>
 <div className="pt-canvas pt-scroll" ref={scroll}>
 {rows.length===0&&<div className="pt-empty">从组件库添加步骤，或选择一个模板</div>}
 {rows.map((s,i)=>{
 const result=debug.latest[i+1];
 const status=debug.state.completed.includes(i+1)&&debug.state.active!==i+1?outcome(s.op,result):null;
 const group=transferLabel(s);
 const block=grouped.find(g=>i>=g.index&&i<g.index+3);
 const collapsed=!!block&&folded.includes(block.index);
 return <React.Fragment key={i}>
 {block&&i===block.index&&<button className={"ps-group"+(collapsed?" folded":"")} aria-expanded={!collapsed}
  onClick={()=>setFolded(old=>old.includes(i)?old.filter(k=>k!==i):[...old,i])}>
  <Icon name={collapsed?"down":"up"} size={15}/><b>{i+1}–{i+3} · {groupLabel(block.kind)}</b>
  <span>{block.points} 个断点 · 逐组确认</span>
  {collapsed&&error?.index>i&&error.index<=i+3&&<span className="pt-red">第 {error.index} 步待修复</span>}
 </button>}
 <div hidden={collapsed} className={"pt-step "+(range&&panel!=="form"&&i>=start-1&&i<end?"ps-in ":"")+(idx===i?"selected ":"")+(error?.index===i+1?"invalid ":"")+(debug.state.stop?.index===i+1?"pd-stop ":"")+(status?"pd-complete":"")} onClick={e=>inspect(i,e.shiftKey)}>
 <div className="pt-row"><Breakpoint number={i+1} enabled={s.breakpoint} toggle={()=>toggleBreakpoint(i)}/>
 <button className="pt-step-title" title="按 F9 切换当前节点断点" aria-keyshortcuts="F9" aria-current={idx===i?"step":undefined}
 onKeyDown={e=>{
  if(e.key==="F9"&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
   e.preventDefault();toggleBreakpoint(i)
  }
 }}><span className="pt-num">{String(i+1).padStart(2,"0")}</span><span>{nodeTitle(s,names)}</span></button>
 <span className={"pt-chip "+(schema.operations[s.op].requires_confirmation||commandProbe(s)?"warn":"")}>{schema.operations[s.op].requires_confirmation?"需确认":localOnly(s)?"本地计算":commandProbe(s)?"上下文检查":s.op==="commands.list"?"登记目录":"只读"}</span>
  <button aria-label="上移" className="pt-square" disabled={!i} onClick={e=>{e.stopPropagation();moveStep(i,i-1)}}><Icon name="up"/></button>
  <button aria-label="下移" className="pt-square" disabled={i===rows.length-1} onClick={e=>{e.stopPropagation();moveStep(i,i+1)}}><Icon name="down"/></button>
 <button className="pt-square pt-delete" title="从流程中删除此节点" aria-label={"删除第 "+(i+1)+" 步"} onClick={e=>{e.stopPropagation();removeStep(i)}}><Icon name="trash"/></button></div>
 <div className="pt-meta">{debug.state.active===i+1?<span>运行中</span>:debug.state.stop?.index===i+1?<span>已暂停</span>:status?<span className={status.review?"pd-review":""}>{!status.review&&<Icon name="check" size={13}/>}{status.label}</span>:null}{group||nodeDetail(s,names)} {links(s.params).map(ref=><span key={ref}><Icon name="link" size={13}/>{ref>0?"引用第 "+ref+" 步":"请重新绑定"}</span>)}</div>
 {status&&(s.op.startsWith("geology.")?<StageResult result={result}/>:<ProjectResult op={s.op} result={result} readCase={debug.readCase}/>)}
 </div></React.Fragment>})}
 {rows.some(s=>s.op==="surfaces.plane")&&!report&&<Geometry plane={rows.find(s=>s.op==="surfaces.plane")}/>}
 <Receipt report={report} changeIndex={i=>focus(i+1)}/>
 </div>
 <div className="pt-actions">
 {rows.length===9&&<AppendHandoff stages={geologyGroups[0][1]} bridge={conn?.bridge} info={conn?.result} {...{rows,schema,project,job,focus}}
   exported={debug.state.completed.includes(9)?debug.latest[9]:null} validate={validateHandoff} append={appendHandoff}/>}
 <div className="pt-row"><span className="pt-muted">{busy?busy+"…":rows.length+" 步"}</span>
 {appended&&<button className="pt-button" onClick={undoHandoff}>撤回追加</button>}
 {finished&&<button className="pt-button" title={"打开本次执行的批次 "+finished.run} onClick={()=>viewModel(finished)}>查看本次结果</button>}
 <button className={"pt-button "+(debug.open?"current":"")} aria-expanded={debug.open} onClick={()=>debug.toggle(!debug.open)}>调试</button>
 <button className="pt-button" disabled={!rows.length} onClick={()=>act("plan")}><Icon name="check"/>校验流程</button>
 {canPreview&&<button className="pt-primary" onClick={()=>act("preview")}>离线试算</button>}
 <button className={canPreview?"pt-button":"pt-primary"} disabled={!rows.length||!!debug.restriction(from)||(!hasBreakpoints&&!debug.available(from,to))} onClick={startFlow}><Icon name="run"/>{runLabel}</button></div>
 </div></div>
 {!project&&<details className="pt-connect"><summary>{conn?.ok?"已连接，请打开测试工程":"Petrel 未连接 · 可编辑、校验及离线试算"}</summary>
 <p>{conn?.error?.message} {conn?.error?.code}</p><p>在 Ocean Plug-in manager 安装 UGSci.PetrelBridge.pip。保存工作并按提示重启后，点击上方「检测连接」。</p></details>}
 </main>
 {sideTab?<aside className="pt-pane pt-inspector ps-side">
   <div className="pt-panehead"><b>{sideTab[1]}</b><button onClick={()=>setPanel("form")}>返回参数</button></div>
   <div className="pt-scroll">
     {!!rows.length&&<Selection {...{rows,idx,start,end,setRange,names}}/>}
     {panel==="edit"?<ScopedEdit {...{rows,doc,start,end,agent,api,busy,job,say,focus}} revision={rows} selectedIndex={idx+1} apply={after=>applyChanges(doc,after)}
       planTrial={caps.composition?proposal=>{
        if(trial&& !confirm("用当前建议替换试验面板中的设置？已保存的定义与批次保持不变。"))return;
        setRange([proposal.start,proposal.end]);setTrial({form:proposal.form});setPanel("trials");focus(proposal.start)
       }:null}/>:
       panel==="section"?<SectionTools {...{rows,idx,start,end,agent,api,job,say,busy,focus,takeSection,insertPart}}/>:
       <Trials {...{rows,agent,api,job,say,busy,focus,start,end,setRange,trial,setTrial,viewModel}}/>}
   </div>
 </aside>:
 <Editor caseHint={caps.petrel_agent&&selected&&<CaseHint {...{agent,api,focus}} cases={schema.case_hints} op={selected.op} kind={selected.params.kind} refresh={caseEpoch}/>}
 key={[instances?.pid,idx,selected?.op].join("-")} restriction={debug.restriction(idx+1)} checkGroup={checkGroup} lessons={experience.state} {...{selected,steps:rows,idx,change,schema,project,readPage,agent,api,bind,error:selectedError}}
 commandReview={{result:currentResult,job,pid:commandPid,observe:observeDirty}}
 requiresWorkflow={requiresWorkflow}
 convert={()=>replace(nativeNode(selected.params.step,rows.slice(0,idx),requiresWorkflow))}
 runSingle={()=>act("plan",true)} remove={()=>removeStep(idx)}/>}
 </fieldset>}
 </section>
}
function Page(){
 const agent=host.useSelectedAgent?.()?.id||host.getSelectedAgentId?.()||"default";
 return <Studio key={agent} agent={agent}/>
}
QP.route.add("petrel",{id:"petrel.studio",path:"/petrel",component:Page,meta:{
 domain:"workspace",title:"Petrel 建模",scope:"agent",layout:"workbench",navigation:"rail"
}});
QP.menu.add("petrel",{id:"petrel.studio",location:"primary.agentScoped",label:()=>"Petrel 建模",
 icon:<Icon size={20}/>,route:"petrel.studio",order:8,visible:()=>true});

