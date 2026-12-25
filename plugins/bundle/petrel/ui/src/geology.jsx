import {GeoPreview} from "./GeoPreview.jsx";
import {ModelCompare, UnitReview} from "./ModelChecks.jsx";
import {SurveyCheck} from "./SurveyCheck.jsx";
import {ResqmlDownload} from "./ResqmlDownload.jsx";
import {DraftLoader} from "./handoff.jsx";
import {modelAddress} from "./runTarget.js";
import {bridgeRestriction, groupsFor, handoffRows, inventoryNote, noMarkers, optionalKinds, optionalRestriction, precisionNote, savedProject, topsNote} from "./transfer.jsx";
import {faultBoundary,faultsNote,noFaults} from "./faults.jsx";
import {emptyLogs,LogSource,logsNote,logUnits,noLogs} from "./logs.jsx";
import geoStyle from "./geology.css";
const React = window.QwenPaw.host.React;
const {useEffect,useState}=React;
export const geologyNames = {
  "geology.wells": "检查井头与坐标", "geology.trajectories": "计算井眼轨迹",
  "geology.logs": "整理测井与岩性", "geology.surfaces": "建立并校正顶底面",
  "geology.constraints": "应用边界与断层约束", "geology.grid": "建立三维网格",
  "geology.properties": "井数据赋值", "geology.qc": "检查模型质量",
  "geology.export": "导出地质模型", "geology.check": "核对 Petrel 导入",
  "geology.import": "导入空白 Petrel 工程",
};
export const geologyLabels = {
  dataset:"本机数据集编号",checkpoint:"复用批次（可选）", x_prefix:"扣除的横坐标前缀（米）", nx:"X 向网格数", ny:"Y 向网格数",
  top:"顶面层位", base:"底面层位", tie_radius:"井点校正半径（米）", max_tie:"最大校正量（米）",
  fault_buffer:"断层缓冲带（米）", nz:"纵向分层数", min_thickness:"最小总厚度（米）",
  auto_tie:"留井验证选择校正半径", neighbors:"邻点数", max_porosity_pct:"孔隙度上限（%）", restore_prefix:"导出时还原横坐标前缀",
  estimator:"孔隙度估计",
  same_k_radius_m:"同层搜索半径（米）",min_wells:"最少井数",
  mapaxes:"GRDECL 使用局部原点与 MAPAXES",
  well_tolerance_m:"Ocean 井轨迹采样",
  honor_intermediate:"保留中间砂组顶面",
  ambiguous_pros:"未标单位的小值孔隙度",
  well_units:"逐井单位设置",
  batch_name:"批次名称",kind:"导入内容",expect:"核对条件",
};
export const geologyGroups = [
  ["本地地质建模", Object.keys(geologyNames).slice(0,9)],
  ["Petrel 工程交接", ["geology.check","geology.import"]],
];

