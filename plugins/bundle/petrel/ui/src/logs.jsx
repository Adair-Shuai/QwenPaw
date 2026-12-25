const React=window.QwenPaw.host.React;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const digest=value=>typeof value==="string"&&/^[0-9a-f]{64}$/i.test(value);
const count=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString("zh-CN"):"—";
const versions=["PORO","LITH"];
const values={PORO:"孔隙度解释样本（0–1 小数）",LITH:"原始岩性代码（0 有效）"};
export const logUnits="PORO 为 0–1 小数，LITH 为原始岩性数值代码，0 有效。";
export const logsNote="先完成同批次的层面、井轨迹和网格三组交接。测井曲线无需井分层。仅用第 3 步已采纳的解释样本，按原测深交接，不补点。"+logUnits;
export const noLogs="第 3 步没有可用的 PORO 或 LITH 样本。请复查井名、测深范围和孔隙度单位后重新建模。";
export const logsWrite=row=>row?.op==="geology.import"&&row.params.kind==="logs";
export const logsIssue=error=>[error?.code,error?.check?.blocked_code].find(
  code=>typeof code==="string"&&/^(?:GEOLOGY_)?LOGS_/.test(code)
);

export function emptyLogs(logs){
  return logs?.pros?.samples===0&&logs?.lith?.samples===0;
}

// These counts are from the local interpretation stage, not the Petrel
// project. Missing curves are allowed and units follow the original decision.
export function LogSource({logs}){
  if(!logs?.pros&&!logs?.lith)return <div>请在导入前运行本组核对，确认实际可用井数与采样点。</div>;
  const ambiguous=logs.ambiguous_pros;
  const policy=({exclude:"隔离",mixed:"逐井设置",percent:"百分数",fraction:"小数"})[ambiguous?.action];
  return <details className="pg-details" open>
    <summary>本批次第 3 步采纳的资料</summary>
    {[["PORO",logs.pros],["LITH",logs.lith]].map(([key,v])=><div key={key}>
      <b>{key}</b>　{v?.samples===0?"无样本，省略此版本":v?count(v.wells)+" 口井 · "+count(v.samples)+" 个样本":"待核对"}
      {v&&<div>剔除 {count(v.rejected??0)} 行，重复 {count(v.duplicates??0)} 行，冲突 {count(v.conflicting_rows??0)} 行，未匹配 {count(v.unmatched_files??0)} 个文件。</div>}
    </div>)}
    {ambiguous?.wells>0&&<div>原单位不明的孔隙度涉及 {count(ambiguous.wells)} 口井，沿用「{policy||"原单位设置"}」。</div>}
    <div>各版本井数可能重叠。本表仅为本机统计，工程状态以核对结果为准。</div>
  </details>;
}

export function validLogs(data){
  const m=data?.log_summary, entries=m?.versions&&Object.entries(m.versions);
  return !!(data?.kind==="logs"&&digest(data.sha256)&&/^[a-f0-9]{16}$/.test(data.run_id||"")&&
    entries?.length&&entries.length<=2&&positive(m.wells)&&positive(m.curves)&&
    positive(m.samples)&&m.curves<=2048&&m.samples<=1000000&&m.wells<=m.curves&&
    entries.every(([code,row])=>versions.includes(code)&&positive(row?.wells)&&
      row.wells<=m.wells&&positive(row.samples)&&row.samples>=row.wells)&&
    entries.reduce((n,[,r])=>n+r.wells,0)===m.curves&&
    entries.reduce((n,[,r])=>n+r.samples,0)===m.samples&&
    data.records===m.samples&&digest(data.wells_sha256)&&digest(data.logs_sha256));
}

