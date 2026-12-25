const React=window.QwenPaw.host.React;
const {useState}=React;
const n=(value,d=0)=>Number.isFinite(value)?value.toLocaleString("zh-CN",{maximumFractionDigits:d}):"—";
const segment=span=>n(span.from_md,4)+" 至 "+n(span.to_md,4)+" m";
const station=point=>n(point.md,4)+" m　井斜 "+n(point.incl,4)+"°　方位 "+n(point.azim,4)+"°";
const status={ok:"已建轨迹",missing:"缺测斜表",insufficient:"有效站不足"};

function FileSummary({points,inspect}){
 if(!points||(!points.files?.length&&!points.issues?.length))return null;
 return <section className="pg-point-summary" aria-label="井点位置对照">
  <div className="pg-line wrap"><b>井点位置对照</b>
   {points.wells>0&&<button className="pg-link" onClick={inspect}>查看井点对照 · {n(points.wells)} 口井</button>}
  </div>
  {points.rows>0&&<>
   <div className="pg-summary">
    <b>同测深对照 {n(points.matched)} / {n(points.rows)} 条</b>
    <span>位置差超过 {n(points.threshold_m)} m　{n(points.above)} 条</span>
    <span>测深越界 {n(points.outside)} 条</span>
    {points.unmatched>0&&<span>未匹配到轨迹 {n(points.unmatched)} 条</span>}
   </div>
   <small>同井同 MD 对照三维位置，含重复测深。将井点 Z 按高程向上处理，模型深度向下。越界不外推。{n(points.threshold_m)} m 仅作筛查，请核实井点投影、单位与方位基准。</small>
   <details className="pg-details"><summary>井点文件与坐标约定</summary>
    {points.files.map(f=><p key={f.file}>{f.file} · {n(f.rows)} 条，X {f.x_shift_m?"扣除 "+n(f.x_shift_m,3)+" m":"沿用原值"}，对照 {n(f.matched)} 条，越界 {n(f.outside)} 条，未匹配 {n(f.unmatched)} 条。</p>)}
    <p>仅读取资料总目录中带有 Petrel Point Well Data 标识的米制版本 1 文件。请核对 XY 投影、KB 和 MD 起算面。位置差可能来自轨迹版本、数据取整或井点投影方式。请勿据此直接移动井位。</p>
    {points.profile_limit&&<p>仅绘制前 128 份井点剖面，汇总涵盖已读取的所有点。</p>}
   </details>
  </>}
  {points.issues?.map((msg,i)=><p key={i} className="pg-warning">{msg}</p>)}
  {points.issues?.length>0&&<p>问题文件未用于对照。请在资料副本中核实后重新登记并重算，再复查轨迹。</p>}
 </section>
}