const templates=[
  ["完整建模","使用推荐的深度面区间，网格 64×72×8。留井验证校正，考虑断层和边界，赋孔隙度与岩性，质检并导出。在质检和导出前设断点。"],
  ["建模与井分层交接","请从井头开始完整建模并导出，按推荐的深度面区间建立 64×72×8 网格，考虑断层和边界，按井样本赋值。在质检和导出前各设断点。第 9 步 Ocean 井轨迹导出按 1 厘米偏差加密。"],
  ["多砂组","建立 d2-1 至 d5-1 多砂组模型。保留中间所有砂组顶面，网格 64×72×8，按层约束属性，质检并导出。在生成网格之前暂停。"],
  ["检查输入","只运行到测井与分层整理，先检查井口、轨迹、测井、岩性和分层的可用性。"],
];
const count=x=>Number.isFinite(x)?x.toLocaleString("zh-CN"):"—";
const trajectoryMode=value=>value===-1?"全部建模站":value>0?"偏差 ≤ "+value+" m":"5 米分箱";
const readbackMm=v=>Number.isFinite(v)?(v*1000).toLocaleString("zh-CN",{maximumSignificantDigits:5})+" mm":"—";
export function SamplingInput({label,value=0,change}){
 const adaptive=value!==0&&value!==-1;
 return <div className="pt-decision">
  <select aria-label={label} value={adaptive?"adaptive":String(value)} onChange={e=>change(e.target.value==="adaptive"?0.01:Number(e.target.value))}>
   <option value="0">每 5 米取首站，保留终点</option>
   <option value="adaptive">按偏差加密，保留分层点两侧原站</option>
   <option value="-1">全部建模站</option>
  </select>
  {adaptive&&<label>最大三维偏差（米）
   <input type="number" aria-label="最大三维偏差（米）" min="0.0001" max="5" step="any"
    value={value??""} onChange={e=>change(e.target.valueAsNumber>0?e.target.valueAsNumber:e.target.value)}/>
  </label>}
  <small className="pt-muted">{adaptive?"可填 0.0001 至 5 米。在各建模站按测深线性插值核对。":value===-1?"文件较大，保留原轨迹的全部有效站和补入的起点。":"兼容旧流程。井眼弯曲明显时，可切换到按偏差加密。"}不更改建模轨迹。更换采样方式后，三组 Ocean 文件需成套使用。</small>
 </div>
}
function TrajectoryExport({report,busy,prepare}){
 const value=report.params.export.well_tolerance_m??0;
 const output=report.details.export,stats=output.well_station_qc;
 const precise=value===0.01;
 return <details className="pg-details pg-sampling">
  <summary>Ocean 井轨迹 · {trajectoryMode(value)}</summary>
  <p>导出 {count(output.well_stations)} 站{stats&&" / "+count(stats.source_stations)+" 个建模站"}</p>
  {stats?<p>文本回读最大偏差　测站 {readbackMm(stats.max_station_error_m)}{stats.markers>0&&" · "+count(stats.markers)+" 个分层点 "+readbackMm(stats.max_marker_error_m)}</p>:
   <p>每 5 米测深选一个原站并保留终点。弯曲段可能偏离原轨迹。</p>}
  <p className="pg-note">加密时保留分层点两侧原站。仅核对相同测深处交换文件与建模折线的差异，无法补足原始测斜空段。</p>
  <button className="pt-button" disabled={!!busy} onClick={()=>prepare(precise?-1:0.01)}>
   {precise?"准备全部测站版":"准备 1 厘米版"} · 仅第 9 步</button>
  <p className="pg-note">可在工作台自定义偏差。重导会派生新批次。三组 Ocean 文件需成套使用，不能与原批混用。</p>
 </details>
}
const pct=v=>Number.isFinite(v)?(v*100).toFixed(2)+"%":"—";
const dist=v=>Number.isFinite(v)?v.toFixed(2)+" m":"—";
const pp=v=>Number.isFinite(v)?v.toFixed(2)+" 个百分点":"—";
const estimates={idw:"反距离加权",well_mean:"同侧等井权均值",shrink_50:"局部与同侧均值各半"};
const showValue=v=>typeof v==="boolean"?(v?"是":"否"):(Object.hasOwn(estimates,v)?estimates[v]:String(v??"—"));
const labelFor=(row,key)=>{
 const alias=row?.horizons?.[Number(key[1])-1]?.zone;
 return alias?alias+" ("+key.toUpperCase()+")":key.toUpperCase();
};
const displayRun=r=>{
 const p=r.params.surfaces;
 const zone=p?(p.top+" → "+p.base).toUpperCase():"准备资料";
 return new Date(r.updated).toLocaleString("zh-CN",{hour12:false})+" · "+zone+" · "+(r.stage==="export"?"已导出":geologyNames["geology."+r.stage]);
};
const ensure=response=>{
 if(!response?.ok)throw Error(response?.error?.message||"未收到有效回执，请检查插件连接。");
 return response
};
function SourceList({data,showCounts=true}){
 if(!data)return null;
 return <div className="pg-sources">
  {showCounts&&data.counts&&<details><summary>查看 {Object.keys(data.counts).length} 类已索引资料</summary>
   <div className="pg-counts">{Object.entries(data.counts).map(([name,n])=><span key={name}>{name} {count(n)}</span>)}</div>
  </details>}
  {data.warnings?.map((w,i)=><p key={i} className="pg-warning">{w}</p>)}
  {data.items?.map((s,i)=><details key={i}><summary><em>{s.kind}</em> {s.title}</summary>
   {s.excerpt&&<p>{s.excerpt}</p>}<p>{s.note||s.source}</p></details>)}
  {data.items?.length===0&&<p className="pg-note">可以尝试关键词，例如 PillarGridRoot、ACTNUM 或井轨迹。</p>}
 </div>
}
function Knowledge({api,agent,schema}){
 const [q,query]=useState(""),[data,show]=useState(null),[pending,set]=useState(false),[error,fail]=useState("");
 const [counts,catalog]=useState({}),[kind,filter]=useState("");
 const [answer,respond]=useState(null),[asking,askPending]=useState(false),[retry,again]=useState(false);
 const options=Object.entries(counts);
 const ask=async()=>{
  if(pending||!q.trim())return;
  set(true);askPending(true);again(false);respond(null);fail("");
  try{
   const reply=ensure(await api("model/advice",agent,{prompt:q.trim(),kind}));
   const refs=reply.result.references;
   if(reply.executed!==false||kind!==(refs.kind||""))throw Error("返回的资料来源不一致，请重试。");
   catalog(refs.counts);show(refs);respond(reply.result);
  }catch(e){fail(e.message);again(true)}finally{set(false);askPending(false)}
 };
 const run=async (text,force=false,scope=kind)=>{
  if(pending)return;
  set(true);fail("");show(null);respond(null);again(false);
  try{
   if(force){
    const status=ensure(await api("knowledge/index",agent,{})).result;
    catalog(status.counts);
    if(scope&&!status.counts[scope]){scope="";filter("")}
    if(!text.trim()){show(status);return}
   }
   const args=new URLSearchParams({query:text,kind:scope});
   const result=ensure(await api("knowledge?"+args,agent)).result;
   if(scope!==(result.kind||""))throw Error("资料来源已变化，请刷新后重试。");
   catalog(result.counts);show(result);
  }
  catch(e){fail(e.message)}finally{set(false)}
 };
 return <section className="pg-card"><div className="pg-line"><h3>本机知识库</h3>
   <button className="pg-link" disabled={pending} onClick={()=>run(q,true)}>重建索引</button></div>
  {options.length>0&&<label className="pg-line pg-filter">资料来源
    <select aria-label="资料来源" disabled={pending} value={kind} onChange={e=>{
     filter(e.target.value);run(q,false,e.target.value)
    }}>
     <option value="">全部 · {options.length} 类资料及建模检查</option>
     {options.map(([name,n])=><option key={name} value={name}>{name} · {count(n)}</option>)}
    </select>
  </label>}
  <form className="pg-line" onSubmit={e=>{e.preventDefault();run(q)}}>
   <input aria-label="手册与接口关键词" placeholder="查手册、建模方法或 API" disabled={pending} value={q} maxLength={300} onChange={e=>{query(e.target.value);show(null);respond(null);fail("");again(false)}}/>
   <button className="pt-button" disabled={pending}>{error&&!retry?"重试检索":"检索"}</button>
  </form>
  <div className="pg-chips">{["井轨迹","断层建模","PillarGridRoot","数模 PVT","相渗","完井"].map(t=>
   <button key={t} disabled={pending} onClick={()=>{query(t);run(t)}}>{t}</button>)}</div>
  {schema.capabilities?.advice&&<div className="pg-help-actions">
   <button className="pt-button" disabled={pending||!q.trim()} onClick={ask}>{asking?"正在解答…":retry?"重试 AI 解答":"请 AI 解答"}</button>
   <span className="pg-note">检索仅在本机进行。请 AI 解答时，上方文字和相关术语会发给当前专家模型。请勿填写敏感资料。</span>
  </div>}
  {pending&&!asking&&<p role="status" className="pg-note">正在检索。首次需在本机建立索引…</p>}
  {error&&<p className="pg-warning" role="alert">{error}</p>}
  {answer&&<div className="pg-book-answer" role="status">
   <p className="pg-answer">{answer.answer}</p>
   <span className="pg-note">{answer.model} · 仅回答方法问题。下方列出本机命中的资料，可展开复核。</span>
  </div>}
  <SourceList data={data} showCounts={false}/>
  {!data&&!pending&&!options.length&&<p className="pg-note">检索后可按本机已安装的 Petrel、Ocean 和数模资料来源筛选。手册正文留在本机。</p>}
 </section>
}
function ValidationResult({value}){
 const {overall,intervals}=value;
 const {poro,lith}=overall;
 const message=[];
 if(!poro.predicted)message.push("没有可评价的孔隙度控制点。");
 else if(poro.mae_pp>=poro.baseline_mae_pp)message.push("孔隙度误差未低于简单井均值对照。");
 if(!lith.predicted)message.push("没有可评价的岩性控制点。");
 else if(lith.accuracy<=lith.baseline_accuracy)message.push("岩性命中率未高于简单井众数对照。");
 return <div className="pg-validation">
  <p className="pg-note">{estimates[value.estimator||"idw"]} · {value.neighbors} 个邻点 · {value.same_k_only?"同一 K 层":"区间内三维邻域"} · 实际赋值覆盖 {pct(overall.grid_coverage)}</p>
  {value.same_k_radius_m>0&&<p className="pg-note">训练与留井预测均限定在同一 K 层、{count(value.same_k_radius_m)} 米内，至少 {value.min_wells} 口井。只在可预测点上比较，注意同时核对覆盖率。</p>}
  <div className="pg-table"><table>
   <thead><tr><th>检验指标</th><th>可预测控制点</th><th>井数</th><th>当前方法</th><th>简单对照</th></tr></thead>
   <tbody><tr><td>孔隙度平均绝对误差</td><td>{count(poro.predicted)} / {count(poro.controls)}</td><td>{count(poro.wells)}</td><td>{pp(poro.mae_pp)}</td><td>{pp(poro.baseline_mae_pp)}</td></tr>
    <tr><td>岩性命中率</td><td>{count(lith.predicted)} / {count(lith.controls)}</td><td>{count(lith.wells)}</td><td>{pct(lith.accuracy)}</td><td>{pct(lith.baseline_accuracy)}</td></tr></tbody>
  </table></div>
  {!!message.length&&<p role="status" className="pg-warning">{message.join("")} 请先复核属性控制、分区及外推范围。</p>}
  {Number.isFinite(poro.spread_ratio)&&<p className="pg-note">孔隙度预测标准差为实测控制值的 {pct(poro.spread_ratio)}。比例过低时，注意局部变化被抹平。</p>}
  {intervals.length>1&&<details className="pg-details"><summary>按砂组查看</summary>
   <div className="pg-table"><table><thead><tr><th>层段</th><th>网格层</th><th>赋值覆盖</th><th>孔隙度误差</th><th>岩性命中</th></tr></thead>
    <tbody>{intervals.map(g=><tr key={g.top}><td>{g.top.toUpperCase()} – {g.base.toUpperCase()}</td><td>K {g.first_k} – {g.last_k}</td>
    <td>{pct(g.grid_coverage)}</td><td>{pp(g.poro.mae_pp)}</td><td>{pct(g.lith.accuracy)}</td></tr>)}</tbody></table></div>
  </details>}
  <details className="pg-details"><summary>验证口径与误差明细</summary>
   <p>孔隙度均方根误差 {pp(poro.rmse_pp)} · 平均偏差 {pp(poro.bias_pp)}</p>
   <ul>{value.notes.map((v,i)=><li key={i}>{v}</li>)}</ul>
   <details className="pg-details"><summary>查看验证回执</summary><pre>{JSON.stringify(value,null,2)}</pre></details>
  </details>
 </div>
}
function SpatialCoverage({agent,api,dataset,runId,job,busy,coverage,set,config,prepare}){
 const [radius,edit]=useState(String(config?.same_k_radius_m||1500)),[error,fail]=useState("");
 const wells=Math.min(3,config?.neighbors||8);
 function check(){
  job("同层井控",async()=>{
   const metres=Number(radius);
   fail("");
   if(!Number.isFinite(metres)||metres<1||metres>20000){
    fail("检查半径应在 1 至 20,000 米之间。");return
   }
   try{
    const response=ensure(await api("model/support",agent,{dataset,run_id:runId,radius_m:metres})).result;
    if(response.run_id!==runId||response.dataset!==dataset||response.radius_m!==metres)
     throw Error("回执与半径或批次不一致，请重新检查。");
    set(response)
   }catch(e){set(null);fail(e.message)}
  })
 }
 return <section className="pg-card pg-support" aria-label="同层井控">
  <div className="pg-line wrap">
   <h3>同层井控</h3>
   <div className="pg-line wrap">
    <label>水平半径 <input type="number" min="1" max="20000" step="any" aria-label="同层井控半径（米）"
     disabled={!!busy} value={radius} onChange={e=>{edit(e.target.value);fail("")}}/> 米</label>
    <button className="pt-button" onClick={check} disabled={!!busy}>
     {busy==="同层井控"?"逐层核对中…":error?"重试井控检查":coverage?"重新检查井控":"检查同层井控"}
    </button>
   </div>
  </div>
  <p className="pg-note">从活动格中心看，半径内有几口同 K 层控制井未被断层交线遮挡。只检查现有模型，调整半径不会改变插值结果。</p>
  {config?.same_k_radius_m>0&&<p className="pg-note">本批属性已采用同层限距，搜索半径 {count(config.same_k_radius_m)} 米，至少 {config.min_wells} 口井。每口井仅取最近的可见点。</p>}
  {error&&<p className="pg-warning" role="alert">{error}</p>}
  {coverage&&<div className="pg-coverage">
   <div className="pg-line wrap"><b>{count(coverage.radius_m)} 米内 · {count(coverage.active_cells)} 个活动格</b>
    {coverage.radius_m!==Number(radius)&&<span className="pg-warning">尚未按新半径检查</span>}</div>
   <div className="pg-table"><table><thead><tr><th>控制井数</th><th>0 口</th><th>1 口</th><th>2 口</th><th>≥ 3 口</th></tr></thead>
    <tbody>{[["孔隙度",coverage.poro],["岩性",coverage.lith]].map(([label,row])=>
     <tr key={label}><td>{label}</td>{row.map((n,i)=><td key={i}>{count(n)}</td>)}</tr>)}</tbody>
   </table></div>
   <p className="pg-note">两项属性各有至少 3 口井的单元共 {count(coverage.both_ge3)} 个，占 {pct(coverage.both_ge3/coverage.active_cells)}。井数不能证明单元被井点包围。</p>
   {(coverage.poro[0]>0||coverage.lith[0]>0)&&<p className="pg-warning">0 口表示指定半径内无可见同层控制井。{config?.same_k_radius_m>0?"请对照实际搜索半径，岩性井数不足的格子留空。":"已有属性可能依赖远井或相邻 K 层，请复核外推范围。"}</p>}
   {prepare&&<div className="pg-space">
    <button className="pt-button" disabled={!!busy||coverage.radius_m!==Number(radius)}
     onClick={()=>prepare(coverage.radius_m,wells)}>按此半径准备 AI 对照</button>
    <p className="pg-note">将同层搜索半径与最少 {wells} 口井写入可编辑的指令。生成草稿和重算需分别确认。孔隙度井数不足会停用该格，岩性不足会留空。</p>
   </div>}
   <details className="pg-details"><summary>按 K 层核对井数和格数</summary>
    <div className="pg-table"><table><thead><tr><th>K</th><th>活动格</th><th>孔隙度井</th><th>岩性井</th><th>无近井孔隙度</th><th>无近井岩性</th><th>两项均 ≥ 3 井</th></tr></thead>
    <tbody>{coverage.layers.map(layer=><tr key={layer.k}>
      {[layer.k,layer.active_cells,layer.poro_wells,layer.lith_wells,layer.poro[0],layer.lith[0],layer.both_ge3].map((n,i)=><td key={i}>{count(n)}</td>)}
    </tr>)}</tbody></table></div>
    {coverage.notes?.map((v,i)=><p key={i} className="pg-note">{v}</p>)}
   </details>
  </div>}
 </section>
}

