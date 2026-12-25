import {inventoryNote,inventoryOnly,topsIssue} from "./transfer.jsx";
import {checkedCommand,registrationNote} from "./commandSafety.jsx";
import {logsIssue,validLogs,verifiedLogs} from "./logs.jsx";
import {faultsIssue,readyFaults,verifiedFaults} from "./faults.jsx";
// Transport success proves that a request returned. The native operation
// determines whether that receipt also verifies the result in the project.
const React = window.QwenPaw.host.React;
const {useState} = React;
const text = value => typeof value === "string" ? value.trim() : "";
const count = n => n.toLocaleString("zh-CN");
const waiting = (label,note) => ({label,note,review:true});
const verified = {label:"已回读验证"};
const returned = {label:"已完成"};
export const caseWrite = op => op==="cases.run" || op==="cases.export";

export function outcome(op,result) {
  const r=result||{};
  if (caseWrite(op)) {
    if (op==="cases.run" && r.status==="run_requested")
      return waiting("模拟已提交","请核对模拟器队列和本次运行日志，避免重复提交。");
    if (op==="cases.export" && r.status==="export_requested")
      return waiting("导出已请求","请核对输出目录和文件更新时间，避免覆盖已有文件。");
    return waiting("提交状态待核实","请先核对原方案，避免重复提交。");
  }
  if (op==="workflows.run")
    return waiting(r.status==="runner_returned"?"工作流已返回":"工作流待核实",
      "请在 Petrel 核对输出对象、文件和消息日志。重新读取流程定义不能验证输出。");
  if (op==="commands.invoke")
    return waiting(r.invoked===true?"命令已触发":"命令待核实","请检查 Petrel 窗口、所选对象和输出文件。");
  if (op==="commands.list")return {label:"已读取登记目录",note:registrationNote};
  if (op==="commands.check") {
    if(!checkedCommand(r))
      return waiting("检查状态待核实","命令上下文回执不完整，不能据此判断是否可用。");
    if(!r.supported)return waiting("不支持直接调用 · 未执行","请在 Petrel 核实该命令的操作方式。");
    if(!r.enabled)return waiting("当前未启用 · 未执行","请核对 Petrel 对象和当前选择。");
    return {label:"命令可用 · 未执行",note:"本次检查时上下文已启用，支持直接调用。实际执行需另行确认。"};
  }
  if (op==="workflows.describe" && typeof r.valid==="boolean")
    return r.valid ? {label:"已读取工作流定义",note:"只检查流程定义和引用变量。输出需另行核对。"} :
      waiting("工作流定义无效","请在 Petrel 工作流编辑器中检查和修复定义。");
  if (op==="steps.run" || r.requires_result_check===true)
    return waiting(r.invoked===true?"原生步骤已调用":"原生步骤待核实","请在 Petrel 核对目标对象和步骤输出。");
  if (op==="geology.check" || op==="geology.import") {
    if (inventoryOnly(r)) return waiting("仅盘点目录",inventoryNote);
    if (r.kind==="faults" && !(verifiedFaults(r)||op==="geology.check"&&readyFaults(r)))
      return waiting("原生断层待核实","请核对解释目录、断层棒、点数及 XYZ 偏差。");
    if (r.kind==="logs" && !(verifiedLogs(r)||op==="geology.check"&&r.transfer_status==="ready"&&r.ready===true&&validLogs(r)))
      return waiting("测井曲线待核实","请核对同一批次的样本数、版本及回读误差。");
    if (r.transfer_status==="verified" && r.verified===true && r.content_matches!==false) return verified;
    if (op==="geology.check" && r.transfer_status==="ready") return {label:"可导入"};
    return waiting("工程待核实","请查看原工程和同批次导入核对回执。");
  }
  if (op==="surfaces.plane" || op==="properties.derive")
    return r.verified===true ? verified :
      waiting("调用已完成 · 待核实","缺少原生回读证明，请先检查新对象，避免重复创建。");
  if (op==="cases.series" && r.full_stats===true)
    return {label:"全曲线统计",note:"原始单位未核实。统计包含零值，均值按有效样本计算。"};
  if (op==="cases.status")
    return r.verified===true && r.status==="inspected" ? {label:"已查询方案状态"} :
      waiting("方案状态待核实","请在 Petrel 核对实际运行状态。");
  if (op==="steps.validate" && r.valid===true && r.executed===false)
    return {label:"参数有效 · 未执行"};
  return returned;
}