function PointRecord({record,limit}){
 const [selected,change]=useState(null);
 const p=record.profile, peak=p?.peaks.findIndex(v=>v?.[0]===record.max_line);
 const index=selected??peak;
 const active=p?.peaks[index]||[record.max_line,record.max_md,record.max_m,...(record.max_delta_m||[])];
 const label=v=>"第 "+n(v[0])+" 行 · MD "+n(v[1],4)+" m · 位置差 "+n(v[2],3)+" m";
 const navigate=(event,i)=>{
  const action=event.key;
  if(!["ArrowRight","ArrowLeft","Home","End"].includes(action))return;
  event.preventDefault();
  let j=action==="Home"?-1:action==="End"?p.peaks.length:i;
  const direction=action==="ArrowLeft"||action==="End"?-1:1;
  for(j+=direction;j>=0&&j<p.peaks.length;j+=direction){
   if(!p.peaks[j])continue;
   event.currentTarget.parentElement.children[j].focus();change(j);break;
  }
 };
 return <section className="pg-point-record" aria-label={"井点文件 "+record.file}>
  <div className="pg-line wrap"><b>{record.file} · 井点对照</b>
    {record.matched>0&&<span>中位差 {n(record.median_m,3)} m　最大 {n(record.max_m,3)} m</span>}
  </div>
  <p>共 {n(record.rows)} 条、{n(record.distinct_md)} 个测深，参与对照 {n(record.matched)} 条，超过 {n(limit)} m 的有 {n(record.above)} 条。</p>
  {record.outside>0&&<p className="pg-warning">越界 {n(record.outside)} 条，测深 {segment(record.outside_range)}。未参与位置对照。</p>}
  {record.constant_xy&&<p>不同测深共用同一平面位置，请核实是否按直井投点。</p>}
  {p&&<div className="pg-point-chart">
   <div className="pg-line wrap"><span>同测深三维差 · 每段取最大值</span>
    <button className="pg-link" disabled={index===peak} onClick={()=>change(null)}>定位最大差</button>
   </div>
   <div className="pg-point-bars" role="group" aria-label="按测深查看井点差异">
    {p.peaks.map((v,i)=>v?<button key={i} type="button" title={label(v)} aria-label={label(v)} aria-pressed={i===index}
     tabIndex={i===index?0:-1} onClick={()=>change(i)} onKeyDown={event=>navigate(event,i)}>
     <span style={{height:Math.max(2,100*v[2]/(record.max_m||1))+"%"}}/>
    </button>:<span key={i}/>)}
   </div>
   <div className="pg-line"><span>MD {n(p.from_md,4)} m</span><span>{n(p.to_md,4)} m</span></div>
  </div>}
  {record.matched>0&&<div className="pg-point-value" aria-live="polite">
   <b>{label(active)}</b>
   <small>模型减井点，东 {n(active[3],3)} m，北 {n(active[4],3)} m，深度 {n(active[5],3)} m。</small>
  </div>}
 </section>
}

function WellRecord({row,limit}){
 const turn=row.max_turn, repeated=row.equal_run;
 return <article className="pg-diff pg-well" aria-label={"测斜复核 "+row.name}>
  <div className="pg-line wrap"><b>{row.name}</b><span>{status[row.status]||row.status}</span></div>
  {row.flags?.length>0?<ul>{row.flags.map((v,i)=><li key={i}>{v}</li>)}</ul>:<p>未触发本页筛查条件。</p>}
  {row.well_points?.map(p=><PointRecord key={JSON.stringify([row.name,p.file])} record={p} limit={limit}/>)}
  <p>原始站 {n(row.raw_stations)} · 无效 {n(row.invalid_stations)} · 重复 {n(row.duplicate_stations)} · 有效实测 {n(row.valid_stations)}</p>
  {row.first&&<p>首个有效站　{station(row.first)}</p>}
  {row.last&&<p>最后有效站　{station(row.last)}</p>}
  {row.vertical_start_assumed&&<p>从井口至首站 {n(row.start_gap_m,4)} m，采用补入的井口起点。请核实此段样点位置。</p>}
  {row.max_gap&&<p>有效站间最大间距 {n(row.max_gap.distance_m,4)} m，测深 {segment(row.max_gap)}。</p>}
  {turn&&<p>最大方向夹角 {n(turn.degrees,4)}°，测深 {segment(turn)}。井斜 {n(turn.from_incl,3)}° → {n(turn.to_incl,3)}°，方位 {n(turn.from_azim,3)}° → {n(turn.to_azim,3)}°。</p>}
  {repeated&&<p>井斜与方位非零同值最长 {n(repeated.count)} 站，测深 {segment(repeated)}。</p>}
  {row.invalid_stations>0&&<>
   <p>无效记录{row.invalid_range?"的测深范围为 "+segment(row.invalid_range):""}。可见样例按原始读数列出。</p>
   {row.invalid_examples?.map((v,i)=><small key={i}>{station(v)}</small>)}
  </>}
 </article>
}

