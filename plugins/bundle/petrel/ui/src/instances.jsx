const React=window.QwenPaw.host.React;
const valid=n=>Number.isInteger(n)&&n>0&&n<=4294967295;
export const pidError=error=>error?.reason==="instance_unavailable" ||
  ["INVALID_PETREL_PID","PETREL_PID_PINNED","INSTANCE_MISMATCH"].includes(error?.code);

// Only the initial unambiguous discovery can choose a PID automatically.
// A missing selection stays locked. A pin restricts the options, it never
// redirects a request intended for a different instance.
export function discover(data,selected,manual) {
  if(data?.ok!==true || !Array.isArray(data.pids) || !data.pids.every(valid) ||
     (data.pinned!==null&&!valid(data.pinned))) {
    throw Error(data?.error?.message||"实例列表无效，请重新检测连接。");
  }
  const pids=[...new Set(data.pids)].sort((a,b)=>a-b), pinned=data.pinned;
  const auto=!manual && pids.length===1 && (!pinned||pids[0]===pinned);
  const pid=selected || (auto?pids[0]:null);
  let message="";
  if(pid && !pids.includes(pid))message="PID "+pid+" 已不可用。已停止工程操作，不会改连其他实例。";
  else if(pinned && !pids.includes(pinned))message="环境锁定的 PID "+pinned+" 不可用。请核对实例后重新检测。";
  else if(pid && pinned && pid!==pinned)message="当前环境仅允许 PID "+pinned+"。请重新选择目标。";
  else if(!pid && pids.length)message="请在任务管理器中核对 PID 并选择目标 Petrel 实例。尚未读取工程。";
  return {pid,pids,pinned,message};
}

// Release only concrete Ocean identities in the active editor. Preserve
// declarative upstream references, scalar settings, local data and breakpoints.
export function releaseBindings(rows) {
  let changed=false;
  const clean=rows.map(row=>{
    if(row.op.startsWith("geology."))return row;
    const params={...row.params};
    for(const [key,value] of Object.entries(params)){
      if(key.endsWith("_id") && typeof value==="string" && value){
        params[key]="";changed=true;
        continue;
      }
      if(!["bindings","parameters"].includes(key))continue;
      let fields=value;
      if(typeof fields==="string"){
        try{fields=JSON.parse(fields)}catch{
          // Incomplete object bindings must not revive an old ID when repaired.
          if(/"id"\s*:/.test(fields.replace(/\\u([\da-f]{4})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))))){
            params[key]="";changed=true;
          }
          continue;
        }
      }
      if(!fields||typeof fields!=="object"||Array.isArray(fields))continue;
      const entries=Object.entries(fields);
      if(entries.some(([,v])=>typeof v?.id==="string" && v.id)){
        params[key]=Object.fromEntries(entries.map(([k,v])=>
          [k,typeof v?.id==="string"?{...v,id:""}:v]));
        changed=true;
      }
    }
    return {...row,params};
  });
  return changed?clean:null;
}

export function InstancePicker({list,busy,choose}) {
  if(!list||(!list.pids.length&&!list.pid&&!list.pinned))return null;
  const {pid,pids,pinned}=list;
  const locked=pinned===pid&&!!pid;
  return <select className="pt-pid" aria-label="Petrel 实例 PID" value={pid||""}
    title={pinned?"当前环境锁定 PID "+pinned:"核对任务管理器中的 Petrel 进程号。切换会清除当前工程对象 ID 和调试进度。"}
    disabled={busy||locked||!pids.length} onChange={e=>choose(Number(e.target.value))}>
    {!pid&&<option value="" disabled>选择 PID</option>}
    {pid&&!pids.includes(pid)&&<option value={pid} disabled>PID {pid} · 不可用</option>}
    {pids.map(id=><option key={id} value={id} disabled={!!pinned&&pinned!==id}>
      PID {id}{pinned===id?" · 锁定":""}</option>)}
  </select>;
}
