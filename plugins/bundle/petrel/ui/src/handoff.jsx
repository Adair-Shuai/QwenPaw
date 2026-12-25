import {groupsFor, handoffRows, inventoryNote, noMarkers, optionalKinds, optionalRestriction, precisionNote, savedProject} from "./transfer.jsx";
import {logUnits} from "./logs.jsx";
import {faultBoundary} from "./faults.jsx";
const React=window.QwenPaw.host.React;

function supported(schema,rows,stages){
  const operations=schema.operations;
  return rows.length===stages.length&&rows.every((row,i)=>row.op===stages[i])&&
    schema.capabilities?.debug&&operations["geology.check"]?.fields?.expect&&
    operations["geology.check"]?.fields?.checkpoint&&operations["geology.import"]?.fields?.checkpoint&&
    operations["geology.import"]?.requires_confirmation===true;
}

function optionalPlan(rows,schema,bridge,project,info,choice,exported) {
  const kinds=groupsFor(choice);
  const tops=kinds.includes("tops"),logs=kinds.includes("logs"),faults=kinds.includes("faults");
  const last=rows[rows.length-1];
  const tolerance=last.params.well_tolerance_m??schema.operations[last.op]?.values?.well_tolerance_m;
  const needsPrecision=(tops||logs)&&!(tolerance===-1 || tolerance>=0.0001&&tolerance<=5);
  const reason=optionalKinds.filter(k=>kinds.includes(k)).map(k=>
    optionalRestriction(k,schema,bridge,project,info)).find(Boolean)||
    (needsPrecision?precisionNote:tops&&exported?.well_station_qc?.markers===0?noMarkers:"");
  return {needsPrecision,reason,tops,logs,faults,total:3*kinds.length};
}

function FaultOptions({schema}){
  const c=schema.capabilities;
  return c?.faults?<><option value="base_faults">三组 + 原生断层 · 21 步</option>
    {c.tops&&c.logs&&<option value="all_faults">全部六组 · 27 步</option>}</>:null;
}

// Only the local editor constructs these steps. A historical checkpoint is
// valid for source stages but must never replace the new export receipt.
function handoffTail(dataset,choice){
  const tail=handoffRows(dataset,"",choice);
  tail[0].breakpoint=true;
  return tail;
}

export function checkedPlan(data,steps,writing){
  return data?.ok===true&&data.executed===false&&data.requires_confirmation===writing&&
    Array.isArray(data.steps)&&data.steps.length===steps.length&&
    data.steps.every((s,i)=>s?.op===steps[i].op);
}

// The only operation performed here is the local /plan validation. Do not
// replace the editor with the normalized plan, as that would change defaults,
// breakpoints and the fingerprints of steps that have already run.
export function AppendHandoff({rows,stages,schema,bridge,project,info,exported,validate,append,focus,job}) {
  const [choice,choose]=React.useState("all");
  if(!supported(schema,rows,stages))return null;
  const {needsPrecision,reason,tops,logs,faults}=optionalPlan(rows,schema,bridge,project,info,choice,exported);
  function add(){
    if(reason)return;
    job("校验交接",async()=>{
      const dataset=rows[0].params.dataset;
      const mixed=rows.findIndex(r=>r.params.dataset!==dataset);
      if(mixed>=0){
        focus(mixed+1);
        throw Error("第 "+(mixed+1)+" 步的数据集与第 1 步不一致。请统一九步的本机资料后再追加。");
      }
      if(!await validate(rows))return;
      const combined=[...rows,...handoffTail(dataset,choice)];
      if(await validate(combined))append(combined);
    });
  }
  return <div className="pt-handoff">
    <div className="pt-row">
      <select aria-label="追加交接内容" value={choice} onChange={e=>choose(e.target.value)}>
        <option value="all">层面、井轨迹、网格 · 18 步</option>
        {schema.capabilities?.tops&&<option value="all_tops">三组 + 实测井分层 · 21 步</option>}
        {schema.capabilities?.tops&&schema.capabilities?.logs&&<option value="all_logs">全部五组 · 24 步</option>}
        <FaultOptions schema={schema}/>
      </select>
      <button className="pt-button" disabled={!!reason} onClick={add}>追加 Petrel 交接</button>
    </div>
    <div className="pt-muted">只改草稿。跟随本次导出，首次核对及每组写入前暂停。</div>
    {(tops||faults)&&<div role="status" className={reason?"pt-red":"pt-muted"}>
      {reason||(faults?"需 Bridge 1.4.0 以上。"+(logs?"含实测井分层和测井，需轨迹精度复核与 D 组实测点。"+logUnits:"无需井分层、测井或轨迹加密。")+faultBoundary:
        logs?"含实测井分层及测井曲线，需 Bridge 1.3.0 以上、轨迹精度复核和 D 组实测点。"+logUnits:"井分层需 Bridge 1.2.0 以上、轨迹精度复核和 D 组实测点。缺失不补。")}
      {needsPrecision&&<button onClick={()=>focus(9)}>调整第 9 步</button>}
    </div>}
  </div>;
}

