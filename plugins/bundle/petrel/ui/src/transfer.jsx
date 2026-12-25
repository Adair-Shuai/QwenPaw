import {emptyLogs,logsWrite,noLogs,validLogs} from "./logs.jsx";
import {faultsWrite,noFaults,readyFaults} from "./faults.jsx";
const React=window.QwenPaw.host.React;
const number=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString("zh-CN"):"—";
export const topsWrite=row=>row?.op==="geology.import" && row.params.kind==="tops";
export const topsIssue=error=>[error?.code,error?.check?.blocked_code].find(
  code=>typeof code==="string" && /^(?:GEOLOGY_)?TOPS_/.test(code)
);
const groups={surfaces:"层面与解释几何",wells:"井轨迹",grid:"网格与属性",tops:"井分层",logs:"测井曲线",faults:"原生断层解释"};
export const guardedWrite=row=>topsWrite(row)||logsWrite(row)||faultsWrite(row);
export const optionalKinds=["faults","logs","tops"];
export const needsCheck=kind=>kind==="faults"?"断层需核实原三组和归档断层棒。":kind==="logs"?"测井需核实原三组和井轨迹。":kind==="tops"?"分层需核实原三组和井轨迹。":"";
export const groupLabel=kind=>typeof kind==="string"&&Object.hasOwn(groups,kind)?groups[kind]:"";
export const transferLabel=row=>{
  const group=groupLabel(row.params.kind);
  if(!group)return "";
  if(row.op==="geology.import")return group+" · 写入";
  if(row.op!=="geology.check")return "";
  return group+" · "+(row.params.expect==="ready"?"导入前核对":row.params.expect==="verified"?"导入后回读":"检查状态");
};
export const inventoryOnly=result=>result?.inventory_only===true;
export const savedProject=info=>info?.project_file_present===true || info?.unnamed===false || info?.name_blank===false;
export const inventoryNote="当前工程仅盘点对象目录，未核验几何或数据内容，禁止写入。请使用独立的未命名测试工程。";
export const topsNote="请先在独立的未命名空白测试工程完成同一批次的层面、井轨迹和网格三组交接。井轨迹须经精度复核，仅采用 D 组实测井分层，缺失的井层组合不补点。";
export const precisionNote="请在第 9 步选择按偏差加密或全部建模站，重新导出并使用同一新批次。";
export const noMarkers="本批次缺少实测井分层。请先核对 D 组资料和井名匹配。";

// A report pins an existing batch. The workbench appends the same groups
// without a pin, requiring the export receipt in this debugging session.
const base=["surfaces","wells","grid"];
const combinations={
  all:base, all_tops:[...base,"tops"], all_logs:[...base,"tops","logs"],
  base_faults:[...base,"faults"],all_faults:[...base,"tops","logs","faults"]
};
export const groupsFor=choice=>Object.hasOwn(combinations,choice)?combinations[choice]:[choice];
export function handoffRows(dataset,checkpoint,selected,write=true) {
  return groupsFor(selected).flatMap(kind=>{
    const params={dataset,checkpoint,kind};
    const check=expect=>({op:"geology.check",params:{...params,expect}});
    return write?[check("ready"),{op:"geology.import",params,breakpoint:true},check("verified")]:[check("status")];
  });
}

// Offline planning remains available. A connected host must positively
// identify its bridge version and the target before any optional write.
export function bridgeRestriction(group,schema,bridge,project) {
  if(!schema.capabilities?.[group])return "请更新本机建模服务后再编排"+groupLabel(group)+"。";
  if(!bridge && !project)return "";
  const minor=group==="faults"?4:group==="logs"?3:2;
  const version=/^(\d{1,5})\.(\d{1,5})\.\d{1,5}(?:\.\d{1,5})?$/.exec(bridge?.version||"");
  if(!version || +version[1]<1 || (+version[1]===1 && +version[2]<minor) ||
      bridge.protocol!==1 || bridge.hostVersion!=="2022.2")
    return groupLabel(group)+"需要 Petrel 2022.2 的 Bridge 1."+minor+".0 或更高兼容版及协议 1。请安装新版 PIP 后重启 Petrel 并检测连接。";
  return "";
}
export function optionalRestriction(group,schema,bridge,project,info) {
  const unsupported=bridgeRestriction(group,schema,bridge,project);
  if(unsupported)return unsupported;
  if(!project)return "";
  if(savedProject(info))return inventoryNote;
  if(info?.unnamed!==true || info.project_file_present!==false || info.writable!==true ||
     info.project_info_available!==true || info.project_closed!==false || info.name_blank!==true)
    return "无法确认当前为可写的未命名测试工程。请核对工程并重新检测连接。";
  return "";
}

