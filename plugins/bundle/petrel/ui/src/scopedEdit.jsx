// A preview is bound to an exact draft revision, expert, selection and prompt.
// No project command or execution route is reachable from this panel.
const React = window.QwenPaw.host.React;
const {useState,useRef,useMemo} = React;
const options = {
  "geology.properties":["属性插值","neighbors same_k_radius_m min_wells estimator max_porosity_pct","邻点数改为 6"],
  "geology.surfaces":["构造面","nx ny top base tie_radius auto_tie max_tie honor_intermediate","平面网格改为 80×96"],
  "geology.constraints":["断层约束","fault_buffer","断层缓冲带改为 15 米"],
  "geology.grid":["网格分层","nz min_thickness","纵向层数改为 12"],
  "surfaces.plane":["规则面","nx ny dx dy dz_di dz_dj","I 向间距改为 8，J 向间距改为 10"],
  "surfaces.area":["面积","in_3d","改为投影面积"],
};
const paged = new Set([
  "wells.list","grids.list","surfaces.list","cases.list","workflows.list","commands.list",
  "seismic.list","polylines.list","steps.list","wells.logs","grids.describe","cases.results","cases.series",
]);
const labels = {
  neighbors:"邻点数",same_k_radius_m:"同层搜索半径 (m)",min_wells:"最少井数",
  estimator:"孔隙度估计",max_porosity_pct:"孔隙度上限 (%)",fault_buffer:"断层缓冲 (m)",
  top:"顶面",base:"底面",nx:"X / I 向数量",ny:"Y / J 向数量",nz:"纵向层数",
  min_thickness:"最小厚度 (m)",tie_radius:"校正半径 (m)",auto_tie:"自动校正",
  max_tie:"最大残差 (m)",honor_intermediate:"保留中间顶面",in_3d:"面积类型",
  dx:"I 向间距",dy:"J 向间距",dz_di:"I 向标高增量",dz_dj:"J 向标高增量",
  limit:"每页条数",offset:"起始偏移量",
};
function fields(op){
  const spec = paged.has(op)?["目录分页","limit offset","每页 20 条"]:options[op];
  return Array.isArray(spec)?{name:spec[0],keys:spec[1].split(" "),hint:spec[2]}:null
}
function valid(field,value){
  if(["auto_tie","honor_intermediate","in_3d"].includes(field))return typeof value==="boolean";
  if(field==="top"||field==="base")return typeof value==="string"&&/^d[1-7]-1$/.test(value);
  if(field==="estimator")return ["idw","well_mean","shrink_50"].includes(value);
  if(["nx","ny","nz","neighbors","min_wells","limit","offset"].includes(field))return Number.isInteger(value);
  return Number.isFinite(value)
}
function display(field,value){
  if(value==null)return "未填或待核实";
  if(field==="in_3d")return value?"三维表面积":"投影面积";
  if(typeof value==="boolean")return value?"是":"否";
  return String(value)
}
function preview(reply,doc,lo,hi){
  // Rebuild locally. Never replace the document with a model response.
  if(reply?.ok!==true||reply.executed!==false||reply.start!==lo||reply.end!==hi||
    !["local","ai"].includes(reply.mode)||!Array.isArray(reply.changes)||!reply.changes.length)return null;
  const seen=new Set(),steps=[...doc.steps];
  let first=Infinity;
  for(const change of reply.changes){
    const {index:i,op,field,before,after,was_set}=change||{};
    const row=doc.steps[i-1],key=i+"."+field;
    if(!Number.isInteger(i)||i<lo||i>hi||!row||row.op!==op||
      !fields(op)?.keys.includes(field)||seen.has(key)||!valid(field,after)||
      was_set!==Object.prototype.hasOwnProperty.call(row.params,field)||
      (before!==null&&(!valid(field,before)||(was_set&&before!==row.params[field])))||
      (was_set&&row.params[field]===after))return null;
    first=Math.min(i,first);
    seen.add(key);
    const current=steps[i-1];
    steps[i-1]={...current,params:{...current.params,[field]:after}}
  }
  if(first!==reply.restart_at||reply.affected_until!==steps.length||reply.reusable_through!==first-1)return null;
  return {...doc,steps}
}

