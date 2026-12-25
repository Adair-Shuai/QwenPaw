import {checkNative, nodeTitle} from "./native.jsx";
import {commandAdvice,probePrompt} from "./commandSafety.jsx";
import {preflightFailure} from "./experience.jsx";
import {CaseReview, ProjectResult, caseWrite, failureLabel, outcome} from "./receipts.jsx";
import {TopCounts,TopsIssue,bridgeRestriction,followingExport,groupCheck,groupLabel,guardedWrite,handoffGate,inventoryNote,inventoryOnly,needsCheck,needsGroup,optionalReady,optionalRestriction,priorCheck,priorReady,savedProject,topsIssue,topsWrite,transferLabel} from "./transfer.jsx";
import {LogCounts,LogsIssue,logPrompt,logsIssue,logsWrite,sameLogs,validLogs,verifiedLogs} from "./logs.jsx";
import {FaultCounts,FaultsIssue,faultPrompt,faultsIssue,faultsWrite,readyFaults,sameFaults,verifiedFaults} from "./faults.jsx";
import debugCSS from "./debugger.css";

const React = window.QwenPaw.host.React;
const {useEffect, useRef, useState} = React;

export const localOnly = row => row.op.startsWith("geology.") &&
  !["geology.import", "geology.check"].includes(row.op);

const uncertain = (code,writing) => [
  "OUTCOME_UNKNOWN", "WORKFLOW_UNVERIFIED", "CASE_UNVERIFIED", "IMPORT_UNVERIFIED",
  "GEOLOGY_IMPORT_ERROR", "MISSING_OBJECT_ID", "INVALID_RECEIPT", "HTTP_ERROR",
  "RESPONSE_TOO_LARGE", "COMMIT_UNVERIFIED"
].includes(code) || (writing && ["OCEAN_ERROR","DUPLICATE_REQUEST"].includes(code));
const checkWrite = (error,writing,op) => !!writing && !preflightFailure(error,op) &&
  (error?.committed || uncertain(error?.code,true));
const caseTarget = (ref,state) => {
  if(typeof ref==="string")return ref;
  if(!state.completed.includes(ref?.$id))return null;
  return state.history.filter(r=>r.ok && r.index===ref.$id).pop()?.result?.id;
};
const disconnected = code => ["PROJECT_MISMATCH", "BRIDGE_OFFLINE", "PROJECT_REQUIRED"].includes(code);
const staleCheck = error => ["STALE_INPUTS","MISSING_DEPENDENCY"].includes(error?.code)&&error?.target==="geology.check";
const fresh = () => ({session:"", completed:[], history:[], stop:null, active:0, error:null, retry:0,resumeEnd:0,
  supportsInvalidation:false,invalidateFrom:0});
const time = () => new Date().toLocaleTimeString([], {hour12:false});
const firstChange = (a,b) => {
  const i = a.findIndex((s,i)=>JSON.stringify(s)!==JSON.stringify(b[i]));
  return (i<0 ? Math.min(a.length,b.length) : i) + 1;
};

// A first write may reach the host before the browser receives its session.
// Retain only a review reminder in this expert's tab, never the request,
// project token, session or result. A reload while waiting is also uncertain.
const pendingWrites = new Map();
const pendingKey = agent=>"petrel.review.v1."+agent;
function pendingWrite(agent) {
  if(pendingWrites.has(agent))return pendingWrites.get(agent);
  try{
    const item=JSON.parse(window.sessionStorage.getItem(pendingKey(agent)));
    if(Number.isInteger(item?.index) && item.index>=1 && item.index<=40 &&
       typeof item.op==="string" && Number.isFinite(item.at))return item;
  }catch{/* Session storage may be disabled. */}
  return null;
}
function rememberWrite(agent,item) {
  if(item)pendingWrites.set(agent,item);
  else pendingWrites.delete(agent);
  try{
    if(item)window.sessionStorage.setItem(pendingKey(agent),JSON.stringify(item));
    else window.sessionStorage.removeItem(pendingKey(agent));
  }catch{/* Keep the in-memory guard. */}
}