const kind=params=>params.kind??"surfaces";

// Declaring a preflight in the draft is a commitment to use it. A pinned
// standalone import with no matching check still has the original controls.
export function groupCheck(rows,index) {
  const row=rows[index-1];
  if(row?.op!=="geology.import")return null;
  const p=row.params;
  let imported=0;
  for(let i=index-2;i>=0;i--){
    const {op,params}=rows[i];
    if(params.dataset!==p.dataset)continue;
    if(!p.checkpoint&&op==="geology.export")break;
    if(kind(params)!==kind(p))continue;
    if(op==="geology.import")imported=imported||i+1;
    if(op!=="geology.check")continue;
    const issue=imported?"第 "+imported+" 步已安排本组导入。请核实是否重复，不能复用更早的预检。":
      params.expect!=="ready"?"第 "+(i+1)+" 步未要求允许导入。请核实本组的核对条件，导入前须选「必须允许导入」。":
      params.checkpoint&&params.checkpoint!==p.checkpoint?"第 "+(i+1)+" 步的批次与本组导入不一致。请核对两个节点的批次。":"";
    return {index:i+1,issue};
  }
  return null;
}
export function priorReady(rows,index) {
  const check=groupCheck(rows,index);
  return check&&!check.issue?check.index:0;
}
export const priorCheck=(rows,index)=>guardedWrite(rows[index-1])?priorReady(rows,index):0;

const handoff=row=>row?.op==="geology.check"||row?.op==="geology.import";
// A combined plan must not write the first groups to an incompatible
// bridge. A later local stage starts its own run, possibly in this same plan.
export function needsGroup(rows,index,group){
  const row=rows[index-1];
  if(!handoff(row))return false;
  if(row.params.kind===group)return true;
  if(row.op==="geology.check"&&row.params.expect!=="ready")return false;
  for(let i=index;i<rows.length;i++){
    const other=rows[i];
    if(other.params.dataset!==row.params.dataset)continue;
    if(other.op.startsWith("geology.")&&!handoff(other))break;
    if(other.op==="geology.import"&&other.params.kind===group&&
       (other.params.checkpoint||"")===(row.params.checkpoint||""))return true;
  }
  return false;
}
export function followingExport(rows,index){
  const row=rows[index-1];
  if(!handoff(row)||row.params.checkpoint)return 0;
  let other=false;
  for(let i=index-2;i>=0;i--){
    const prior=rows[i];
    if(!prior.op.startsWith("geology.")||handoff(prior))continue;
    other=true;
    if(prior.params.dataset===row.params.dataset)return prior.op==="geology.export"?i+1:-1;
  }
  return other?-1:0;
}

function readyGate(rows,index,state,run) {
  const gate=groupCheck(rows,index);
  const row=rows[index-1];
  if(!gate)return row.params.checkpoint?"":"请在导出后添加同组核对步骤，核对条件选「必须允许导入」。";
  if(gate.issue)return gate.issue;
  const last=state.history.filter(e=>e.index===gate.index).pop();
  const result=last?.result;
  if(!state.completed.includes(gate.index)||!last?.ok||last.op!=="geology.check"||
     !result||result.kind!==kind(row.params)||result.run_id!==run||inventoryOnly(result)||
     typeof result.sha256!=="string"||!/^[a-f0-9]{64}$/i.test(result.sha256)||
     result.ready!==true||result.transfer_status!=="ready"){
    return needsCheck(row.params.kind)+"请先运行第 "+gate.index+" 步，核对本组批次和交换文件摘要，确认允许导入。";
  }
  return "";
}