function Analysis({agent,api,dataset,report,schema,job,busy,prepare,runs,editUnits,editSurveys}){
 const [coverage,set]=useState(null);
 const [units,checkUnits]=useState(null),[comparison,compare]=useState(null);
 const [surveys,checkSurveys]=useState(null),[single,reviewed]=useState(null);
 const runId=report.run_id;
 const ready=!!report.details.properties;
 const context={agent,api,dataset,report,job,busy};
 return <>
  {ready&&schema.capabilities?.support&&<SpatialCoverage {...{agent,api,dataset,runId,job,busy,coverage,set}}
   config={report.params.properties} prepare={schema.capabilities?.revision&&schema.operations["geology.properties"]?.fields?.same_k_radius_m&&report.details.export?prepare:null}/>}
  {ready&&<GeoPreview {...{agent,api,dataset,runId,coverage}}/>}
  {schema.capabilities?.survey_diagnostics&&report.details.trajectories&&
    <SurveyCheck {...context} value={surveys} update={checkSurveys} edit={editSurveys}/>}
  {ready&&schema.capabilities?.comparison&&<ModelCompare {...context} {...{runs,displayRun}} value={comparison} update={compare}/>}
  {ready&&schema.capabilities?.unit_sensitivity&&report.details.logs?.ambiguous_pros?.wells>0&&
    <UnitReview {...context} allowIndividual={schema.capabilities?.well_units} value={units} update={checkUnits} edit={editUnits} reviewed={reviewed}/>}
  <Quality details={report.details}/>
  {schema.capabilities?.advice&&<Evaluation {...{agent,api,dataset,report,schema,job,busy,coverage,units,comparison,single,surveys:surveys?.point_check?.rows?"points":!!surveys}}/>}
 </>
}
function Evaluation({agent,api,dataset,report,schema,job,busy,coverage,units,comparison,single,surveys}){
 const [value,show]=useState(null),[error,fail]=useState("");
 const runId=report.run_id;
 const check=()=>job("整井验证",async()=>{
  fail("");show(null);
  try{
    const result=ensure(await api("model/validation",agent,{dataset,run_id:runId})).result;
    if(result.run_id!==runId||result.dataset!==dataset)throw Error("批次不一致，请重新选择。");
    show(result)
  }catch(e){fail(e.message)}
 });
 return <>
  {schema.capabilities?.validation&&report.details.properties&&<section className="pg-card">
   <div className="pg-line wrap"><h3>属性预测能力</h3><button className="pt-button" disabled={!!busy}
    onClick={check}>{busy==="整井验证"?"正在逐井验证…":value?"复查本批次":error?"重试本批次":"开始整井留出验证"}</button></div>
   <p className="pg-note">逐口剔除整井的属性样本，再预测该井已上尺度的控制值。固定构造面和断层。仅检验属性估计，不代替独立井验收。</p>
   {value&&<ValidationResult value={value}/>}
   {error&&<p role="alert" className="pg-warning">{error}</p>}
  </section>}
  <AskModel key={JSON.stringify([comparison?.reference_id,!!units,single,surveys,!!value,coverage?.radius_m])}
    {...{agent,api,dataset,runId,validated:!!value,radius:coverage?.radius_m,single,surveys}}
    units={!!units} reference={comparison?.reference_id} canDownload={!!(schema.capabilities?.resqml&&report.details.export)}/>
 </>
}
function AskModel({agent,api,dataset,runId,validated,radius,units,reference,single,surveys,canDownload}){
 const [pending,start]=useState(false),[question,change]=useState(""),[response,show]=useState(null),[error,fail]=useState("");
 async function ask(){
  start(true);fail("");
  try{show(ensure(await api("model/advice",agent,{dataset,run_id:runId,prompt:question,
    include_validation:!!validated,support_radius_m:radius,...(units?{include_units:true}:{}),reference_id:reference,
    ...(surveys?{include_surveys:true}:{}),...(single?{individual_units:single}:{})})).result)}
  catch(e){fail(e.message)}finally{start(false)}
 }
 return <section className="pg-card">
  <div className="pg-line"><h3>询问建模助手</h3><span className="pg-tag">本批次 · {runId.slice(0,8)}</span></div>
  <div className="pg-chips">{[...(surveys==="points"?["井点和轨迹在同一测深有偏差，如何复核？"]:[]),...(surveys?["如何复核测斜异常对模型的影响？"]:[]),...(single?["如何判断逐井单位试算的影响？"]:[]),
   ...(reference?["怎样解释这两批模型的差异？"]:[]),...(units?["如何核对孔隙度单位试算的影响？"]:[]),
   ...(radius?["如何判断同层井控不足和空间外推的风险？"]:[]),...(validated?["如何解释整井留出验证的结果？"]:[]),"这些质检提示应该先处理哪些？","如何检查断层两侧的属性支持？","转到数模前还需要哪些数据？",...(canDownload?["如何用 RESQML 交接网格、岩性和井轨迹？"]:[])].map(s=>
   <button disabled={pending} key={s} onClick={()=>change(s)}>{s}</button>)}</div>
  <div className="pg-line">
   <input aria-label="向建模助手提问" maxLength={300} value={question} disabled={pending} placeholder="询问当前批次的质检或建模方法" onChange={e=>change(e.target.value)}/>
   <button className="pt-primary" disabled={pending||!question.trim()} onClick={ask}>{pending?"分析中…":"提问"}</button>
  </div>
  <p className="pg-note">模型接收你的问题、检索术语和诊断类别。请勿输入井名、坐标和路径。回答仅供复核，不执行节点。</p>
  {error&&<p className="pg-warning" role="alert">{error}</p>}
  {response&&<div role="status"><p className="pg-answer">{response.answer}</p>
   <details className="pg-details"><summary>模型依据与本机检索结果 · {response.model}</summary>
    <ul>{response.diagnostics.map((v,i)=><li key={i}>{v}</li>)}</ul><SourceList data={response.references}/>
   </details></div>}
 </section>
}
function Metrics({checks}){
 return <div className="pg-stats">{checks.map(([k,v,unit])=><div key={k}><small>{k}</small><b>{v}</b>{unit&&<small>{unit}</small>}</div>)}</div>
}
function Quality({details}){
 const q=details.qc,s=details.surfaces;
 if(!q)return null;
 const cv=Object.entries(q.cross_validation||{}).filter(([,v])=>v.samples);
 return <section className="pg-card">
   <div className="pg-line"><h3>模型质检</h3><span className="pg-tag">{q.passed?"几何与数值检查通过":"需要复核"}</span></div>
   <Metrics checks={[["活动单元",count(q.active_cells),"共 "+count(q.total_cells)+" 格"],["平均孔隙度",pct(q.porosity_mean),"活动单元算术平均"],
    ["反转单元",count(q.inverted_cells),"最薄 "+dist(q.min_cell_thickness_m)],["断层交线段",count(q.fault_segments),"用于插值约束"]]}/>
   {q.intervals?.length>0&&<div className="pg-table"><table><thead><tr><th>层段</th><th>网格层</th><th>孔隙度井</th><th>样本数</th><th>活动格</th></tr></thead>
    <tbody>{q.intervals.map(a=><tr key={a.top}><td>{a.top.toUpperCase()} – {a.base.toUpperCase()}</td><td>K {a.first_k} – {a.last_k}</td>
      <td>{a.poro_wells}</td><td>{count(a.poro_samples_per_k.reduce((u,v)=>u+v,0))}</td><td>{count(a.active_cells)}</td></tr>)}</tbody></table></div>}
   {cv.length>0&&<div className="pg-table"><table><thead><tr><th>留井检验</th><th>井数</th><th>原面 MAE</th><th>校正后 MAE</th><th>选定半径</th></tr></thead>
    <tbody>{cv.map(([name,v])=><tr key={name}><td>{s?.[name]?.source_zone||s?.[name]?.zone?.toUpperCase()||name}</td>
     <td>{v.wells}</td><td>{dist(v.before_mae_m)}</td><td>{dist(v.after_mae_m)}</td>
     <td>{v.selected_radius_m?dist(v.selected_radius_m):"保留原面"}</td></tr>)}</tbody></table></div>}
   {q.ambiguous_pros?.wells>0&&<p className="pg-warning">孔隙度单位待核实 · {q.ambiguous_pros.details?.map(a=>a.well).join("、")} · {count(q.ambiguous_pros.samples)} 个样本
     {({exclude:"已隔离",percent:"按百分数",fraction:"按小数",mixed:"按逐井设置处理"})[q.ambiguous_pros.action]}</p>}
   <details className="pg-details" open><summary>复核项与例外（{q.warnings?.length||0}）</summary>
    <ul>{q.warnings?.map((v,i)=><li key={i}>{v}</li>)}</ul></details>
   <details className="pg-details"><summary>计算方法与假设</summary><ul>{q.assumptions?.map((v,i)=><li key={i}>{v}</li>)}</ul></details>
 </section>
}
function Transfer({report,dataset,load,project,schema,bridge,projectInfo}){
 const [selected,choose]=useState("all");
 if(!report.details.export)return null;
 const pinned=!!schema.operations["geology.import"]?.fields?.checkpoint;
 const old=bridge?.version&&/^(?:0\.|1\.0(?:\.|$)|1\.1\.0(?:\.|$))/.test(bridge.version);
 const kinds=groupsFor(selected);
 const logs=kinds.includes("logs"),tops=kinds.includes("tops"),faults=kinds.includes("faults");
 const qc=report.details.export.well_station_qc;
 const blocked=(faults||logs)&&bridgeRestriction(faults?"faults":"logs",schema,bridge,project);
 const sticks=report.details.constraints?.sticks;
 const reason=optionalKinds.filter(k=>kinds.includes(k)).map(k=>
   optionalRestriction(k,schema,bridge,project,projectInfo)).find(Boolean)||
   ((tops||logs)&&!["adaptive","full"].includes(qc?.mode)?precisionNote:
     tops&&qc.markers===0?noMarkers:logs&&emptyLogs(report.details.logs)?noLogs:
     faults&&sticks===0?noFaults:"");
 const saved=savedProject(projectInfo);
 function handoff(write){
  if(!pinned || blocked || (write && reason))return;
  const rows=handoffRows(dataset,report.run_id,selected,write);
  const steps=rows.map(({op,params})=>({op,params}));
  const breakpoints=rows.flatMap((s,i)=>s.breakpoint?[i+1]:[]);
  const label={faults:"原生断层解释 ",base_faults:"三组 + 原生断层 ",all_faults:"全部六组 ",logs:"测井曲线 ",all_logs:"全部五组 ",tops:"井分层 ",all_tops:"三组 + 井分层 "}[selected]||"";
  load({name:"Petrel "+(write?"空白工程交接 ":"导入核对 ")+label+report.run_id.slice(0,8),steps,breakpoints})
 }
 return <section className="pg-card">
  <div className="pg-line wrap"><h3>交接至 Petrel</h3><span className="pg-tag">{project?"请核对目标工程":"尚未连接"}{bridge?.version&&" · Bridge "+bridge.version}</span></div>
  <p className={saved?"pg-warning":"pg-note"}>{saved?inventoryNote:"只允许向独立的未命名空白工程写入。每组先核对，再逐项确认和读回。不会自动保存工程。"}</p>
  {old&&<p className="pg-warning">当前桥接版本只能在这里编排交接流程。实际核对和导入建议在安装 Bridge 1.1.2 或更高兼容版本的新实例中重新检测连接。</p>}
  {/^1\.1\.1(?:\.|$)/.test(bridge?.version||"")&&<p className="pg-warning">建议升级至 Bridge 1.1.2，增加首次导入前的未保存修改检查、工程两次核对和工作轨迹抽查。</p>}
  <div className="pg-line wrap">
   <select aria-label="交接内容" value={selected} onChange={e=>choose(e.target.value)}>
   <option value="all">全部三组</option><option value="surfaces">层面、分层点、边界及断层线</option>
   <option value="wells">井轨迹</option><option value="grid">网格与属性</option>
   {schema.capabilities?.tops&&<><option value="tops">井分层</option><option value="all_tops">三组 + 井分层</option></>}
   {schema.capabilities?.logs&&<option value="logs">测井曲线</option>}
   {schema.capabilities?.tops&&schema.capabilities?.logs&&<option value="all_logs">全部五组（含井分层与测井）</option>}
   {schema.capabilities?.faults&&<><option value="faults">原生断层解释</option><option value="base_faults">三组 + 原生断层</option>
     {schema.capabilities?.tops&&schema.capabilities?.logs&&<option value="all_faults">全部六组（含原生断层）</option>}</>}</select>
   <button disabled={!pinned||!!blocked} className="pt-button" onClick={()=>handoff(false)}>生成核对流程</button>
   <button disabled={!pinned||!!reason} className="pt-button" onClick={()=>handoff(true)}>生成导入流程</button>
  </div>
  {(tops||logs||faults)&&<div className="pg-note" role="status">
    {tops&&topsNote}
    {logs&&<>{tops?" 测井曲线使用第 3 步采纳的解释样本。"+logUnits:logsNote}
      <LogSource logs={report.details.logs}/></>}
    {faults&&<div>{tops?faultBoundary:faultsNote}
      {Number.isSafeInteger(sticks)&&sticks>0&&<div>本批次第 5 步整理了 {count(sticks)} 根断层棒。实际可交接数量以本组预检为准。</div>}</div>}
    {!project&&!bridge&&" 可离线编排，提交前须连接 Bridge "+(faults?"1.4.0":logs?"1.3.0":"1.2.0")+" 或更高兼容版。"}
    {reason&&reason!==inventoryNote&&<p className="pg-warning">{reason}</p>}
  </div>}
  {!pinned&&<p className="pg-warning">请先更新本机服务，以便锁定选中的批次。</p>}
 </section>
}

