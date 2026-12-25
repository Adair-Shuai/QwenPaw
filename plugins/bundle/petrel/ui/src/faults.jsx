const React=window.QwenPaw.host.React;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const text=v=>typeof v==="string"&&!!v.trim();
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const count=n=>positive(n)?n.toLocaleString("zh-CN"):"—";
export const faultBoundary="仅按归档编号创建深度域断层解释棒，排除迹线和边界。不创建地震体、断层面或断裂网格，不推算断距。";
export const faultsNote="先完成同一批次的层面、井轨迹和网格三组。断层组无需井分层、测井或轨迹加密。"+faultBoundary;
export const noFaults="本批次没有有效断层棒。请复查第 5 步的三维断层资料，或选择不含原生断层的交接。";
export const faultsWrite=row=>row?.op==="geology.import"&&row.params.kind==="faults";
export function faultsIssue(error,kind){
  const codes=[error?.code,error?.check?.blocked_code];
  if((kind==="faults"||error?.check?.kind==="faults")&&codes.includes("NAME_CONFLICT"))return "FAULTS_CONFLICT";
  return codes.find(code=>typeof code==="string"&&/^(?:GEOLOGY_)?FAULTS_/.test(code));
}

// A Map and its optional native projection share one file hash. The batch
// prefix, group and complete per-fault counts must identify the projection.
export function validFaults(r){
  const m=r?.fault_summary;
  if(r?.kind!=="faults"||!digest(r.sha256)||!digest(r.group_sha256)||!text(r.batch)||
     !/^[a-f0-9]{16}$/.test(r.run_id||"")||!positive(m?.faults)||m.faults>512||
     !positive(m.sticks)||!positive(m.points)||m.points!==r.records||r.summary!=="FAULT="+m.faults||
     !m.by_fault||typeof m.by_fault!=="object"||Array.isArray(m.by_fault))return false;
  const suffix="_Faults_"+r.group_sha256.slice(0,8);
  if(!r.batch.endsWith(suffix)||!/^[A-Za-z0-9_-]{1,20}$/.test(r.batch.slice(0,-suffix.length)))return false;
  const prefix=r.batch.slice(0,-suffix.length)+"_fault",rows=Object.entries(m.by_fault);
  return rows.length===m.faults&&rows.every(([name,v])=>name.startsWith(prefix)&&
    /^[1-9][0-9]*$/.test(name.slice(prefix.length))&&positive(v?.sticks)&&positive(v.points)&&v.points>=2*v.sticks)&&
    rows.reduce((n,[,v])=>n+v.sticks,0)===m.sticks&&rows.reduce((n,[,v])=>n+v.points,0)===m.points;
}

function countsMatch(r,after){
  const a=r.before,b=r.after;
  return a&&b&&["SURFACE","WELL","GRID"].every(k=>positive(a[k]))&&
    (a.FAULT===0||a.FAULT===after)&&b.FAULT===after&&Object.keys(a).length===Object.keys(b).length&&
    Object.entries(a).every(([key,value])=>Number.isSafeInteger(value)&&value>=0&&(key==="FAULT"||b[key]===value));
}

export function readyFaults(r){
  return validFaults(r)&&!r.inventory_only&&countsMatch(r,0)&&r.transfer_status==="ready"&&r.ready===true&&
    r.verified===false&&Array.isArray(r.objects)&&!r.objects.length;
}

export function verifiedFaults(r){
  if(!validFaults(r)||r.inventory_only||r.transfer_status!=="verified"||r.verified!==true||
     r.content_matches!==true||!Array.isArray(r.objects)||r.objects.length!==r.fault_summary.faults||
     !countsMatch(r,r.objects.length))return false;
  const folder=r.objects[0]?.folder_id;
  return text(folder)&&["name","id","child_signature"].every(k=>new Set(r.objects.map(v=>v?.[k])).size===r.objects.length)&&
    r.objects.every(v=>v?.kind==="FAULT"&&text(v.id)&&v.id!==folder&&text(v.name)&&v.folder_name===r.batch&&
      v.folder_id===folder&&v.domain==="ELEVATION_DEPTH"&&v.context_free===true&&v.missing===0&&
      Number.isFinite(v.max_xyz_error_m)&&v.max_xyz_error_m>=0&&v.max_xyz_error_m<=0.001&&
      digest(v.child_signature)&&Object.hasOwn(r.fault_summary.by_fault,v.name)&&
      v.sticks===r.fault_summary.by_fault[v.name].sticks&&v.samples===r.fault_summary.by_fault[v.name].points);
}

export function sameFaults(data,before){
  if(!validFaults(data)||!readyFaults(before))return false;
  const a=data.fault_summary,b=before.fault_summary;
  return ["sha256","group_sha256","batch","run_id"].every(k=>data[k]===before[k])&&
    Object.entries(before.after).every(([k,v])=>data.before?.[k]===v)&&
    a.faults===b.faults&&Object.entries(a.by_fault).every(([key,v])=>
      v.sticks===b.by_fault[key]?.sticks&&v.points===b.by_fault[key]?.points);
}

const totals=m=>count(m.faults)+" 条断层 · "+count(m.sticks)+" 根棒 · "+count(m.points)+" 个点";
export function faultPrompt(r){
  return "原生断层解释 · 批次 "+r.run_id+"，"+totals(r.fault_summary)+"。新建解释目录 "+r.batch+"。"+faultBoundary;
}

export function FaultCounts({result}){
  const m=result?.fault_summary;
  if(!m)return null;
  const verified=verifiedFaults(result);
  return <div className="pd-tops">
    <b>{verified?"已回读原生断层解释":"本批次断层棒"}</b><span>{totals(m)}</span>
    {text(result.batch)&&<span>解释目录　{result.batch}</span>}
    {verified&&<details onClick={e=>e.stopPropagation()}>
      <summary>深度域 · 最大 XYZ 偏差 {+(Math.max(...result.objects.map(v=>v.max_xyz_error_m))*1000).toPrecision(5)} mm</summary>
      <div>独立解释目录 ID　{result.objects[0].folder_id}</div>
      <div>编号来自归档顺序，可能不连续。未构建断层面、断距或断裂网格。</div>
      {result.objects.map(v=><div key={v.id}>{v.name} · {count(v.sticks)} 根棒 · {count(v.samples)} 个点 · ID　{v.id}</div>)}
    </details>}
  </div>;
}

export function FaultsIssue({code}){
  if(!code)return null;
  const message=/EMPTY/.test(code)?noFaults:
    /PREREQUISITES/.test(code)?"先核对同批次层面、井轨迹和网格。无需追加井分层或测井。":
    /CONFLICT/.test(code)?"已存在同名对象或解释目录，即使为空也不会复用。请核对原批次的提交记录和目录归属。":
    /MISMATCH|HASH|GROUP|RECEIPT/.test(code)?"核对层面交换文件摘要、原生解释目录、棒数及点数。层面回执不能替代原生断层回执。":
    /LIMIT/.test(code)?"请核对断层和点数，单批最多 512 个断层对象。":
    "请核查第 5 步的三维断层棒和第 9 步归档，排除重复点、闭合或无高程变化的断层棒。";
  return <div>{message} 只复查本组，不会自动导入。</div>;
}