// Receipts and session handles stay in this component. A breakpoint is
// editor metadata and must never become a parameter submitted to Ocean.
export function useDebugger({
  agent, api, rows, idx, schema, project, sessionProject=project, permission, projectName,
  bridge, projectInfo, job, say, show, focus, setConn, toSteps, wireSteps, links, record, blockCommand, commandHold
}) {
  const [open, toggle] = useState(false);
  const [state, update] = useState(fresh);
  const [bounds, setBounds] = useState([1,0]);
  const [pending, requireReview] = useState(()=>pendingWrite(agent));
  const alive = useRef(true), pause = useRef(false);
  const count = rows.length;
  const start = Math.min(bounds[0], count), end = Math.min(bounds[1]||count, count);
  const write = row => !!schema?.operations[row.op]?.requires_confirmation;
  const latest = Object.fromEntries(state.history.filter(h=>h.ok).map(h=>[h.index,h.result]));
  const approvalHint="请切到所选 Petrel"+(bridge?.pid?" PID "+bridge.pid:"")+" 的窗口，在 60 秒内核对并确认。锁屏时无法确认。";
  function restriction(index,first=index) {
    const row=rows[index-1];
    if(commandHold(row))return "原命令已暂停，复查工程不会重新检查或执行命令。可更换目标 ID。";
    for(const kind of ["faults","logs"]){
      if(!needsGroup(rows,index,kind))continue;
      const unsupported=bridgeRestriction(kind,schema,bridge,project);
      if(unsupported)return unsupported;
    }
    const gate=handoffGate(rows,index,state,first);
    if(gate)return gate;
    if(row?.op!=="geology.import")return "";
    if(savedProject(projectInfo) || state.completed.some(i=>inventoryOnly(latest[i])))return inventoryNote;
    if(!guardedWrite(row))return "";
    const group=row.params.kind;
    const reason=optionalRestriction(group,schema,bridge,project,projectInfo);
    if(reason)return reason;
    if(!project)return "可离线编排，写入"+groupLabel(group)+"前请连接已完成前三组交接的未命名测试工程。";
    const check=optionalReady(rows,index,state);
    return check?needsCheck(group)+check:"";
  }
  const available = (from,to) => !!from && from<=to && to<=count &&
    !restriction(from) &&
    rows.slice(from-1,to).every(s=>!commandHold(s)&&(localOnly(s) || (project && (!write(s)||(permission&&!pending)))));
  useEffect(()=>{
    alive.current = true;
    return ()=>{alive.current=false; pause.current=true};
  },[]);
  useEffect(()=>{update(fresh())},[sessionProject]);

  function reset() {
    update(fresh()); setBounds([1,0]);
  }
  function reviewed() {
    if(!window.confirm("请先在 Petrel 核对原工程、输出和任务状态。确认已经核实并清除本次调试进度？不会自动撤销或重新提交。"))return;
    rememberWrite(agent,null);requireReview(null);reset();show(null);say("已重置调试，未重新提交任何操作。");
  }
  // A status lookup must not execute the original node, invalidate its
  // downstream receipts or move the paused cursor. Use the read-only endpoint.
  function readCase(id,receive) {
    job("核对模拟状态",async()=>{
      if(!project || typeof id!=="string" || !id.trim())return;
      let response;
      try {
        response=await api("execute",agent,{
          project,read_only:true,steps:[{op:"cases.status",params:{case_id:id}}]
        });
      } catch(e) {
        if(alive.current)receive({error:e.message});
        return;
      }
      if(!alive.current)return;
      const step=response?.steps?.[0], result=step?.result;
      if(response?.ok===false && response.error){
        if(disconnected(response.error.code)){
          setConn(response);
          say("请先重新连接原工程并核实模拟状态。未重发模拟或导出请求。");
        }
        return receive({error:response.error.message||"查询失败。"});
      }
      if(response?.ok!==true || response.executed!==true || response.steps?.length!==1 ||
          step?.index!==1 || step.op!=="cases.status" || step.ok!==true ||
          result?.id!==id || result.status!=="inspected" || result.verified!==true ||
          typeof result.running!=="boolean" || typeof result.results_loaded!=="boolean") {
        return receive({error:"状态回执不完整或与原模拟方案不符。"});
      }
      receive({result,time:time()});
    });
  }
  function range([from,to]) {
    setBounds([from,to]);
    // Editing a paused interval must never leave a hidden, longer continuation.
    update(old=>{
      const inside = i=>i>=from && i<=to;
      const stop = old.stop && inside(old.stop.index) ? {...old.stop,end:to} : null;
      const target = old.retry || old.error?.index;
      const resumeEnd = inside(target) && old.resumeEnd>target ? to : 0;
      return {...old,stop,resumeEnd};
    });
  }
  function edit(next,structuralAt,tail=false) {
    // Deleting or moving an identical sibling is invisible to a value diff.
    // Retain the earliest edit through undo, failed preflight and local stops.
    const at = Math.min(firstChange(rows,next),structuralAt||Infinity);
    const sameNodes = !structuralAt && rows.length===next.length && rows.every((row,i)=>row.op===next[i].op);
    if (rows.length !== next.length) setBounds([1,0]);
    update(old=>{
      // Editing a paused node is part of debugging. Preserve its cursor, but
      // invalidate that node and everything downstream. Never create a retry
      // action from a validation error or an unverified operation.
      const retain=i=>sameNodes&&i<=at || tail&&i<at;
      const retry = retain(old.retry) ? old.retry : 0;
      const error = (sameNodes||tail) && old.error?.index<at ? old.error : null;
      return {...fresh(), session:old.session,supportsInvalidation:old.supportsInvalidation,
        invalidateFrom:old.session ? Math.min(old.invalidateFrom||Infinity,at) : 0,
        completed:old.completed.filter(i=>i<at),
        history:old.history.filter(event=>event.index<at),
        stop:retain(old.stop?.index) ? old.stop : null,
        retry,error,resumeEnd:retry||error ? old.resumeEnd : 0};
    });
  }

  // Each invocation belongs to exactly one explicit user action. Only a
  // successful, identity-checked receipt permits moving to the next step.
  function run(mode, first, last) {
    job("调试", async()=>{
      toggle(true); show(null); pause.current=false;
      const repair = mode==="retry" || mode==="repeat";
      if(repair) last=Math.max(last,state.resumeEnd);
      const single = ["only","step","retry","repeat","checkApproval"].includes(mode);
      const until = single ? first : last;
      if (!first || until<first || last>count) return;
      if(mode==="checkApproval"&&(!state.error||first!==priorReady(rows,state.error.index)||
         rows[first-1]?.op!=="geology.check"||write(rows[first-1]))){
        say("本组预检步骤已改变。请先定位原核对节点，未重发写入。");
        return;
      }
      let current = state;
      function publish(changes) {
        current = {...current,...changes};
        if(alive.current) update(current);
      }
      function halt(index,reason) {
        publish({active:0, stop:{index,end:last,reason}, error:null, retry:0,resumeEnd:0});
        focus(index);
      }
      function failed(error, index, receipt=null) {
        const i = !receipt && Number.isInteger(error.index) && error.index>0 && error.index<=count ? error.index : index;
        const detail = {...error,index:i};
        const row=rows[i-1],writing=write(row);
        blockCommand(row,detail);
        const beforeWrite=preflightFailure(error,row.op);
        const stale=(staleCheck(error)||beforeWrite)&&priorReady(rows,i);
        record(writing?"write":localOnly(row)?"local":"read",row,error,checkWrite(error,writing,row.op));
        const recoverable = !commandAdvice(row,error) && !stale && !(writing&&(topsIssue(error)||logsIssue(error)||faultsIssue(error,rows[i-1].params.kind))) && !error.committed && (!disconnected(error.code)||error.code==="BRIDGE_OFFLINE") && error.code!=="REPEAT_CONFIRM_REQUIRED" &&
          (beforeWrite||!uncertain(error.code,writing)) && error.retryable!==false;
        // A later invalid parameter can block an entire segment before its
        // first step. Focus the bad field, but resume at the unsubmitted step.
        const pausedHere = single && state.stop?.index===index;
        const stop = recoverable && !receipt && (!single || pausedHere) ?
          {index,end:pausedHere?state.stop.end:last,reason:"预检暂停"} : null;
        publish({error:detail, retry:recoverable && receipt ? i : 0, stop, active:0,resumeEnd:last,
          ...(error.code==="SESSION_EXPIRED"?{completed:[]}:{}),
          ...(stale?{completed:current.completed.filter(k=>k!==stale)}:{}),
          ...((!beforeWrite&&uncertain(error.code,writing))||error.committed?{completed:current.completed.filter(k=>k<index)}:{}),
          history:[...current.history,{time:time(),index:i,op:rows[i-1].op,ok:false,error:detail,...receipt}]});
        focus(i);
        if(disconnected(error.code)){
          setConn({ok:false,error:detail});
          show({mode:"debug",data:{ok:false,error:detail}});
        }
      }
      const skipFirst = mode==="continue" || single;
      // A declared preflight depends on this session's ready receipt. Stop
      // before the import even when the user removes the saved breakpoint.
      const breakpoint = rows.findIndex((s,k)=>k+1<=until && (
        (s.breakpoint && k+1>=first+(skipFirst?1:0)) || (k+1>first&&
          (guardedWrite(s)||s.op==="geology.import"&&(groupCheck(rows,k+1)||followingExport(rows,k+1)>0)))))+1;
      if (breakpoint===first) return halt(first,"断点");
      const through = breakpoint ? breakpoint-1 : until;
      const writes = rows.slice(first-1,through).some(write);
      if(writes && pending) {
        say("此前写入的结果未确认。请先核实原对象并重置调试。");
        return;
      }
      const blocked=rows.slice(first-1,through).findIndex((s,k)=>restriction(first+k,first));
      if(blocked>=0){
        focus(first+blocked);say(restriction(first+blocked));return;
      }
      if(!available(first,through)) {
        say("当前区间需要连接目标工程。写入操作还需要工程可写。");
        return;
      }
      let steps;
      try {
        // A malformed future draft must not block an unrelated single step.
        steps = toSteps(rows,true);
        steps.splice(first-1,through-first+1,...toSteps(rows.slice(first-1,through)));
      } catch(e) {
        const index = first+e.index-1;
        return failed({code:"INVALID_ARGUMENT",index,message:"请检查第 "+index+" 步的 JSON 参数。"},first);
      }
      const invalid = checkNative(steps.slice(0,through).map((s,k)=>k+1>=first?s:{op:s.op,params:{}}));
      if(invalid) return failed(invalid.error, first);
      for(let i=first;i<=through;i++){
        for(const ref of links(steps[i-1].params)){
          if(!Number.isInteger(ref)||ref<1||ref>=i)
            return failed({code:"INVALID_REFERENCE",index:i,message:"请重新绑定有效的上游对象。"},first);
          if(ref<first && !current.completed.includes(ref))
            return failed({code:"MISSING_DEPENDENCY",index:i,message:"请先运行第 "+ref+" 步并核对回执。未自动补跑上游。",source:ref},first);
        }
      }
      const probes=probePrompt(rows.slice(first-1,through));
      if(writes){
        const scope = first===through ? "第 "+first+" 步" : "第 "+first+" 至 "+through+" 步";
        const markers=topsWrite(rows[first-1])&&latest[priorCheck(rows,first)]?.marker_summary;
        const scopeNote=faultsWrite(rows[first-1])?faultPrompt(latest[priorCheck(rows,first)]):
          logsWrite(rows[first-1])?logPrompt(latest[priorCheck(rows,first)]):
          markers?"井分层预检共 "+markers.picks+" 个实测点，缺失的井层组合不补点。":"";
        const warning = mode==="repeat" ? "此操作已成功提交过，重复执行可能产生额外对象、文件或任务。确认重新执行？" :
          "将修改模型、文件或任务状态。各步独立提交，已完成步骤不会自动回滚。确定发送到 Petrel 逐项确认？";
        if(!window.confirm("当前工程为 "+projectName+"。"+scope+"。"+scopeNote+probes+approvalHint+warning)) return;
      }else if(probes&&!window.confirm("当前工程为 "+projectName+"。"+probes+"继续运行所选步骤？"))return;
      const payload = wireSteps(steps);
      for(let i=first;i<=through;i++){
        if(!alive.current) return;
        if(pause.current) return halt(i,"手动暂停");
        const gate=handoffGate(rows,i,current);
        if(gate){say(gate);return halt(i,"等待交接核对")}
        publish({active:i,stop:null,error:null,retry:0});
        focus(i);
        const submitted = write(rows[i-1]) ? {index:i,op:rows[i-1].op,at:Date.now()} : null;
        if(submitted)rememberWrite(agent,submitted);
        let response;
        try {
          response = await api("debug",agent,{
            project:sessionProject||"", read_only:!write(rows[i-1]), steps:payload,
            ...(current.supportsInvalidation && current.invalidateFrom?{invalidate_from:current.invalidateFrom}:{}),
            session:current.session,index:i,end:through,repeat:mode==="repeat"
          });
        } catch(e) {
          if(submitted && alive.current) requireReview(submitted);
          if(alive.current) failed({code:"HTTP_ERROR",message:e.message},i);
          return;
        }
        if(!alive.current) return;
        const receipt = response?.steps?.[0];
        const completed = response?.completed;
        const hasSession = typeof response?.session==="string" && !!response.session;
        const requestedCase=caseWrite(rows[i-1].op) && caseTarget(rows[i-1].params.case_id,current);
        if(typeof response?.ok!=="boolean" ||
            (response.ok && submitted && inventoryOnly(receipt?.result)) ||
            (response.ok && requestedCase && requestedCase!==receipt?.result?.id) ||
            (hasSession && (!Array.isArray(completed) || (current.session && current.session!==response.session))) ||
            (receipt && (!hasSession || response.executed!==true || response.steps.length!==1 ||
              receipt.index!==i || receipt.op!==rows[i-1].op || receipt.ok!==response.ok ||
              (receipt.ok && (!Object.hasOwn(receipt,"result") || !completed.includes(i))))) ||
            (!receipt && (response.ok || response.executed))) {
          if(submitted)requireReview(submitted);
          return failed({code:"INVALID_RECEIPT",message:"回执与目标步骤不符，已停止。"},i);
        }
        const row=rows[i-1];
        if(response.ok&&row.params.kind==="faults"&&["geology.import","geology.check"].includes(row.op)){
          const data=receipt.result;
          // Both the generic map and native interpretation use ocean.tsv.
          // Require the native projection identity as well as the map hash.
          const map=current.history.filter(h=>h.ok&&h.index<i&&current.completed.includes(h.index)&&
            h.result?.kind==="surfaces"&&h.result.run_id===data?.run_id&&
            rows[h.index-1]?.params.dataset===row.params.dataset).pop()?.result;
          const same=data?.kind==="faults"&&(!row.params.checkpoint||row.params.checkpoint===data.run_id)&&
            (!map||(map.sha256===data.sha256&&(!map.group_sha256||map.group_sha256===data.group_sha256)));
          if(submitted&&(!same||!verifiedFaults(data)||!sameFaults(data,latest[priorCheck(rows,i)]))){
            requireReview(submitted);
            return failed({code:"IMPORT_UNVERIFIED",message:"原生断层的批次、解释目录、棒点数或 XYZ 偏差未核实。请在原工程只读核对，勿重复导入。"},i);
          }
          if(!submitted&&!inventoryOnly(data)&&(!same||
             ((row.params.expect==="ready"||data.transfer_status==="ready")&&!readyFaults(data))||
             ((row.params.expect==="verified"||data.transfer_status==="verified")&&!verifiedFaults(data)))){
            return failed({code:"FAULTS_RECEIPT",message:"原生断层回执不完整或与本批次归档不符。请核对解释目录、断层棒和 XYZ 偏差。"},i);
          }
        }
        if(response.ok&&row.params.kind==="logs"&&["geology.import","geology.check"].includes(row.op)){
          const data=receipt.result;
          const expected=row.params.checkpoint;
          const same=data?.kind==="logs"&&(!expected||data.run_id===expected);
          if(submitted&&(!same||!verifiedLogs(data)||!sameLogs(data,latest[priorCheck(rows,i)]))){
            requireReview(submitted);
            return failed({code:"IMPORT_UNVERIFIED",message:"测井曲线的摘要、数量、原生 MD 索引或回读误差未核实。请在原工程只读复查，勿再次导入。"},i);
          }
          if(!submitted&&!inventoryOnly(data)&&(!same||
             (row.params.expect==="ready"&&(data.ready!==true||data.transfer_status!=="ready"||!validLogs(data)))||
             ((row.params.expect==="verified"||data.transfer_status==="verified")&&!verifiedLogs(data)))){
            return failed({code:"LOGS_RECEIPT",message:"测井曲线回执不完整或与所选批次不符。请核对实际版本、井数、样本和原生 MD 索引。"},i);
          }
        }
        if(submitted){
          if(!response.ok && (!response.error?.code || checkWrite(response.error,true,row.op)))
            requireReview(submitted);
          else rememberWrite(agent,null);
        }
        if(hasSession){
          // An older server may still list a removed sibling. Never promote
          // those positions back to valid upstream object IDs in this editor.
          const valid = current.completed.filter(k=>completed.includes(k) && (!receipt || k<i));
          if(response.ok)valid.push(i);
          publish({session:response.session,completed:valid,invalidateFrom:0,
            supportsInvalidation:response.supports_invalidation===true});
        }
        if(!response?.ok) return failed(response?.error || receipt?.error ||
          {code:"INVALID_RECEIPT",message:"没有收到有效的调试回执。"},i,receipt);
        record(submitted?"write":localOnly(row)?"local":"read",row,null,!!outcome(row.op,receipt.result).review);
        publish({history:[...current.history,{...receipt,time:time()}],active:0});
        if(inventoryOnly(receipt.result) && rows.slice(i,through).some(write)) {
          say(inventoryNote);
          return halt(i+1,"只读盘点");
        }
      }
      if(breakpoint) return halt(breakpoint,rows[breakpoint-1].breakpoint?"断点":
        guardedWrite(rows[breakpoint-1])?groupLabel(rows[breakpoint-1].params.kind)+"写入前核对":"本组写入前核对");
      if(mode==="checkApproval"){
        const at=state.error.index;
        const check=current.history[current.history.length-1]?.result;
        if(inventoryOnly(check)||check?.transfer_status!=="ready"||check.ready!==true||
           handoffGate(rows,at,current)||(guardedWrite(rows[at-1])&&optionalReady(rows,at,current))){
          say("未核实当前批次可导入。请核对本组回执，未重发写入。");
          return publish({active:0,stop:null,error:null,retry:0,resumeEnd:0});
        }
        focus(at);
        return publish({active:0,stop:null,error:null,retry:at,resumeEnd:state.resumeEnd});
      }
      if(mode==="step" && first<last) return halt(first+1,"单步暂停");
      if(repair && first<last) return halt(first+1,mode==="retry"?"重试完成":"重新执行完成");
      publish({stop:null,active:0,resumeEnd:0});
    });
  }
  return {
    latest, write, restriction, approvalHint, readCase:project ? readCase : null,
    open, toggle, state, reset, edit, run, range, start, end, available, focus, pending, reviewed,
    selected:idx+1, pause:()=>{pause.current=true; say("将在当前步骤返回后暂停。")},
  };
}