export function SurveyCheck({api,agent,dataset,report,busy,job,value,update,edit}){
 const [error,fail]=useState(""),[view,select]=useState("flagged"),[query,search]=useState(""),[selected,choose]=useState("");
 const runId=report.run_id;
 const run=()=>job("测斜筛查",async()=>{
  fail("");update(null);
  try{
   const reply=await api("model/surveys",agent,{dataset,run_id:runId});
   if(!reply?.ok)throw Error(reply?.error?.message||"测斜筛查未完成。");
   const result=reply.result;
   if(result.run_id!==runId||result.dataset!==dataset||
       !Array.isArray(result.wells)||result.summary?.model_stations!==report.details.trajectories.stations)
     throw Error("轨迹批次或测站数量不一致，请刷新本批次后重试。");
   update(result);
   choose("");search("");select(result.summary.flagged_wells?"flagged":"all")
  }catch(e){fail(e.message)}
 });
 const s=value?.summary,t=value?.thresholds;
 const scopes={
  flagged:["有提示",v=>v.flags?.length],
  equal:["井斜与方位同值",v=>v.equal_run?.count>=t?.equal_run],
  turns:["方向突变",v=>v.turn_count>0||v.max_turn?.degrees>=t?.turn_any_deg],
  invalid:["无效测站",v=>v.invalid_stations>0],
  start:["补入起点",v=>v.vertical_start_assumed],
  points:["有井点对照",v=>!!v.well_points?.length],
  all:["全部",()=>true],
 };
 const list=value?.wells.filter(v=>scopes[view][1](v)&&v.name.toLowerCase().includes(query.trim().toLowerCase()))||[];
 const active=list.find(r=>r.name===selected)||list[0];
 return <details className="pg-card pg-review pg-survey">
  <summary>井轨迹与测斜复核{value?" · "+n(s.flagged_wells)+" 口井有提示":""}</summary>
  <p className="pg-note">重读测斜表，核对本批轨迹，检查缺测段、相邻方向突变和两列读数重复。只在本机筛查，不修改测站。</p>
  <div className="pg-line wrap">
   <button className="pt-button" disabled={!!busy} onClick={run}>
    {busy==="测斜筛查"?"正在核对…":error?"重试测斜筛查":value?"复查本批轨迹":"检查本批井轨迹"}
   </button>
   <button className="pg-link" disabled={!!busy} onClick={edit}>到第 2 步核对轨迹</button>
  </div>
  {error&&<p className="pg-warning" role="alert">{error}</p>}
  {s&&<>
   <div role="status" className="pg-summary"><b>{n(s.trajectories)} 条轨迹</b>
    <span>{n(s.raw_stations)} 个原始站</span><span>{n(s.invalid_stations)} 个无效站</span>
    <span>{n(s.vertical_start_assumed)} 口井补起点</span>
    <span>{n(s.long_equal_wells)} 口井有连续非零同值</span>
    <span>{n(s.large_turn_wells)} 口井短间距方向突变</span>
   </div>
   <FileSummary points={value.point_check} inspect={()=>{choose("");search("");select("points")}}/>
   <p className="pg-note">本页筛查条件包括连续 {n(t.equal_run)} 站井斜和方位读数相同且非零，
    {n(t.turn_interval_m,2)} m 内相邻站的方向夹角至少 {n(t.turn_deg)}°，或任意相邻站至少 {n(t.turn_any_deg)}°。
    提示需要对照原表核实，不能直接当成无效站。</p>
   <div className="pg-line wrap">
    <select aria-label="测斜筛选条件" value={view} onChange={e=>{select(e.target.value);choose("")}}>
     {Object.entries(scopes).map(([k,v])=><option key={k} value={k}>{v[0]} · {value.wells.filter(v[1]).length}</option>)}
    </select>
    <input aria-label="按井名筛查" placeholder="输入本机井名" maxLength={70} value={query} onChange={e=>{search(e.target.value);choose("")}}/>
   </div>
   {value.truncated&&<p className="pg-note">汇总包含所有井。明细按风险优先，筛选范围仅限当前 {n(value.wells.length)} 口。</p>}
   {active?<><select aria-label="查看测斜井" value={active.name} onChange={e=>choose(e.target.value)}>
    {list.map(r=><option key={r.name} value={r.name}>{r.name} · {r.flags.length? r.flags.join("、"):"未触发筛查条件"}</option>)}
   </select><WellRecord row={active} limit={value.point_check?.threshold_m}/></>:<p className="pg-note">无匹配井。可切换到全部或清空井名。</p>}
   <details className="pg-details"><summary>检查口径与后续处理</summary>
    {value.notes?.map((v,i)=><p key={i}>{v}</p>)}
    <p>第 2 步可用原资料重算轨迹。若需修改输入，请在资料副本核实后重新登记，从第 1 步开始。</p>
   </details>
  </>}
 </details>
}

