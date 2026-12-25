import {inspectProject} from "./caseData.js";

const React=window.QwenPaw.host.React;
const {useState,useEffect,useRef}=React;

const hints={
  COMMAND_UNSAFE_PROBE:"该命令 ID 的检查已在请求发往 Petrel 前被阻止。请更换目标，不要改用执行命令绕过检查。",
  COMMAND_CONTEXT_UNAVAILABLE:"无法取得命令上下文，不能据此判断命令已禁用。请在 Petrel 核对当前选择与工程状态。",
  COMMAND_STATE_CHANGED:"工程或未保存标记发生变化，无法仅凭标记确定原因。请先核对原工程，不要重发命令。",
  COMMAND_STATE_UNVERIFIED:"工程状态无法核实，或已有未保存的改动。请先核对原工程，不要重发命令。"
};
export const commandProbe=row=>row?.op==="commands.check";
export const probeWarning="检查上下文不会调用目标命令，但 Petrel 可能因此出现未保存标记。请先保存工作并核实目标工程。";
const invokeWarning="在 Petrel 弹出执行确认框前，检查命令上下文就可能触发未保存标记。";
export const registrationNote="命令目录仅说明宿主已登记这些 ID，未检查当前上下文，也不保证可以调用。";
export const checkedCommand=result=>result?.verified===true&&result.invoked===false&&
  typeof result.enabled==="boolean"&&typeof result.supported==="boolean";
export function commandAdvice(row,error) {
  return (commandProbe(row)||row?.op==="commands.invoke")&&Object.hasOwn(hints,error?.code)
    ?hints[error.code]:"";
}
export function probePrompt(rows) {
  const count=rows.filter(commandProbe).length;
  return (count?"含 "+count+" 个命令检查步骤。"+probeWarning:"")+
    (rows.some(row=>row.op==="commands.invoke")?invokeWarning:"");
}

// Store the actual fault and target in this page only. A local plan, connection
// refresh or unrelated debugger step must not silently authorize the same probe.
export function useCommandHolds(project,pid) {
  const [holds,change]=useState([]);
  function blockCommand(row,error) {
    if(!commandAdvice(row,error))return;
    const id=row.params.command_id;
    if(typeof id!=="string"||!id.trim()||error.target&&error.target!==id)return;
    change(old=>[...old.filter(x=>x.project!==project||x.pid!==pid||x.id!==id),{id,error,project,pid}]);
  }
  const commandHold=row=>(commandProbe(row)||row?.op==="commands.invoke")&&
    holds.find(x=>x.id===row.params.command_id&&x.project===project&&x.pid===pid);
  return {commandHold,blockCommand};
}

export function CommandNotice({row,result,error,agent,api,project,pid,job,observe}) {
  const [review,setReview]=useState(null);
  const pending=useRef(null);
  const id=row.params.command_id;
  useEffect(()=>{
    setReview(null);
    return ()=>{
      pending.current?.abort();
      pending.current=null;
    }
  },[project,pid,id,error]);
  const advice=commandAdvice(row,error);
  const sameTarget=typeof id==="string"&&!!id.trim()&&error?.target===id;
  const canReview=sameTarget&&!!project&&Number.isSafeInteger(pid)&&pid>0;
  const check=commandProbe(row);
  const info=check&&result?.command_id===id&&checkedCommand(result)?result:null;
  function inspect() {
    if(!canReview||pending.current)return;
    job("只复查工程",async()=>{
      const controller=new AbortController();
      pending.current=controller;
      const {signal}=controller;
      setReview(null);
      try {
        const dirty=await inspectProject(api,agent,project,pid,signal);
        if(signal.aborted)return;
        if(dirty===null)throw Error("无法读取工程的未保存标记。");
        observe(dirty);
        setReview({error,ok:true,text:"已复查原工程（PID "+pid+"） · 当前"+(dirty?"有未保存状态":"未见未保存标记")+"。未重发命令，也未保存、撤销或清除标记。"});
      } catch(e) {
        if(!signal.aborted)setReview({error,text:e.message+" 未核实原工程，未重发命令。"});
      } finally {
        if(pending.current===controller)pending.current=null;
      }
    });
  }
  return <section className="pt-tip" aria-label="命令安全提示" style={{overflowWrap:"anywhere"}}>
    <div>{row.op==="commands.list"?registrationNote:check?probeWarning:
      "执行命令需另行确认。"+invokeWarning}</div>
    {check&&<div>「校验本步」只校验参数，不检查 Petrel 上下文。</div>}
    {!advice&&info&&<div>本次检查 · {info.enabled?"上下文已启用":"当前未启用"} · {info.supported?"支持直接调用":"不支持直接调用"} · 未执行</div>}
    {advice&&<div role="alert">
      <b>{error.code}</b>
      <div>原命令 ID · {error.target||id}</div>
      <div>{advice}</div>
      {error.code!=="COMMAND_UNSAFE_PROBE"&&(canReview?
        <button type="button" className="pt-button" onClick={inspect}>只复查工程</button>:
        <div>无法匹配原命令、工程或进程，请核对原目标。</div>)}
    </div>}
    {review&&review.error===error&&<div role={review.ok?"status":"alert"}>{review.text}</div>}
  </section>
}