export function Breakpoint({number, enabled, toggle}) {
  const label=(enabled?"取消":"设置")+"第 "+number+" 步断点";
  return <button type="button" className={"pt-breakpoint"+(enabled?" on":"")}
    title={label} aria-label={label} aria-pressed={!!enabled}
    onClick={event=>{event.stopPropagation();toggle()}}><i/></button>;
}

const metricNames = {
  active_cells:"活动网格", total_cells:"总网格", inverted_cells:"倒置网格",
  porosity_mean:"平均孔隙度", porosity_min:"最低孔隙度", porosity_max:"最高孔隙度",
  active_columns:"有效柱", thin_pillars:"薄层柱", nz:"分层数", shared_xy:"同坐标井组",
  wells:"井数", stations:"测站", trajectories:"轨迹", invalid_stations:"异常测站",
  faults:"断层", fault_segments:"断层交线段", sticks:"断层线", intersections:"交点",
  samples:"样本数", rows:"记录", curves:"曲线", markers:"分层点", files:"文件数",
  passed:"质检", min_thickness_m:"最小厚度 (m)", bulk_volume_m3:"总体积 (m³)",
};
export function StageResult({result,title}){
  const summary=result?.summary;
  if(inventoryOnly(result))return <div className="pd-summary pd-transfer">
    {title&&<strong>{title}</strong>}<b className="pd-review">{inventoryNote}</b>
    <TopCounts result={result}/><LogCounts result={result}/><FaultCounts result={result}/>
  </div>;
  if(!summary&&!result?.transfer_status&&!result?.marker_summary&&!result?.log_summary&&!result?.fault_summary)return null;
  if(result?.transfer_status||result?.marker_summary||result?.log_summary||result?.fault_summary){
    const invalid=result.kind==="faults"?!(readyFaults(result)||verifiedFaults(result)):
      result.kind==="logs"&&(result.transfer_status==="ready"?
      result.ready!==true||!validLogs(result):!verifiedLogs(result));
    const state=invalid||result.transfer_status==="verified" && (result.verified!==true||result.content_matches===false) ? "review":result.transfer_status||"review";
    const text=state==="verified"?"同批次对象已回读":state==="ready"?"核对通过，尚未导入":"尚未满足导入条件";
    const stations=state==="verified"&&result.kind==="wells"&&Array.isArray(result.objects)&&
      result.objects.every(w=>w.working_verified&&Number.isInteger(w.md_samples))?
        result.objects.reduce((sum,w)=>sum+w.md_samples,0):0;
    const reason=result.blocked_code==="GEOLOGY_INITIAL_DIRTY"?"工程已有未保存的修改，请保留原工程并另开空白工程。":
      result.crs_issue?"无法读取坐标系信息 "+result.crs_issue+"，请在独立工程复核坐标系和原生单位。":result.blocked_reason;
    return <div className="pd-summary pd-transfer">
      {title&&<strong>{title}</strong>}
      <b className={state==="review"?"pt-red":""}>{text}</b>
      {state==="verified"&&Array.isArray(result.objects)&&<span>{result.objects.length} 个对象</span>}
      <TopCounts result={result}/><LogCounts result={result}/><FaultCounts result={result}/>
      {stations>0&&<span>工作轨迹双路抽查 {stations.toLocaleString("zh-CN")} 个测站</span>}
      {result.resampled&&<span>已两次核对工程清单</span>}
      {result.crs_status==="unset"&&<span>未指定坐标系，请核对本地坐标含义</span>}
      {Number.isFinite(result.records)&&<span>{result.records.toLocaleString("zh-CN")} 条记录</span>}
      {result.exchange_repaired&&<span>已重建本组交换副本并核实摘要</span>}
      {state==="review"&&<span>{reason||"请检查工程、坐标、单位及同批次回执。"}</span>}
      {state==="review"&&result.kind==="tops"&&<TopsIssue code={topsIssue({check:result})}/>}
      {state==="review"&&result.kind==="logs"&&<LogsIssue code={logsIssue({check:result})}/>}
      {state==="review"&&result.kind==="faults"&&<FaultsIssue code={faultsIssue({check:result})}/>}
    </div>
  }
  const fields = typeof summary==="string"?[["",summary]]:Object.entries(summary)
    .filter(([,value])=>["number","string","boolean"].includes(typeof value))
    .sort(([a],[b])=>Number(!!metricNames[b])-Number(!!metricNames[a])).slice(0,4);
  const warnings = Array.isArray(result.warnings)?result.warnings:Array.isArray(summary.warnings)?summary.warnings:[];
  return <div className="pd-summary">
    {title&&<strong>{title}</strong>}
    {Number.isFinite(result.elapsed_s)&&<span>{+result.elapsed_s.toFixed(2)} 秒</span>}
    {fields.map(([k,v])=><span key={k}>{metricNames[k]||k} <b>
      {typeof v==="boolean"?(v?"通过":"未通过"):typeof v==="number"?v.toLocaleString("zh-CN",{maximumFractionDigits:5}):v}
    </b></span>)}
    {warnings.length>0&&<details onClick={e=>e.stopPropagation()}><summary>{warnings.length} 条质检提示</summary>
      {warnings.map((item,i)=><div key={i}>{String(item)}</div>)}
    </details>}
  </div>
}