function ModelLink({dataset,id}){
 const [message,set]=useState("");
 const link=modelAddress(window.location,dataset,id);
 if(!link)return null;
 async function copy(){
  try{
   await navigator.clipboard.writeText(link);
   set("已复制。请在本机同一专家下打开。")
  }catch{set("浏览器未允许直接复制。请选中下方链接，按 Ctrl+C 复制。")}
 }
 return <>
  <div className="pg-line wrap"><button className="pg-link" onClick={copy}>复制本机结果链接</button>
   {message&&<span className="pg-note" role="status">{message}</span>}
  </div>
  {message&&<input readOnly aria-label="本机结果链接" value={link} onFocus={e=>e.target.select()}/>}
 </>
}

function RunView({row,agent,api,load,refresh,busy,project,schema,revise,job,initialRun,bridge,projectInfo}){
 const [older,extend]=useState([]),[more,hasMore]=useState(null),[listError,issue]=useState("");
 const recent=row?.runs||[],dataset=row?.dataset;
 const runs=[...recent,...older.filter(r=>!recent.some(s=>s.run_id===r.run_id))];
 const available=more??(recent.length>0&&recent.length<row?.run_count);
 const [choice,choose]=useState(initialRun||""),[record,show]=useState(null),[error,fail]=useState("");
 const [check,again]=useState(0);
 const listed=runs.find(r=>r.run_id===choice);
 // A link can refer to an older batch outside the 20 most recent results.
 // Never substitute the newest run if the requested receipt is unavailable.
 const run=choice?(listed||{run_id:choice}):runs[0];
 const report=record?.run_id===run?.run_id?record:null;
 const earlier=()=>job("读取记录",async()=>{
  const before=runs[runs.length-1]?.run_id;
  if(!before)return;
  issue("");
  try{
   const path="model/history?dataset="+encodeURIComponent(dataset)+"&before="+encodeURIComponent(before);
   const page=ensure(await api(path,agent)).result;
   if(page.dataset!==dataset||page.before!==before)throw Error("记录与当前资料不符，请刷新后重试。");
   extend(current=>[...current,...page.runs.filter(r=>!current.some(s=>s.run_id===r.run_id))]);
   hasMore(page.more)
  }catch(e){issue(e.message)}
 });
 useEffect(()=>{
  let stopped=false;show(null);fail("");
  if(run&&dataset)api("model/report?dataset="+encodeURIComponent(dataset)+"&run_id="+encodeURIComponent(run.run_id),agent)
   .then(r=>{
    if(stopped)return;
    const result=ensure(r).result;
    if(result.run_id!==run.run_id||result.dataset!==dataset)throw Error("回执与所选资料或批次不符，请重新核对。");
    show(result)
   })
   .catch(e=>{if(!stopped)fail(e.message)});
  return ()=>{stopped=true}
 },[agent,dataset,run?.run_id,run?.stage,run?.updated,check]);
 if(!run)return <section className="pg-card">
  <h3>从输入到模型</h3>
  <p className="pg-note">选择本机资料，在左侧生成流程后进入工作台运行。各阶段会保存独立回执，计算结果可在这里查看。</p>
  <ol className="pg-route">{geologyGroups[0][1].map((op,i)=><li key={op}>
   <span>{String(i+1).padStart(2,"0")}</span><div><b>{geologyNames[op]}</b>
   <small>{schema.operations[op]?.description}</small></div></li>)}</ol>
 </section>;
 function useParameters(adjust,prompt="",exportChanges=null,selected=1,logSettings=null){
  const steps=Object.entries(report.params).map(([stage,params])=>{
   const op="geology."+stage;
   const checkpoint=schema.operations[op].fields.checkpoint?{checkpoint:run.run_id}:{};
   return {op,params:{dataset,...params,...checkpoint}}
  });
  const doc={name:"复用 · "+report.run_id.slice(0,8),steps,breakpoints:steps.length>=8?[8]:[]};
  if(logSettings){
   if(steps[2]?.op!=="geology.logs"||steps[2].params.checkpoint!==report.run_id||selected!==3)return;
   Object.assign(steps[2].params,logSettings);
   doc.name="逐井单位核对 · "+report.run_id.slice(0,8);
  }
  if(exportChanges){
   const stage=steps[8];
   if(stage?.op!=="geology.export"||stage.params.checkpoint!==report.run_id)return;
   Object.assign(stage.params,exportChanges);
   const name=Object.hasOwn(exportChanges,"well_tolerance_m")?"井轨迹 "+trajectoryMode(stage.params.well_tolerance_m):stage.params.mapaxes?"MAPAXES":"绝对坐标";
   doc.name=name+" · "+report.run_id.slice(0,8);
   load(doc,false,9);
   return
  }
  if(adjust)revise({...doc,basis_run:report.run_id},prompt);
  else load(doc,false,selected)
 }
 return <>
  <section className="pg-card">
   <div className="pg-line wrap"><h3>运行记录</h3><div className="pg-line wrap">
    {available&&<button className="pg-link" disabled={!!busy} onClick={earlier}>{listError?"重试读取更早批次":"加载更早批次"}</button>}
    <button className="pg-link" disabled={!!busy} onClick={()=>{extend([]);hasMore(null);issue("");again(n=>n+1);refresh()}}>刷新</button>
   </div></div>
   {listError&&<p role="alert" className="pg-warning">{listError}</p>}
   <select aria-label="选择模型批次" value={run.run_id} onChange={e=>choose(e.target.value)}>
    {choice&&!listed&&<option value={choice}>指定批次 · {choice}</option>}
    {runs.map(r=><option key={r.run_id} value={r.run_id}>{displayRun(r)+" · "+r.run_id.slice(0,6)}</option>)}
   </select>
   {error?<p className="pg-warning" role="alert">批次 {run.run_id} · {error} <button className="pg-link" disabled={!!busy} onClick={()=>again(n=>n+1)}>重试核对这批</button></p>:!report?<p className="pg-note" role="status">正在核对批次文件摘要…</p>:<>
    <div className="pg-line wrap pg-space"><b>{report.summary}</b><div className="pg-line wrap">
     <button className="pt-button" disabled={!!busy} onClick={()=>useParameters(false)}>复用这批参数</button>
     {schema.capabilities?.revision&&<button className="pt-primary" disabled={!!busy} onClick={()=>useParameters(true)}>让 AI 调整这批参数</button>}
    </div></div>
    <div className="pg-id">批次 {report.run_id} · {Object.keys(report.params).length} 个节点 · {Object.values(report.elapsed).reduce((a,b)=>a+b,0).toFixed(1)} 秒</div>
    <ModelLink key={report.run_id} dataset={dataset} id={report.run_id}/>
    {report.details.export&&schema.operations["geology.export"]?.fields?.mapaxes&&
     <details className="pg-details"><summary>GRDECL 坐标 · {report.params.export.mapaxes?"局部原点与 MAPAXES":"绝对坐标"}</summary>
      {report.details.export.grdecl_origin_m&&<p>局部原点 X、Y（米）　{report.details.export.grdecl_origin_m.join("，")}</p>}
      <p className="pg-note">若读取器按单精度处理大坐标，可选局部原点。请先核实接收软件支持 MAPAXES，导入后用已知网格点核对绝对位置。该选项只影响 GRDECL，井表和 Ocean 文件仍沿用原坐标约定。</p>
      <button className="pt-button" disabled={!!busy} onClick={()=>useParameters(false,"",{mapaxes:!report.params.export.mapaxes})}>
       {report.params.export.mapaxes?"准备绝对坐标版":"准备 MAPAXES 版"} · 仅第 9 步</button>
      <p className="pg-note">载入工作台后再运行。将派生新批次，保留前八步和原文件。</p>
     </details>}
    {report.details.export&&schema.operations["geology.export"]?.fields?.well_tolerance_m&&
      <TrajectoryExport report={report} busy={busy} prepare={v=>useParameters(false,"",{well_tolerance_m:v})}/>}
    {report.details.export&&schema.capabilities?.resqml&&<ResqmlDownload key={[agent,dataset,report.run_id,report.hashes["export.json"]].join("/")} {...{api,agent,report,busy}}/>}
    <details className="pg-details"><summary>本机文件与节点回执</summary>
     <p className="pg-note">输出位置</p><input readOnly aria-label="模型输出目录" value={report.directory} onFocus={e=>e.target.select()}/>
     <p className="pg-note">源数据 SHA-256</p><code>{report.fingerprint}</code>
     {Object.entries(report.details).map(([k,v])=><details key={k}><summary>{geologyNames["geology."+k]} · {report.elapsed[k]} 秒</summary>
      <pre>{JSON.stringify(v,null,2)}</pre></details>)}
    </details>
   </>}
  </section>
  {report&&<>
   <Analysis key={report.run_id} {...{agent,api,dataset,report,schema,job,busy,runs}}
    editUnits={changes=>useParameters(false,"",null,3,changes)}
    editSurveys={()=>useParameters(false,"",null,2)}
    prepare={(radius,wells)=>useParameters(true,"只把第 7 步改为同层限距，搜索半径 "+radius+" 米，最少井数 "+wells+"，其他参数不变。保留九步流程，在质检和导出前暂停。")}/>
   <Transfer key={report.run_id} {...{report,dataset,load,project,schema,bridge,projectInfo}}/>
  </>}
 </>
}
function Manual({row,api,agent,job,load,busy}){
 const p=row.profile||{},pair=p.interval||["",""];
 const [top,setTop]=useState(pair[0]),[base,setBase]=useState(pair[1]);
 const [limited,limit]=useState(false),[radius,changeRadius]=useState("1500"),[minimum,changeMinimum]=useState("3");
 const [dims,resize]=useState([64,72,8]),[honor,preserve]=useState(false),[points,toggle]=useState(true);
 const submit=()=>job("生成手工流程",async()=>{
  const r=ensure(await api("model/plan",agent,{mode:"manual",dataset:row.dataset}));
  const [nx,ny,nz]=dims.map(Number);
  Object.assign(r.steps[3].params,{nx,ny,top,base,honor_intermediate:honor});r.steps[5].params.nz=nz;
  if(limited){
   if(!(Number(radius)>=1&&Number(radius)<=20000&&Number.isInteger(Number(minimum))&&Number(minimum)>=1&&Number(minimum)<=8))
    throw Error("请填写 1 至 20,000 米的搜索半径和 1 至 8 的整数井数。更多邻点可在工作台第 7 步调整。");
   Object.assign(r.steps[6].params,{same_k_radius_m:Number(radius),min_wells:Number(minimum)})
  }
  if(honor&&nz<Number(base[1])-Number(top[1]))throw Error("总层数不能少于砂组区间数。");
  const valid=await api("plan",agent,{steps:r.steps});
  if(!valid.ok)throw Error("第 "+valid.error.index+" 步 · "+(Object.values(valid.error.errors||{}).join(" ")||valid.error.message));
  load({...r,name:top.toUpperCase()+" – "+base.toUpperCase()+" 手工建模",breakpoints:points?[8,9]:[]})
 });
 return <>
  <div className="pg-fields">{[["顶面",top,setTop],["底面",base,setBase]].map(([k,value,fn])=><label key={k}>{k}
   <select value={value} onChange={e=>fn(e.target.value)}>{p.depths?.map(z=>
    <option key={z} value={z}>{labelFor(row,z)}{p.picked?.includes(z)?" · 有井点":""}</option>)}</select></label>)}</div>
  <div className="pg-fields">{["X 向格数","Y 向格数","总层数"].map((label,i)=><label key={i}>{label}
   <input type="number" min={i===2?1:4} max={i===2?32:200} step={1} value={dims[i]} onChange={e=>resize(dims.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div>
  <label className="pg-check"><input type="checkbox" checked={honor} onChange={e=>preserve(e.target.checked)}/>保留中间砂组顶面</label>
  <label className="pg-check"><input type="checkbox" checked={limited} onChange={e=>limit(e.target.checked)}/>属性只用同层限距井点</label>
  {limited&&<>
   <div className="pg-fields">
    <label>同层搜索半径（米）<input min="1" max="20000" type="number" step="any" value={radius} onChange={e=>changeRadius(e.target.value)}/></label>
    <label>最少井数<input min="1" max="8" type="number" step="1" value={minimum} onChange={e=>changeMinimum(e.target.value)}/></label>
   </div>
   <p className="pg-note">按属性分别取同一 K 层、断层可见的不同井。孔隙度井数不足的格子停用，岩性不足留空。</p>
  </>}
  <label className="pg-check"><input type="checkbox" checked={points} onChange={e=>toggle(e.target.checked)}/>质检与导出前暂停</label>
  <button className="pt-primary pg-wide" disabled={!!busy||!pair[0]} onClick={submit}>载入九步手工流程</button>
  <p className="pg-note">进入工作台后仍可增删节点、填写参数与保存流程。</p>
 </>
}
const retained=new Map();
function AgentComposer({merge,row,agent,api,job,say,load,busy,current,revise,schema,bridge,project,projectInfo,record}){
 const key=agent+"/"+row.dataset;
 const [prompt,edit]=useState(retained.get(key)?.prompt??templates[0][1]);
 const [draft,set]=useState(retained.get(key)?.draft||null);
 const [issue,warn]=useState("");
 const pins=draft?.steps.slice(1).map(s=>s.params.checkpoint)||[];
 const reference=draft?.basis_run||(pins[0]&&pins.every(id=>id===pins[0])?pins[0]:"");
 function detach(){
  const steps=draft.steps.map(({op,params})=>{
   const copy={...params};
   delete copy.checkpoint;
   return {op,params:copy}
  });
  const next={mode:"basis",name:draft.name,steps,breakpoints:draft.breakpoints};
  set(next);retained.set(key,{prompt,draft:next});warn("");
  say("编排草稿已解除批次关联。参数和断点已保留，原流程与批次未变。建议从第一步开始运行。")
 }
 const send=()=>job("AI 编排",async()=>{
  warn("");
  try{
   const plan=ensure(await api("model/plan",agent,{mode:"ai",dataset:row.dataset,prompt,previous:draft?.steps,
    previous_breakpoints:draft?.breakpoints,basis_run:draft?.basis_run||undefined}));
   const stages=geologyGroups[0][1];
   if(plan.executed||plan.requires_confirmation||!Array.isArray(plan.steps)||!plan.steps.length||
      plan.steps.length>stages.length||plan.steps.some((step,i)=>step?.op!==stages[i]||
        step.params?.dataset!==row.dataset||schema.operations[step.op]?.requires_confirmation||
        Object.hasOwn(step.params,"project")))throw Error("AI 只能生成当前资料的连续本地建模步骤。交接须在载入时手动选择。");
   record("draft",null);
   if(draft?.originKey)plan.originKey=draft.originKey;
   set(plan);retained.set(key,{prompt,draft:plan});say("AI 草稿已通过参数校验，尚未执行。");
  }catch(e){record("draft",null,e);warn(e.message)}
 });
 return <>
  {schema.capabilities?.revision&&current&&current.steps.every(s=>s.params.dataset===row.dataset)&&<>
    <button className="pg-link" disabled={!!busy} onClick={()=>revise(current)}>用工作台当前流程继续编排</button>
    {current.withHandoff&&<p className="pg-note">只用前九步继续编排。选择「应用到原流程」可保留其他节点及自设断点。</p>}
  </>}
  {draft?.mode==="basis"&&<p role="status" className="pg-note">基于「{draft.name}」的 {draft.steps.length} 个步骤。输入希望修改的参数。</p>}
  {(reference||pins.some(Boolean))&&<div className="pg-note">
   {reference?"将核对参考批次 "+reference.slice(0,8)+"，查找最早需要重算的步骤。":"各节点的起始批次不同，将保留各自的选择。"}
   <button type="button" className="pg-link" disabled={!!busy} onClick={detach}>解除批次关联，保留参数与断点</button>
  </div>}
  <div className="pg-chips">{templates.map(([name,text])=><button key={name} disabled={!!busy} onClick={()=>edit(text)}>{name}</button>)}</div>
  <textarea rows={5} maxLength={2500} aria-label="地质建模指令" placeholder="例如，只把邻点数改成 6，其他参数不动。" value={prompt} onChange={e=>edit(e.target.value)} disabled={!!busy}/>
  <p className="pg-note">指令和可调参数将交给当前专家模型。请勿输入井名、坐标或文件路径。原始文件与手册正文留在本机。</p>
  <div className="pg-line">
   {draft&&<button className="pt-button" disabled={!!busy} onClick={()=>{retained.delete(key);set(null);warn("");edit(templates[0][1])}}>新一轮</button>}
   <button className="pt-primary pg-wide" disabled={!!busy||!prompt.trim()} onClick={send}>{busy==="AI 编排"?"生成与校验中…":draft?"按指令修改草稿":"AI 生成建模草稿"}</button>
  </div>
  {issue&&<div role="alert" className="pg-warning">{issue}</div>}
  {draft&&draft.mode!=="basis"&&<div className="pg-proposal">
   <b>{draft.name}</b><p className="pg-id">{draft.model} · 校验 {draft.attempts} 次 · {draft.steps.length} 个节点</p>
   <p>{draft.reason}</p>
   {schema.capabilities?.resqml&&draft.steps.length===9&&<p className="pg-note">执行至导出后，可在该批次下载 RESQML 交换包。写入 Petrel 工程需另行核对。</p>}
   {draft.previous_count>0&&<div className="pg-diff">
    <b>与上一版比较</b>
    {draft.changes.map(c=>{
     const display=c.field==="well_tolerance_m"?trajectoryMode:showValue;
     return <p key={c.index+c.field}>第 {c.index} 步 · {geologyLabels[c.field]||c.field}　{display(c.before)} → {display(c.after)}</p>
    })}
    {!draft.changes.length&&draft.steps.length===draft.previous_count&&<p>模型计算参数未改变。</p>}
    {draft.previous_count!==draft.steps.length&&<p>步骤数 {draft.previous_count} → {draft.steps.length}</p>}
    <p>断点 {draft.breakpoints.length?draft.breakpoints.join("、"):"无"}</p>
   </div>}
   {draft.basis_run&&<p className="pg-note">参考批次 {draft.basis_run.slice(0,8)}。{draft.restart_at?"从第 "+draft.restart_at+" 步开始有变化。":"计算参数与原批次一致。"}</p>}
   <details className="pg-details"><summary>检查节点与参数</summary>
    {draft.steps.map(({op,params},i)=><div key={i}><b>{i+1} · {geologyNames[op]} {draft.breakpoints?.includes(i+1)?"· 断点":""}</b>
     <p className="pg-note">{Object.entries(params).filter(([k,v])=>k!=="dataset"&&v!=="").map(([k,v])=>
      (geologyLabels[k]||k)+" "+(typeof v==="boolean"?(v?"是":"否"):v)).join(" · ")}</p></div>)}
   </details>
   {draft.repairs?.length>0&&<p className="pg-warning">{draft.repairs.join(" ")}</p>}
   <details className="pg-details"><summary>本机参考资料</summary><SourceList data={draft.references}/></details>
   {draft.originKey&&<div className="pg-note">
     {draft.originKey===current?.originKey&&draft.steps.length===current.steps.length?
      <button className="pt-button pg-wide" disabled={!!busy} onClick={()=>job("合并草稿",async()=>{
        warn("");
        try{merge(draft)}catch(e){warn(e.message)}
      })}>应用到原流程 · 保留断点和后续节点</button>:
      "原流程已改变或步骤数量不同。请从工作台当前流程重新编排，或另行载入新草稿。"}
   </div>}
   <DraftLoader stages={geologyGroups[0][1]} info={projectInfo} {...{draft,schema,bridge,project,agent,api,job,busy,load,warn}}/>
  </div>}
 </>
}

export function GeologyPanel({merge,agent,schema,api,load,say,job,project,busy,current,target,bridge,projectInfo,record}){
 const [rows,list]=useState(null),[key,choose]=useState(target?.dataset||current?.steps?.[0]?.params?.dataset||"");
 const [sequence,next]=useState(0);
 const [path,type]=useState(""),[more,expand]=useState(false);
 const [bindings,bind]=useState([]);
 const [mode,select]=useState("ai"),[error,fail]=useState("");
 const fixed=target&&key===target.dataset;
 const row=rows?.find(r=>r.dataset===key)||(fixed?null:rows?.[0]),profile=row?.profile;
 const identity=row?agent+"/"+row.dataset:agent;
 function revise(doc,prompt=""){
  if(!row)return;
  retained.set(identity,{prompt,draft:{...doc,mode:"basis"}});
  select("ai");next(v=>v+1);
  requestAnimationFrame(()=>document.querySelector('.pt-geology textarea[aria-label="地质建模指令"]')?.focus())
 }
 const refresh=async()=>{
  fail("");
  try{list(ensure(await api("datasets",agent)).result)}
  catch(e){fail(e.message);list([])}
 };
 useEffect(()=>{refresh()},[agent]);
 const attach=()=>job("登记资料",async()=>{
  fail("");
  try{
   const res=ensure(await api("datasets",agent,{path:path.trim(),...(bindings.length?{horizons:bindings}: {})}));
   await refresh();choose(res.result.dataset);type("");bind([]);expand(false);
   say("资料已登记。源目录只读，结果保存到独立批次。")
  }catch(e){fail(e.message)}
 });
 return <main className="pt-geology pt-scroll"><style>{geoStyle}</style>
  <div className="pg-layout">
   <div className="pg-left">
    <section className="pg-card">
     <div className="pg-line"><h3>建模资料</h3>{!!rows?.length&&<button disabled={!!busy} className="pg-link" onClick={()=>expand(!more)}>{more?"收起":"登记目录"}</button>}</div>
     {rows===null&&<p className="pg-note" role="status">正在读取本机数据集…</p>}
     {(more||rows?.length===0)&&<form className="pg-register" onSubmit={e=>{e.preventDefault();attach()}}>
      <label>本机资料总目录<input placeholder="粘贴井头、井轨迹等资料所在目录" value={path} onChange={e=>type(e.target.value)} maxLength={512} disabled={!!busy}/></label>
      <p className="pg-note">登记时计算文件摘要。源文件保留原位，流程只存数据集编号。</p>
      {schema.capabilities?.custom_horizons&&<>
       <label className="pg-check"><input type="checkbox" checked={!!bindings.length}
        onChange={e=>bind(e.target.checked?[{zone:"",file:""},{zone:"",file:""}]:[])}/>手动对应层位与深度面</label>
       {!!bindings.length&&<><p className="pg-note">按从浅到深的顺序填写。分层表中的层位名对应“顶面构造”目录下的深度散点文件，D 编号为流程中的位置。</p>
        {bindings.map((item,i)=><div key={i} className="pg-map-row"><b>D{i+1}-1</b>
         {["zone","file"].map(k=><input key={k} disabled={!!busy} value={item[k]} required
           aria-label={"第 "+(i+1)+(k==="zone"?" 层名称":" 层文件")} placeholder={k==="zone"?"层位名":"深度面文件名"}
           onChange={e=>bind(bindings.map((b,n)=>n===i?{...b,[k]:e.target.value}:b))}/>)}
         <button type="button" aria-label={"移除层位 "+(i+1)} disabled={bindings.length<=2||!!busy} onClick={()=>bind(bindings.filter((_,n)=>n!==i))}>×</button></div>)}
        <button type="button" className="pg-link" disabled={bindings.length>=7||!!busy} onClick={()=>bind([...bindings,{zone:"",file:""}])}>＋ 添加层位</button>
       </>}
      </>}
      <button className="pt-primary pg-wide" disabled={!!busy||!path.trim()}>{busy==="登记资料"?"检查中…":"登记并检查"}</button>
     </form>}
     {error&&<p role="alert" className="pg-warning">{error}</p>}
     {fixed&&rows&&!row&&!error&&<p role="alert" className="pg-warning">当前专家未登记指定资料 {key}。请核对专家和本机资料。
      {rows.length>0&&<button className="pg-link" onClick={()=>choose(rows[0].dataset)}>改看其他资料</button>}
     </p>}
     {row&&<>
      <select aria-label="本机建模资料" value={row.dataset} disabled={!!busy} onChange={e=>{choose(e.target.value);fail("")}}>
       {rows.map(r=><option key={r.dataset} value={r.dataset}>{r.name+" · "+r.dataset.slice(-6)}</option>)}
      </select>
      <div className="pg-summary">
       <b>{count(profile?.wells)} 口井</b><span>{profile?.depths?.length||0} 个深度面</span><span>{count(row.count)} 份文件</span>
      </div>
      {profile?.interval?.length===2&&<p className="pg-note">建议区间 {profile.interval.map(z=>labelFor(row,z)).join(" – ")} · {profile.picked?.length?"优先匹配分层井":"仅依据深度面"}</p>}
      {!!row.horizons?.length&&<p className="pg-note">AI 指令和节点中使用 D 编号。{row.horizons.map((x,i)=>x.zone+" = D"+(i+1)+"-1").join(" · ")}</p>}
      {profile?.issues?.map((msg,i)=><p key={i} className="pg-warning">{msg}</p>)}
      <details className="pg-details"><summary>资料编号与坐标约定</summary><p>{row.path}</p>
       <input onFocus={e=>e.target.select()} aria-label="数据集编号" value={row.dataset} readOnly/>
       <p>建议 X 带号前缀 {count(profile?.x_prefix)} m。仅统一带号，未进行坐标变换。请复核投影和 KB 高程基准。</p>
       <button disabled={!!busy} className="pt-button" onClick={()=>{type(row.path);bind(row.horizons||[]);expand(true)}}>重新核对源资料</button>
      </details>
     </>}
    </section>
    <section className="pg-card">
     <h3>Petrel 地质建模助手</h3>
     <div className="pg-modes" role="group" aria-label="流程创建方式">{[["ai","AI 编排"],["manual","手工搭建"]].map(([id,name])=>
      <button key={id} aria-pressed={mode===id} disabled={!!busy} onClick={()=>select(id)}>{name}</button>)}</div>
     {!row?<p className="pg-note">登记资料目录后，选择 AI 编排或手工搭建流程。</p>:mode==="ai"?
       <AgentComposer merge={merge} key={identity+sequence} {...{agent,api,row,job,busy,load,say,current,revise,schema,bridge,project,projectInfo,record}}/>:
       <Manual key={identity} {...{agent,api,row,job,busy,load}}/>}
    </section>
    <Knowledge key={agent} {...{api,agent,schema}}/>
   </div>
   <div className="pg-right">
    <RunView key={identity} initialRun={fixed&&row?target.run:""} {...{row,agent,api,load,refresh,busy,project,schema,revise,job,bridge,projectInfo}}/>
   </div>
  </div>
 </main>
}