export function failureLabel(error,review=false) {
  if(topsIssue(error)) return "井分层核对未通过";
  if(logsIssue(error)) return "测井曲线核对未通过";
  if(faultsIssue(error)) return "原生断层核对未通过";
  if(error?.code==="GEOLOGY_IMPORT_ERROR") return "导入异常 · 待查残留";
  if(error?.committed) return "已提交 · 回读未通过";
  if(error?.code==="COMMIT_UNVERIFIED") return "提交或回读待核实";
  if(error?.code==="IMPORT_UNVERIFIED") return "导入核对未通过";
  if(error?.code==="GEOLOGY_NOT_READY" || error?.code==="GEOLOGY_PRIOR_MISMATCH")
    return "工程核对未通过";
  if(error?.code==="REPEAT_CONFIRM_REQUIRED") return "已阻止重复提交";
  if(error?.submitted===false) return "未提交";
  return review?"写入结果待核实":"失败";
}

const eclipseFields=[
  ["managed","Petrel 托管"],["restart","重启方案"],
  ["matrix_porosity","基质孔隙度"],["matrix_permeability_i","I 向渗透率"],
  ["matrix_permeability_j","J 向渗透率"],["matrix_permeability_k","K 向渗透率"],
  ["black_oil","黑油流体"],["compositional_fluid","组分流体"],["initial_condition","初始条件"],
  ["development_strategy","开发方案"],["show_console","显示控制台"],
  ["auto_load_results","自动载入结果"],["continue_on_validation_error","校验失败仍继续"],
];
const yes=value=>value===true?"是":value===false?"否":"未知";
export function CaseChecks({value}){
  const c=value?.eclipse_checks;
  if(!value?.simulator)return null;
  return <div className="pt-eclipse">
    <div>{value.simulator} · 已有工程文件 {yes(value.project_saved)} · 有导出路径 {yes(value.export_path_known)}</div>
    {value.project_saved===false&&value.export_path_known===false&&
      <div className="pt-red">工程未保存且无输出路径，已阻止提交或导出。请先核对目标工程和路径，修正后单独复查。</div>}
    {c&&<>
      {c.continue_on_validation_error===true&&<div className="pt-red">方案允许校验失败后继续，请先核对运行设置。</div>}
      <details><summary>查看方案配置</summary>
        {eclipseFields.map(([key,label])=><div key={key}>{label}　{yes(c[key])}</div>)}
        <p>这些标记表示能否读取到相应设置。重启、外部输入或非托管方案可能沿用其他来源。仍需核对实际文件及覆盖风险。</p>
      </details>
    </>}
  </div>;
}

function CaseSnapshot({value}) {
  const flag=(b,yes,no)=>b===true?yes:b===false?no:"未知";
  return <>
    <span>运行状态　<b>{flag(value.running,"运行中","未在运行")}</b></span>
    <span>方案结果　{flag(value.results_loaded,"已载入","未载入")}</span>
    <CaseChecks value={value}/>
    <span className="pd-note">已载入的结果可能来自旧任务。请以本次运行日志为准。</span>
  </>;
}