function Elapsed({index}){
  const [since]=useState(Date.now),[seconds,setSeconds]=useState(0);
  useEffect(()=>{
    const timer=setInterval(()=>setSeconds(Math.floor((Date.now()-since)/1000)),1000);
    return ()=>clearInterval(timer);
  },[since]);
  return <>运行第 {index} 步 · {Math.floor(seconds/60)} 分 {seconds%60} 秒</>
}

function ReceiptEvent({item,title,focus,writing}){
  const [expanded,setExpanded]=useState(false);
  const review=checkWrite(item.error,writing,item.op);
  const state=item.ok ? outcome(item.op,item.result) : null;
  return <details onToggle={event=>setExpanded(event.currentTarget.open)}>
    <summary><time>{item.time}</time> · 第 {item.index} 步 {title}
      <b className={!item.ok?"pt-red":state.review?"pd-review":""}>
        {item.ok?state.label:preflightFailure(item.error,item.op)?"预检未通过 · 未提交":failureLabel(item.error,review)}
      </b></summary>
    {expanded&&<><button onClick={()=>focus(item.index)}>定位此节点</button>
      <StageResult result={item.result||item.error?.check}/>
      <TopsIssue code={topsIssue(item.error)}/>
      <LogsIssue code={logsIssue(item.error)}/>
      <FaultsIssue code={faultsIssue(item.error)}/>
      <ProjectResult op={item.op} result={item.result}/>
      <pre>{JSON.stringify(item,null,2)}</pre></>}
  </details>
}