// Only offer a return to the AI editor for a pristine generated tail. Never
// feed handoff parameters to the model or silently drop custom workflow edits.
export function generatedTail(rows) {
  if(![18,21,24,27].includes(rows.length))return false;
  const dataset=rows[0].params.dataset;
  const choice={18:"all",21:rows[18]?.params.kind==="faults"?"base_faults":"all_tops",24:"all_logs",27:"all_faults"}[rows.length];
  return handoffTail(dataset,choice).every((expected,i)=>{
    const row=rows[9+i];
    return row.op===expected.op&&!!row.breakpoint===!!expected.breakpoint&&
      Object.keys(row.params).length===Object.keys(expected.params).length&&
      Object.entries(expected.params).every(([k,v])=>row.params[k]===v);
  });
}

export function DraftLoader({draft,stages,schema,bridge,project,info,agent,api,job,busy,load,warn}) {
  // A new proposal always starts in local mode, including after a revision.
  const [selection,choose]=React.useState(null);
  const rows=draft.steps;
  const enabled=supported(schema,rows,stages);
  const choice=enabled&&selection?.draft===draft?selection.value:"local";
  const added=choice!=="local";
  const {reason,tops,logs,faults,total}=added?optionalPlan(rows,schema,bridge,project,info,choice):{};
  const count=rows.length+(added?total:0);
  const old=bridge?.version&&/^(?:0\.|1\.0(?:\.|$)|1\.1\.[01](?:\.|$))/.test(bridge.version);
  async function validate(steps,writing) {
    const result=await api("plan",agent,{steps});
    if(checkedPlan(result,steps,writing))return;
    const error=result?.error;
    throw Error((error?.index?"第 "+error.index+" 步 · ":"")+
      (Object.values(error?.errors||{}).join(" ")||error?.message||"未收到有效校验结果。请检查本机建模服务。"));
  }
  function open(start=1){
    if(!added)return load(draft,false,start);
    if(reason)return;
    job("校验交接",async()=>{
      warn("");
      try{
        await validate(rows,false);
        const tail=handoffTail(rows[0].params.dataset,choice);
        const steps=[...rows,...tail.map(({op,params})=>({op,params}))];
        const breakpoints=[...(draft.breakpoints||[]),...tail.flatMap((s,i)=>s.breakpoint?[rows.length+i+1]:[])];
        await validate(steps,true);
        load({name:draft.name,steps,breakpoints},false,start,true);
      }catch(e){warn("未载入交接流程。"+e.message)}
    });
  }
  return <>
    {enabled&&<div className="pg-load">
      <label>载入内容
        <select aria-label="载入内容" value={choice} disabled={!!busy}
          onChange={e=>choose({draft,value:e.target.value})}>
          <option value="local">仅本地建模 · 9 步</option>
          <option value="all">建模 + 三组交接 · 18 步</option>
          {schema.capabilities?.tops&&<option value="all_tops">建模 + 三组及实测井分层 · 21 步</option>}
          {schema.capabilities?.tops&&schema.capabilities?.logs&&<option value="all_logs">全部五组 · 24 步</option>}
          <FaultOptions schema={schema}/>
        </select>
      </label>
      <div className="pg-note" role="status">
        {added?<>依次交接层面与解释几何、井轨迹、网格与属性{tops&&"、实测井分层"}{logs&&"、测井曲线"}{faults&&"、原生断层解释"}。每组先核对、再导入、最后回读。首次核对和每次写入前暂停，须在 Petrel 逐组确认。
          {tops&&" 井分层仅用 D 组实测点，缺失不补。"}
          {logs&&" 测井沿用第 3 步采纳的样本。"+logUnits}
          {faults&&" "+faultBoundary+(!tops?"无需井分层、测井或轨迹加密。":"")}
        </>:"只载入本地建模步骤，交接可在工作台另行追加。"}
        {" 仅改草稿，不执行。"}
      </div>
      {reason?<div className="pg-warning">{reason}</div>:added&&(
        savedProject(info)?<div className="pg-warning">{inventoryNote}</div>:
        old?<div className="pg-warning">当前桥接版本较旧。可准备草稿，实际交接前请更新至 Bridge 1.1.2 或更高兼容版。</div>:
        !project&&<div className="pg-note">运行前请连接独立的未命名空白测试工程。{faults?"原生断层解释需要 Bridge 1.4.0 或更高兼容版。":logs?"测井曲线需要 Bridge 1.3.0 或更高兼容版。":tops&&"井分层需要 Bridge 1.2.0 或更高兼容版。"}</div>
      )}
    </div>}
    {draft.restart_at>1&&<button className="pt-button pg-wide" disabled={!!busy||!!reason}
      onClick={()=>open(draft.restart_at)}>载入并选中第 {draft.restart_at}{draft.restart_at===count?"":" 至 "+count} 步</button>}
    <button className="pt-primary pg-wide" onClick={()=>open()} disabled={!!busy||!!reason}>
      {busy==="校验交接"?"正在校验…":"载入工作台 · "+count+" 步"}
    </button>
  </>;
}