const style = [
  ".pt-scope{display:grid;gap:10px;grid-template-columns:minmax(0,1fr);font-size:13px;line-height:1.55;overflow-wrap:anywhere}",
  ".pt-scope .scope-line{display:flex;align-items:center;flex-wrap:wrap;gap:8px}",
  ".pt-scope .scope-line label{flex:1 1 115px;min-width:0}",
  ".pt-scope select,.pt-scope textarea{box-sizing:border-box;display:block;width:100%;margin-top:4px;min-width:0;font:inherit}",
  ".pt-scope textarea{resize:vertical;min-height:80px}",
  ".pt-scope small,.pt-scope summary,.pt-scope .scope-hint{font-size:12px;color:var(--muted,#526370)}",
  ".pt-scope summary{cursor:pointer}",
  ".pt-scope .scope-result{border:1px solid var(--line,#cfd9df);border-radius:10px;padding:10px;display:grid;gap:8px}",
  ".pt-scope .scope-error{color:var(--alert,#a43123)}",
  ".pt-scope .scope-diff{padding:5px 0;border-bottom:1px solid var(--line,#cfd9df)}",
  ".pt-scope .scope-diff b{color:var(--accent,#13685c)}",
].join("");

import {suggestedTrial} from "./trials.jsx";

export function ScopedEdit({rows,doc,revision,selectedIndex,start,end,agent,api,busy,job,say,apply,focus,planTrial}){
  const [scope,choose]=useState("current"),[mode,setMode]=useState("auto");
  const [prompt,ask]=useState(""),[result,set]=useState(null);
  const draft=typeof doc==="function"?doc():doc;
  const steps=draft?.steps||[],n=steps.length;
  const [lo,hi]=scope==="all"?[1,n]:scope==="range"?[start,end]:[selectedIndex,selectedIndex];
  const ready=Number.isInteger(lo)&&Number.isInteger(hi)&&lo>0&&hi>=lo&&hi<=n;
  const trial=ready&&planTrial&&mode==="auto"?suggestedTrial(rows,lo,hi,prompt):null;
  const editable=ready?steps.flatMap((s,j)=>{
    const spec=fields(s.op);
    return spec&&j+1>=lo&&j+1<=hi?[{...spec,i:j+1,op:s.op}]:[]
  }):[];
  // Do not key only on text. Loading a second document with the same
  // serialized content must not restore the first one's proposal.
  const stamp=JSON.stringify([draft,agent,selectedIndex,start,end,scope,mode,prompt]);
  const token=useMemo(()=>({}),[revision??rows,stamp]);
  const latest=useRef(token);
  latest.current=token;
  const stale=result&&token!==result.token;
  const error=!stale&&result?.error;
  const reply=!stale&&result?.reply;
  const allowed=!busy&&editable.length>0&&prompt.trim().length>0;
  function predict(){
    if(!allowed)return;
    job("生成改参预览",async()=>{
      set(null);
      try{
        const data=await api("edit",agent,{
          steps,start:lo,end:hi,prompt:prompt.trim(),...(mode==="ai"?{mode}:{})
        });
        if(data?.ok===false&&typeof data.error?.message==="string"){
          set({token,error:data.error});return
        }
        const next=preview(data,draft,lo,hi);
        if(!next||mode==="ai"&&data.mode!=="ai"){
          set({token,error:{message:"返回的差异不符合当前范围或参数约定。请核实服务版本并重试。"}});return
        }
        set({token,reply:data,next})
      }catch{
        set({token,error:{message:"未收到完整预览，请检查当前专家和本机服务。草稿未修改。"}})
      }
    })
  }
  function accept(){
    if(!reply||busy||result.token!==latest.current)return;
    try{
      apply(result.next);
      set(null)
    }catch(e){
      set({token,error:{message:e?.message||"应用失败，请核对草稿。",index:e?.index}});
      say?.("未应用预览，请检查草稿后重试。")
    }
  }
  return <section aria-label="局部改参" className="pt-scope">
    <style>{style}</style>
    <div className="scope-line">
      <label>改参范围<select aria-label="改参范围" disabled={!!busy} value={scope} onChange={e=>{choose(e.target.value);set(null)}}>
        <option value="current">仅选中 · {selectedIndex}</option>
        <option value="range">选区 · {start}–{end}</option>
        <option value="all">全部 · {n} 步</option>
      </select></label>
      <label>改参方式<select aria-label="改参方式" disabled={!!busy} value={mode} onChange={e=>{setMode(e.target.value);set(null)}}>
        <option value="auto">自动识别</option>
        <option value="ai">当前专家模型</option>
      </select></label>
    </div>
    {editable.length?<details><summary>可调整 {editable.length} 步 · 查看参数</summary>
      {editable.map(s=><div key={s.i} className="scope-hint"><strong>第 {s.i} 步 · {s.name}</strong>　{s.keys.map(k=>labels[k]).join("、")}</div>)}
    </details>:<div role="status" className="scope-hint">{ready?
      "本范围没有可调整的公开参数。请选择建模、规则面、面积或目录分页步骤。":"请选择有效的连续步骤。"}</div>}
    <label>局部修改指令<textarea aria-label="局部修改指令" rows={3} maxLength={1000}
      disabled={!!busy} value={prompt} placeholder={editable[0]?.hint||"请先选择步骤"}
      onChange={e=>{ask(e.target.value);set(null)}}/></label>
    <small>{mode==="auto"?"明确数值优先在本机处理，其他要求由当前专家模型建议。":"当前专家模型可重新建议选区参数。"}
      模型仅接收指令和可调参数，请勿填写路径、凭据或工程资料。保留绑定、批次、断点和交接。仅改草稿，未执行。</small>
    {stale&&<div role="status">草稿、选区或专家已变化。请重新预览。</div>}
    {trial&&<div className="scope-result" role="status">
      {trial.error?<div className="scope-error">{trial.error}</div>:<>
        <strong>试验草稿 · 第 {trial.start} 至 {trial.end} 步</strong>
        <div>{trial.text}</div>
        <small>条件和取值可在组合试验中更改。原流程及交接保持不变，尚未运行。</small>
        <button className="pt-primary" type="button" disabled={!!busy} onClick={()=>planTrial(trial)}>带入组合试验</button>
      </>}
    </div>}
    {!trial&&!error&&!reply&&<button className="pt-primary" type="button" disabled={!allowed} onClick={predict}>
      {busy==="生成改参预览"?"正在生成预览…":"预览改参"}</button>}
    {error&&<div className="scope-result" role="alert">
      <div className="scope-error">{error.message}</div>
      <div className="scope-line">
        {Number.isInteger(error.index)&&error.index>=1&&error.index<=n&&
          <button className="pt-button" type="button" disabled={!!busy} onClick={()=>focus(error.index)}>定位第 {error.index} 步</button>}
        <button className="pt-button" type="button" disabled={!allowed} onClick={predict}>只重试本次改参</button>
      </div>
    </div>}
    {reply&&<div className="scope-result" role="status">
      <strong>{reply.mode==="local"?"本机识别":"专家建议"} · {reply.changes.length} 处改动</strong>
      {reply.changes.map(c=><div key={c.index+"."+c.field} className="scope-diff">
        <div>第 {c.index} 步 · {labels[c.field]}</div>
        {display(c.field,c.before)}{!c.was_set&&c.before!=null?"（默认）":""} → <b>{display(c.field,c.after)}</b>
      </div>)}
      <div>从第 {reply.restart_at} 步起重新核对，影响至第 {n} 步。
        {reply.reusable_through>0?"此前 "+reply.reusable_through+" 步仅在输入、批次和回执仍有效时可复用。":"没有更早的步骤可复用。"}</div>
      {steps.slice(reply.restart_at).some(s=>s.params.checkpoint)&&
        <div className="scope-error">后续仍有指定批次。改动上游不会切换这些批次，继续前请核对来源。</div>}
      <small>请先校验草稿。已写入的对象请只读核实，勿重复提交。</small>
      <div className="scope-line">
        <button className="pt-primary" type="button" disabled={!!busy} onClick={accept}>应用到草稿</button>
        <button className="pt-button" type="button" disabled={!!busy} onClick={()=>set(null)}>放弃预览</button>
      </div>
    </div>}
  </section>
}