export function Debugger({debug, rows, names, issue}) {
  const {state, start, end, range, selected, focus, run, available, pending} = debug;
  const {completed, active, history, error, stop, retry} = state;
  const count=rows.length;
  const cursor=stop?.index || (selected>=start && selected<=end ? selected : start);
  const last=stop?.end || end;
  const options=rows.map((s,i)=><option key={i} value={i+1}>{i+1}</option>);
  const title = i=>rows[i-1]?[nodeTitle(rows[i-1],names),transferLabel(rows[i-1])].filter(Boolean).join(" · "):"";
  const target=error&&rows[error.index-1]?.params, check=error?.check;
  const op=error&&rows[error.index-1]?.op;
  const beforeWrite=preflightFailure(error,op);
  const review=error&&checkWrite(error,debug.write(rows[error.index-1]),op);
  const awaiting=completed.filter(i=>outcome(rows[i-1].op,debug.latest[i]).review).length;
  const damaged=error?.code==="EXCHANGE_DAMAGED"?target?.kind:
    check?.blocked_code==="GEOLOGY_PRIOR_SOURCE"?({Map:"surfaces",Wells:"wells",Grid:"grid",Tops:"tops",Logs:"logs",Faults:"faults"})[check.blocked_target]:null;
  const topsError=topsIssue(error),logsError=logsIssue(error),faultsError=faultsIssue(error,target?.kind);
  const recheck=(topsError||logsError||faultsError) && (rows[error.index-1].op==="geology.check"?error.index:priorReady(rows,error.index));
  const approval=["APPROVAL_TIMEOUT","APPROVAL_OWNER_UNAVAILABLE"].includes(error?.code)&&!review;
  const reapprove=(approval||staleCheck(error)||beforeWrite)&&priorReady(rows,error.index);
  const source=damaged&&followingExport(rows,error.index);
  const repair=damaged&&(target?.checkpoint||source>0)&&rows.findIndex(({op,params},i)=>i>=source&&i<error.index-1&&op==="geology.check"&&
    params.dataset===target.dataset&&params.checkpoint===target.checkpoint&&params.kind===damaged&&
    (error.code==="EXCHANGE_DAMAGED"?params.expect!=="verified":params.expect==="verified"))+1;
  return <><style>{debugCSS}</style>
    {(debug.open || pending) && <div className="pt-debug" role="region" aria-label="流程调试">
      {pending && <div role="alert" aria-label="待核实写入">
        <strong className="pt-red">{new Date(pending.at).toLocaleString()} · 原第 {pending.index} 步 {names[pending.op]||pending.op} 的写入结果未确认</strong>
        <div>{pending.op==="geology.import"?
          "请先检查原工程是否有残留对象，按原批次运行只读「核对 Petrel 导入」。请勿重复导入。":
          "请先核对原工程、输出和任务状态，避免重复提交。"}可在调试中选取只读节点并点击「仅运行当前」。</div>
        <button className="pt-button" onClick={debug.reviewed}>已核实，重置调试</button>
      </div>}
      {debug.open && <>
      <div className="pd-line">
        <span className="pd-state" role="status">
          {active?<Elapsed key={active} index={active}/>:stop?stop.reason+" · 第 "+stop.index+" 步前":
           error?"第 "+error.index+" 步"+(review?failureLabel(error,true):"未完成"):retry?"等待手动重试第 "+retry+" 步":history.length?"本次执行结束":"调试就绪"}
        </span>
        {active>0&&debug.write(rows[active-1])&&<span className="pd-review">{debug.approvalHint}</span>}
        {awaiting>0&&<span className="pd-review">{awaiting} 项待核实</span>}
        <progress max={count||1} value={completed.length} aria-label="已收到回执的步骤"/>
        <span>{completed.length} / {count}</span>
        {stop&&<button className="pt-primary" disabled={!!debug.restriction(cursor)} onClick={()=>run("continue",cursor,last)}>继续</button>}
        <button className="pt-button" disabled={!available(cursor,cursor)} title={"仅执行第 "+cursor+" 步，然后暂停"}
          onClick={()=>run("step",cursor,last)}>单步</button>
        <button className="pt-button" disabled={!available(selected,selected)}
          onClick={()=>run("only",selected,selected)}>仅运行当前</button>
      </div>
      <div className="pd-line pd-range">
        <span>起止步骤</span>
        <select aria-label="起始步骤" value={start} onChange={e=>range([+e.target.value,Math.max(end,+e.target.value)])}>{options}</select>
        <span>至</span>
        <select aria-label="结束步骤" value={end} onChange={e=>range([Math.min(start,+e.target.value),+e.target.value])}>{options}</select>
        <button className="pt-button" disabled={!start} onClick={()=>run("range",start,end)}>运行区间</button>
        {pending?<span className="pd-hint">核实前已暂停工程写入</span>:state.session||error?<button className="pd-hint" onClick={()=>{
          if(window.confirm("清除本次调试会话、回执和进度？已提交的操作不会撤销，重新执行前请先核实原对象。"))debug.reset()
        }}>重置调试</button>:<span className="pd-hint">断点在执行前暂停</span>}
      </div>
      {error&&<div className="pd-error" role="alert">
        <strong>{error.code}</strong> {issue(error)} {error.target&&<small>({error.target})</small>}
        <button onClick={()=>focus(error.index)}>定位第 {error.index} 步</button>
        {beforeWrite&&<div>写入前的{error.preflight_op==="bridge.info"?"桥接检查":"分组核对"}未通过，本次未提交。请检查原工程与同批次文件。</div>}
        {approval&&<div>{error.code==="APPROVAL_TIMEOUT"?"确认已超时":"确认窗口不可用"}，第 {error.index} 步未提交。{debug.approvalHint}</div>}
        {reapprove>0&&!recheck&&<div>请先只读核对本组，再单独重试原步骤。
          <button className="pt-button" disabled={!available(reapprove,reapprove)}
            onClick={()=>run("checkApproval",reapprove,reapprove)}>仅复查第 {reapprove} 步</button>
        </div>}
        <TopsIssue code={topsError}/>
        <LogsIssue code={logsError}/>
        <FaultsIssue code={faultsError}/>
        {check&&<StageResult result={check}/>}
        {recheck>0&&<button className="pt-button" disabled={!available(recheck,recheck)}
          onClick={()=>run("retry",recheck,recheck)}>仅复查第 {recheck} 步{groupLabel(rows[recheck-1].params.kind)}</button>}
        {repair>0&&<button className="pt-button" disabled={!available(repair,repair)} onClick={()=>run("only",repair,repair)}>
          仅核对第 {repair} 步并修复交换副本</button>}
        {error.source&&<button onClick={()=>focus(error.source)}>查看上游第 {error.source} 步</button>}
        {(review||["CASE_PROJECT_UNSAVED","CASE_NOT_RUNNABLE","CASE_NOT_EXPORTABLE","CASE_RUNNING"].includes(error.code))&&caseWrite(rows[error.index-1].op)&&
          <CaseReview source={error} id={caseTarget(target.case_id,state)} read={debug.readCase}/>}
        {error.code==="REPEAT_CONFIRM_REQUIRED"&&<button className="pt-button"
          onClick={()=>run("repeat",error.index,error.index)}>确认重新执行第 {error.index} 步</button>}
      </div>}
      {retry>0&&!recheck&&<button className="pt-button" disabled={!available(retry,retry)}
        onClick={()=>run("retry",retry,retry)}>仅重试第 {retry} 步</button>}
      {!!history.length&&<details className="pd-history">
        <summary>运行记录与回执 · {history.length} 条</summary>
        <div className="pt-scroll">
          {[...history].reverse().map((item,i)=><ReceiptEvent key={history.length-i}
            item={item} title={title(item.index)} focus={focus} writing={debug.write(rows[item.index-1])}/>)}
        </div>
      </details>}
      </>}
    </div>}
  </>;
}