export function verifiedLogs(result){
  if(!validLogs(result)||result.inventory_only||result.transfer_status!=="verified"||
     result.verified!==true||result.content_matches!==true||!Array.isArray(result.objects))return false;
  const groups=result.log_summary.versions;
  return result.objects.length===Object.keys(groups).length&&
    ["id","curve","child_signature"].every(k=>new Set(result.objects.map(v=>v?.[k])).size===result.objects.length)&&
    result.objects.every(v=>v?.kind==="LOG"&&typeof v.id==="string"&&v.id.trim()&&
      typeof v.name==="string"&&v.name.trim()&&digest(v.child_signature)&&
      v.native_domain==="MD"&&v.native_index_verified===true&&
      Object.hasOwn(groups,v.curve)&&v.wells===groups[v.curve].wells&&v.samples===groups[v.curve].samples&&
      v.missing===0&&Number.isFinite(v.max_md_error_m)&&v.max_md_error_m>=0&&v.max_md_error_m<=0.001&&
      Number.isFinite(v.max_value_error)&&v.max_value_error>=0&&v.max_value_error<=(v.curve==="PORO"?1e-6:0));
}

export function sameLogs(data,before){
  if(!validLogs(data)||!validLogs(before))return false;
  const a=data.log_summary,b=before.log_summary;
  return ["sha256","run_id","logs_sha256","wells_sha256"].every(k=>data[k]===before[k])&&
    a.wells===b.wells&&a.curves===b.curves&&a.samples===b.samples&&
    versions.every(k=>a.versions[k]?.wells===b.versions[k]?.wells&&a.versions[k]?.samples===b.versions[k]?.samples);
}

export function logPrompt(data){
  const m=data.log_summary;
  return "测井预检 · 批次 "+data.run_id+"，"+count(m.wells)+" 口井，"+count(m.curves)+" 条曲线，"+count(m.samples)+" 个样本。"+
    versions.filter(k=>m.versions[k]).map(k=>k+" "+count(m.versions[k].samples)+" 点").join("、")+"。"+logUnits+
    "只新建曲线版本，不改原曲线。";
}

export function LogCounts({result}){
  const m=result?.log_summary;
  if(!m?.versions)return null;
  const verified=verifiedLogs(result);
  return <div className="pd-tops">
    <b>{verified?"已回读测井曲线":"本批次测井资料"}</b>
    <span>{count(m.wells)} 口井 · {count(m.curves)} 条曲线 · {count(m.samples)} 个样本</span>
    {versions.map(k=>{
      const data=m.versions[k];
      if(!data)return <span key={k}>{k} 无有效样本，已省略</span>;
      const obj=verified&&result.objects.find(v=>v.curve===k);
      return <div key={k}>
        <b>{k} · {values[k]}</b>　{count(data.wells)} 口井 · {count(data.samples)} 个样本
        {obj&&<details onClick={e=>e.stopPropagation()}><summary>版本 {obj.name} · 回读误差</summary>
          <div>ID　{obj.id}</div>
          <div>原生 MD 索引已核对 · 测深最大偏差 {+(obj.max_md_error_m*1000).toPrecision(5)} mm · 数值最大绝对误差 {obj.max_value_error} · 缺点 {obj.missing}</div>
          <div>曲线身份摘要　{obj.child_signature}</div>
        </details>}
      </div>;
    })}
  </div>;
}

export function LogsIssue({code}){
  if(!code)return null;
  const message=/PRECISION|TRAJECTORY/.test(code)?"请复查同一批次的井轨迹。第 9 步需按偏差加密或使用全部建模站。":
    /PREREQUISITES/.test(code)?"先核对同一批次的层面、井轨迹和网格。井分层可选。":
    /EMPTY/.test(code)?noLogs:
    /MISMATCH|HASH|GROUP/.test(code)?"请核对原工程、批次和井轨迹与测井资料的摘要。勿覆盖已有曲线。":
    /LIMIT/.test(code)?"请复核曲线和样本总数是否超过交换上限。":
    "请复核第 3 步已采纳的解释样本、井名、测深与数值范围。";
  return <div>{message} 只复查本组，不会自动提交导入。</div>;
}