// Only an explicit click can request one cases.status. The snapshot stays
// attached to this exact receipt, never to the row number or saved workflow.
export function CaseReview({source,id,read}) {
  const [snapshot,save]=useState(null);
  if(!read || !text(id)) return null;
  const current=snapshot?.source===source && snapshot.id===id ? snapshot : null;
  const refresh=event=>{
    event.stopPropagation();
    save(null);
    read(id,update=>save({source,id,...update}));
  };
  return <div className="pd-case">
    <button className="pt-button" onClick={refresh}>只读查询模拟状态</button>
    <span role="status">{current?.time && "查询于 "+current.time}</span>
    {current?.error && <span role="alert" className="pt-red">{current.error} 请仅重查状态，勿重发原操作。</span>}
    {current?.result && <CaseSnapshot value={current.result}/>}
  </div>;
}

function OutputNames({outputs}) {
  // Workflow outputs are reference variables. Native step outputs are a
  // dictionary and may include a numerical result or an opaque object.
  if(!outputs || typeof outputs!=="object") return null;
  const entries=Array.isArray(outputs)?outputs.map(r=>[r?.name,text(r?.id)||"未返回对象 ID"]):Object.entries(outputs);
  if(!entries.length) return <span>未返回可展示的输出</span>;
  return <span>输出　{entries.slice(0,3).map(([name,value])=>{
    const v=typeof value==="object" ? text(value?.name)||text(value?.id)||"请在工程中查看" : String(value);
    return (text(name)||"未命名")+" "+v;
  }).join("、")}{entries.length>3?" 等 "+entries.length+" 项":""}</span>;
}

export function ProjectResult({op,result:r,title,readCase}) {
  if(!r || op.startsWith("geology.")) return null;
  const status=outcome(op,r);
  const stats=op==="properties.stats" || op==="properties.derive" ? r.stats : null;
  const area=op==="surfaces.area" && Number.isFinite(r.area);
  if(status===returned && !stats && !area) return null;
  return <div className="pd-summary pd-evidence">
    {title && <strong>{title} · {status.label}</strong>}
    {text(r.name) && <b>{r.name}</b>}
    {text(r.command_id) && <b>{r.command_id}</b>}
    {text(r.id) && <span>ID　{r.id}</span>}
    {stats && Number.isInteger(stats.visited_cells) && Number.isInteger(stats.total_cells) &&
      <span>{stats.partial?"前缀抽样":"回读格数"}　{count(stats.visited_cells)} / {count(stats.total_cells)}</span>}
    {stats && Number.isInteger(stats.valid) && <span>有效 {count(stats.valid)}</span>}
    {stats && Number.isInteger(stats.missing) && <span>缺失 {count(stats.missing)}</span>}
    {stats && Number.isFinite(stats.mean) && <span>均值 {stats.mean}</span>}
    {op==="surfaces.plane" && Number.isInteger(r.sample_count) && <span>节点 {count(r.sample_count)}</span>}
    {area && <span>{r.in_3d?"三维面积":"投影面积"}　{r.area}</span>}
    {r.unit==="Ocean native" && <span>Ocean 原生单位</span>}
    {(op==="workflows.run" || op==="steps.run") && <OutputNames outputs={r.outputs}/>}
    {status.note && <span className="pd-note">{status.note}</span>}
    {op==="cases.status" && <CaseSnapshot value={r}/>}
    {op==="cases.series"&&r.full_stats===true&&<><span>{r.metric} / {r.category}</span>
      <span>{r.first_date||"—"} 至 {r.last_date||"—"}</span>
      <span>样本 {r.total} · 有效 {r.valid} · 缺测 {r.missing} · 零值 {r.zeros} · 同刻 {r.duplicate_dates}</span>
      {r.state_counts?<><span>井状态码采样点数　{Object.entries(r.state_counts).filter(([,n])=>n>0)
        .map(([k,n])=>(k==="other"?"其他":k)+" × "+n).join("　")||"暂无有效值"}</span>
        <span>末值 {r.last??"—"} · 采样点数不代表时长</span></>:
        <span>最小 {r.min??"—"}　最大 {r.max??"—"}　均值 {r.mean??"—"}　末值 {r.last??"—"}</span>}
    </>}
    {caseWrite(op) && <CaseReview source={r} id={r.id} read={readCase}/>}
  </div>;
}