// A blank checkpoint in a combined draft is a data dependency. Never let
// a direct jump to a check look up an unrelated latest batch on disk.
export function handoffGate(rows,index,state,first=index) {
  const source=followingExport(rows,index);
  const row=rows[index-1];
  if(!source){
    if(row?.op!=="geology.import")return "";
    if(row.params.checkpoint)return readyGate(rows,index,state,row.params.checkpoint);
    return "独立导入请先指定已质检的批次，或在本流程添加同一数据集的导出和核对步骤。";
  }
  if(source<0)return "请先补齐同一数据集的导出步骤，或从地质建模页选择已导出的批次。";
  if(source>=first)return ""; // The export itself is part of this segment.
  const receipt=i=>state.completed.includes(i)&&state.history.filter(e=>e.index===i&&e.ok).pop()?.result;
  const result=receipt(source);
  if(!/^[a-f0-9]{16}$/.test(result?.run_id||""))return "请先在当前调试会话运行第 "+source+" 步导出。如已离线导出，请在地质建模页按批次生成交接流程。";
  const tops=needsGroup(rows,index,"tops"),logs=needsGroup(rows,index,"logs"),faults=needsGroup(rows,index,"faults");
  if(row.op==="geology.import"||row.params.expect==="ready"){
    const qc=result.well_station_qc;
    if((tops||logs)&&!["adaptive","full"].includes(qc?.mode))return precisionNote;
    if(tops&&(!Number.isSafeInteger(qc.markers)||qc.markers<=0))return noMarkers+" 或撤回交接后仅追加三组。";
    const prior=op=>state.history.filter(e=>e.op===op&&e.index<source&&e.ok&&
      state.completed.includes(e.index)&&rows[e.index-1].params.dataset===row.params.dataset).pop()?.result;
    if(logs&&emptyLogs(prior("geology.logs")))return noLogs;
    if(faults&&prior("geology.constraints")?.sticks===0)return noFaults;
  }
  return row.op==="geology.import"?readyGate(rows,index,state,result.run_id):"";
}

// Even when the user selects only the write node, a saved draft cannot
// supply this proof. Only current-session, non-invalidated checks qualify.
export function optionalReady(rows,index,state) {
  const source=priorCheck(rows,index);
  const group=rows[index-1].params.kind;
  if(!source)return "请先为同一批次添加"+groupLabel(group)+"核对节点，核对条件选「必须允许导入」。";
  const previous=state.history.filter(item=>item.index===source || item.op==="geology.import").pop();
  const result=previous?.result;
  const checkpoint=rows[index-1].params.checkpoint;
  if(previous?.index!==source || !previous.ok || !state.completed.includes(source) ||
      inventoryOnly(result) || result?.kind!==group || result.ready!==true ||
      result.transfer_status!=="ready" || !result.run_id || (checkpoint&&result.run_id!==checkpoint) ||
      (group==="faults"?!readyFaults(result):group==="logs"?!validLogs(result):
        !Number.isSafeInteger(result.marker_summary?.picks)||result.marker_summary.picks<=0))
    return "请先只读复查第 "+source+" 步"+groupLabel(group)+"，确认本批次可导入。";
  return "";
}

export function TopCounts({result}) {
  const m=result?.marker_summary;
  const obj=result?.objects?.length===1 && result.objects[0]?.kind==="TOPS" ? result.objects[0] : null;
  const horizons=m?.horizons && typeof m.horizons==="object"?Object.entries(m.horizons):[];
  return <>
    {m&&<div className="pd-tops">
      <b>本批次实测井分层</b><span>{number(m.wells)} 口井 · {number(m.picks)} 个分层点</span>
      {horizons.map(([name,n])=><span key={name}>{name}　{number(n)} 点
        {m.missing_by_horizon?.[name]>0&&"（缺 "+number(m.missing_by_horizon[name])+"）"}</span>)}
      <span>分层不全 {number(m.incomplete_wells)} 口井 · 缺少 {number(m.missing_pairs)} 个井层组合，未补点</span>
    </div>}
    {obj&&result.verified===true&&result.content_matches!==false&&result.transfer_status==="verified"&&!inventoryOnly(result)&&
      <div className="pd-tops"><b>井分层集合　{String(obj.name||"")}</b>
        <span>{number(obj.wells)} 口井 · {number(obj.horizon_count)} 个层位 · {number(obj.samples)} 个点</span>
        {obj.id&&<span>ID　{String(obj.id)}</span>}
      </div>}
  </>;
}

export function TopsIssue({code}) {
  if(!code)return null;
  const message=["GEOLOGY_TOPS_TRAJECTORY","TOPS_PRECISION"].includes(code)?precisionNote:
    code==="GEOLOGY_TOPS_PREREQUISITES"?"请先核对同批次的层面、井轨迹和网格三组回执。":
    "请核对 D 组实测井分层资料与井名匹配。缺失的井层组合不会自动补点。";
  return <div>{message} 只复查本组，不会自动提交导入。</div>;
}
