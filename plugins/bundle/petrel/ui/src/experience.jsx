// Persist counts and catalog enums only. No prompts, labels from the project,
// parameter values, free-form errors, project IDs, or execution authority.
const React = window.QwenPaw.host.React;
const {useCallback, useEffect, useRef, useState} = React;
const phases = {draft:"AI 草稿", plan:"参数校验", preview:"离线试算", local:"本地计算", read:"工程查询", write:"工程提交"};
const reasons = {
  ok:["已通过",""],
  review:["待复核","检查实际对象、输出和状态。仅收到调用回执时，不要重复提交。"],
  field:["参数不完整","定位出错节点，核对必填项、数据类型、单位与取值范围。改完先校验本步。"],
  reference:["引用无效","将来源放在使用它的节点前，重新绑定正确类型的上游。删除后也可以立即撤销。"],
  dependency:["缺少上游回执","先执行并核对所需前置步骤，或选择有完整前置结果的批次。改动上游后需重算受影响的部分。"],
  binding:["需要原生工作流","先在 Petrel 内配置并保存原生工作流，再读取列表、绑定并核对变量。"],
  offline:["需要工程数据","真实对象需要连接指定工程。离线试算只支持新建规则面及基于该面的面积计算。"],
  identity:["连接或目标改变","重新核实实例、工程和目标对象。换工程时重新绑定对象，不能复用原工程的执行回执。"],
  preflight:["写入前核对失败","本次未提交。先核对连接、版本和同批次的交换文件，再单独复查本组。"],
  busy:["资料正被使用","待同一资料的读取或计算结束，复查批次后仅重试受影响步骤。"],
  denied:["缺少权限或确认","核实工具权限、可写状态和确认窗口。保留原有保护，只处理需要的目标。"],
  stopped:["未通过","查看该步骤的原始回执，核实输入和对象状态。写入结果不明确时先只读复查。"],
};
const hint = op => {
  if(op==="surfaces.area"||op==="surfaces.plane")
    return "先建面，再选面积类型。可连续引用上一步测量的同一个面，分别核对投影面积和三维面积。";
  if(op==="geology.export")
    return "井分层和测井曲线交接需保留精细井轨迹。可选按偏差加密 0.01 米，导出后核对实际误差。";
  if(op==="geology.import"||op==="geology.check")
    return "仅在独立测试工程中按同批次、同分组执行核对、确认写入、回读。提交后按实际状态判断，重置调试不会撤销写入。";
  if(op.startsWith("geology."))
    return "先绑定资料。单步或区间运行时核实所用的起始批次，修改上游后复核前置结果。";
  if(op.startsWith("workflows.")||op.startsWith("steps."))
    return "区分直接填参与绑定工作流。步骤名称不能代替工作流 ID，返回调用结果后还需检查实际输出。";
  return "用 F9 在执行前暂停。检查上下游引用和回执后再单步继续。";
};
export function preflightFailure(error,op){
  return op==="geology.import" && !error?.committed && error?.submitted===false &&
    ["geology.check","bridge.info"].includes(error.preflight_op);
}
function category(error, op, review){
  if(preflightFailure(error,op))return "preflight";
  if(review||error?.committed)return "review";
  if(!error)return "ok";
  switch(error.code){
    case "INVALID_REFERENCE": return "reference";
    case "MISSING_DEPENDENCY": case "STALE_INPUTS": return "dependency";
    case "STEP_REQUIRES_WORKFLOW": return "binding";
    case "LIVE_DATA_REQUIRED":return "offline";
    case "PROJECT_MISMATCH":case "TARGET_CHANGED":case "PROJECT_REQUIRED":
    case "BRIDGE_OFFLINE":case "SESSION_EXPIRED":return "identity";
    case "DATASET_BUSY":return "busy";
    case "TOOL_DISABLED":case "APPROVAL_TIMEOUT":case "APPROVAL_OWNER_UNAVAILABLE":
    case "READ_ONLY":case "USER_CANCELLED":return "denied";
    case "INVALID_ARGUMENT":case "INVALID_PARAMETERS":case "INVALID_STEP":
    case "VALIDATION_FAILED":case "MISSING_ARGUMENT":return "field";
    default:return "stopped";
  }
}
const limit=160;
const fresh=()=>({enabled:true,items:[]});
function read(key,names){
  const raw=window.localStorage.getItem(key);
  if(raw===null)return fresh();
  const data=JSON.parse(raw);
  if(typeof data?.enabled!=="boolean"||!Array.isArray(data.items)||data.items.length>limit)throw Error();
  const items=data.items.map(({phase,op,reason,n})=>{
    if(typeof phase!=="string"||!Object.hasOwn(phases,phase)||
       typeof op!=="string"||!(Object.hasOwn(names,op)||(op==="draft"&&phase==="draft"))||
       typeof reason!=="string"||!Object.hasOwn(reasons,reason)||!Number.isSafeInteger(n)||n<1)throw Error();
    return {phase,op,reason,n};
  });
  return {enabled:data.enabled,items};
}
function add(state, events){
  if(!state.enabled)return state;
  const items=state.items.slice();
  for(const event of events){
    const i=items.findIndex(it=>it.phase===event.phase&&it.op===event.op&&it.reason===event.reason);
    const n=i<0?1:Math.min(Number.MAX_SAFE_INTEGER,items.splice(i,1)[0].n+1);
    items.unshift({...event,n});
  }
  return {enabled:true,items:items.slice(0,limit)};
}
const unavailable={...fresh(),enabled:false,unavailable:true};
export function useExperience(agent,names){
  const key="petrel.experience.v1."+agent;
  const load=useCallback(()=>{try{return read(key,names)}catch{return unavailable}},[key,names]);
  const [state,set]=useState(load);
  const alive=useRef(true);
  useEffect(()=>{
    alive.current=true;
    const changed=e=>{if(e.key===null||e.key===key)set(load())};
    window.addEventListener("storage",changed);
    return ()=>{alive.current=false;window.removeEventListener("storage",changed)};
  },[key,load]);
  // Serialize concurrent tabs where Web Locks is available. Recording a lesson
  // never waits in the execution path or changes the outcome of a request.
  const update=useCallback(fn=>{
    const error=()=>{if(alive.current)set(unavailable)};
    const work=()=>{
      try{
        const old=read(key,names),next=fn(old);
        if(next!==old)window.localStorage.setItem(key,JSON.stringify(next));
        if(alive.current)set(next);
      }catch{error()}
    };
    try{if(navigator.locks)navigator.locks.request(key,work).catch(error);else work()}catch{error()}
  },[key,names]);
  const record=useCallback((phase,rows,error=null,review=false)=>{
    if(!Object.hasOwn(phases,phase))return;
    const events=[];
    for(const row of Array.isArray(rows)?rows:[rows]){
      const op=phase==="draft"?"draft":row?.op;
      if(typeof op!=="string"||!(phase==="draft"||Object.hasOwn(names,op)))continue;
      events.push({phase,op,reason:category(error,op,review)});
    }
    if(events.length)update(old=>add(old,events));
  },[names,update]);
  return {state, record, toggle:()=>update(old=>({...old,enabled:!old.enabled})),
    clear:()=>update(old=>({...old,items:[]}))};
}
function Lesson({item,names}){
  const {phase,op,reason,n}=item;
  const [title,help]=reasons[reason];
  return <div className="px-lesson">
    <div><b>{names[op]||"工作流编排"}</b><span>{phases[phase]} · {title} × {n}</span></div>
    {help&&<p>{help}</p>}
  </div>
}
export function StepLessons({state,op,names}){
  const recent=state.items.filter(i=>i.op===op);
  const issue=recent.find(i=>i.reason!=="ok");
  const success=recent.find(i=>i.reason==="ok");
  return <details className="px-help" key={op}>
    <summary>搭建经验{issue?" · 过往"+reasons[issue.reason][0]:""}</summary>
    <p>{hint(op)}</p>
    {recent.length>0&&<small>本机同类操作记录，供搭建时参考</small>}
    {recent.filter(i=>i===issue||i===success).map(i=><Lesson key={i.reason} item={i} names={names}/>)}
  </details>
}
export function ExperiencePanel({experience,names}){
  const {state,clear,toggle}=experience;
  const [problems,filter]=useState(false);
  const rows=state.items.filter(i=>!problems||i.reason!=="ok");
  return <details className="px-history">
    <summary>搭建经验 · {state.items.length} 条{!state.enabled?" · 记录已停用":""}</summary>
    <p className="pt-muted">按当前浏览器和专家汇总最近 160 种操作结果。校验和试算按节点计数，均未写入工程。经验只用于提示，不改变参数、权限和执行状态。</p>
    {state.unavailable?<p role="status">无法读取或保存搭建经验。请检查浏览器存储，当前流程可继续使用。</p>:<>
      <div className="pt-row">
        <button className="pt-button" aria-pressed={problems} onClick={()=>filter(!problems)}>{problems?"显示全部":"只看未通过和待复核"}</button>
        <button className="pt-button" onClick={toggle}>{state.enabled?"暂停记录":"恢复记录"}</button>
        <button disabled={!state.items.length} onClick={()=>{if(window.confirm("清空当前浏览器中本专家的搭建经验？草稿、流程库和执行回执会保留。"))clear()}}>清空搭建经验</button>
      </div>
      <div className="pt-scroll">{rows.map(i=><Lesson key={i.phase+i.op+i.reason} item={i} names={names}/>)}</div>
      {!rows.length&&<p className="pt-muted">{problems?"没有未通过或待复核的记录。":"校验流程、试算或运行后，这里会显示同类操作的经验。"}</p>}
    </>}
  </details>
}
