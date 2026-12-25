import {modelTarget, readModelHash} from "./runTarget.js";

const React = window.QwenPaw.host.React;
const {useState} = React;
const units = {exclude:"隔离", percent:"按百分数", fraction:"按小数", mixed:"逐井设置"};
const fmt = (v,d=0) => Number.isFinite(v)
  ? v.toLocaleString("zh-CN",{maximumFractionDigits:d, minimumFractionDigits:d}) : "—";
const pct = v => Number.isFinite(v) ? fmt(v*100,2)+"%" : "—";
const sign = (v, d=0) => Number.isFinite(v) ? (v>0?"+":"")+fmt(v,d) : "—";

function resultFor(reply, dataset, runId) {
  if(!reply?.ok) throw Error(reply?.error?.message || "没有收到计算结果，请重试。");
  if(reply.result?.dataset!==dataset || reply.result?.run_id!==runId)
    throw Error("模型批次不一致，请核实所选资料和批次。");
  return reply.result;
}

function readReference(input, dataset) {
  const text=input.trim();
  if(modelTarget(dataset,text)) return text;
  let address;
  try { address=new URL(text,window.location.href); } catch { return ""; }
  const target=readModelHash(address.hash);
  return address.origin===location.origin && address.pathname===location.pathname &&
    target?.dataset===dataset ? target.run : "";
}

function Summary({result}) {
  const {reference:a,current:b,comparison:c}=result;
  return <div className="pg-comparison" role="status">
    <span className="pg-scroll-note">左右滑动表格可核对完整数值。</span>
    <div className="pg-table"><table aria-label="两批模型概览"><thead><tr>
      <th>批次</th><th>网格</th><th>活动格</th><th>平均孔隙度</th><th>孔隙体积 (m³)</th><th>缺岩性</th>
    </tr></thead><tbody>{[a,b].map((p,i)=>
      <tr key={i}><td>{i?"本次":"基准"} · {(i?result.run_id:result.reference_id).slice(0,8)}</td>
       <td>{p.nx} × {p.ny} × {p.nz}</td><td>{fmt(p.active_cells)}</td><td>{pct(p.porosity_mean)}</td>
       <td>{fmt(p.pore_volume_m3)}</td><td>{fmt(p.missing_lith)}</td></tr>
    )}</tbody></table></div>
    {!result.comparable ? <p className="pg-warning">
      {result.reasons.join(" ")} 两批仅分别列示，无法按单元比较。
    </p> : <>
      <div className="pg-diff">
        <b>共同活动 {fmt(c.common_cells)} 格　新增 {fmt(c.added_cells)} 格　停用 {fmt(c.removed_cells)} 格</b>
        <p>本次孔隙体积相对基准变化 {sign(c.pore_delta_m3,1)} m³。共同格贡献 {sign(c.pore_common_delta_m3,1)} m³，
          新增格贡献 {sign(c.pore_added_m3,1)} m³，停用格扣减 {fmt(c.pore_removed_m3,1)} m³。</p>
        {c.common_cells>0 ? <>
          <p>共同格平均孔隙度由 {pct(c.porosity_reference)} 到 {pct(c.porosity_current)}，
            变化 {sign(c.porosity_delta_pp,3)} 个百分点。绝对变化超过 1 个百分点的有 {fmt(c.porosity_gt_1pp)} 格。</p>
          <p>两批均有岩性代码的 {fmt(c.lith_compared)} 格中，{fmt(c.lith_changed)} 格代码变化。
            只在基准缺失 {fmt(c.lith_missing_reference)} 格，只在本次缺失 {fmt(c.lith_missing_current)} 格，
            两批都缺 {fmt(c.lith_missing_both)} 格。</p>
        </> : <p>两批没有共同活动格，无法核对属性变化。</p>}
      </div>
      <details className="pg-details"><summary>逐 K 层核对</summary>
        <div className="pg-table"><table aria-label="按 K 层核对两批模型"><thead><tr>
          <th>K</th><th>共同格</th><th>新增</th><th>停用</th><th>共同格平均孔隙度变化 (百分点)</th><th>孔隙体积变化 (m³)</th>
        </tr></thead><tbody>{result.layers.map(v=>
          <tr key={v.k}><td>{v.k}</td><td>{fmt(v.common_cells)}</td><td>{fmt(v.added_cells)}</td>
            <td>{fmt(v.removed_cells)}</td><td>{sign(v.porosity_delta_pp,3)}</td><td>{sign(v.pore_delta_m3,1)}</td></tr>
        )}</tbody></table></div>
      </details>
      <p className="pg-note">差值按本次减基准计算。平均孔隙度按格等权，孔隙体积按各格体积加权。静态孔隙体积不能直接换算成储量。</p>
    </>}
  </div>;
}

export function ModelCompare({api,agent,dataset,report,runs,job,busy,value,update,displayRun}) {
  const current=report.run_id;
  const options=runs.filter(r=>r.run_id!==current && r.params.properties);
  const [selected,choose]=useState(report.derived_from || "");
  const [error,fail]=useState("");
  const exists=options.some(r=>r.run_id===selected);
  const change=v=>{choose(v);update(null);fail("")};
  const compare=()=>job("模型对比",async()=>{
    fail("");update(null);
    const ref=readReference(selected,dataset);
    if(!ref){fail("请选取一个基准批次，或粘贴同一资料的批次号或本机链接。");return}
    if(ref===current){fail("请选择另一个批次作基准。");return}
    try{
      const data=resultFor(await api("model/compare",agent,{
        dataset, run_id:current, reference_id:ref
      }),dataset,current);
      if(data.reference_id!==ref || !!data.comparison!==data.comparable)
        throw Error("返回结果与所选基准不符，请重新核对。");
      update(data)
    }catch(e){fail(e.message)}
  });
  return <details className="pg-card pg-review">
    <summary>对比两批模型{value ? " · "+(value.comparable?"同网格":"网格或分层不同") : ""}</summary>
    <p className="pg-note">选择同一资料下已完成属性赋值的基准批次。当前批次为 {current}。</p>
    <div className="pg-line wrap">
      <select aria-label="选择对比基准" disabled={!!busy}
        value={exists || selected===report.derived_from ? selected : ""} onChange={e=>change(e.target.value)}>
        <option value="">从已加载的批次中选择</option>
        {report.derived_from && !options.some(r=>r.run_id===report.derived_from) &&
          <option value={report.derived_from}>派生前的批次 · {report.derived_from}</option>}
        {options.map(r=><option value={r.run_id} key={r.run_id}>
          {r.run_id.slice(0,8)} · {displayRun(r)}{r.run_id===report.derived_from?" · 派生前":""}
        </option>)}
      </select>
      <button className="pt-button" disabled={!!busy||!selected.trim()} onClick={compare}>
        {busy==="模型对比"?"正在核对…":error?"重试所选基准":value?"重新核对两批":"开始对比"}
      </button>
    </div>
    <input aria-label="基准批次号或链接" className="pg-space" maxLength={512}
      disabled={!!busy} value={selected} onChange={e=>change(e.target.value)}
      placeholder="也可以粘贴 16 位批次号或本机结果链接"/>
    {error&&<p role="alert" className="pg-warning">{error}</p>}
    {value&&<Summary result={value}/>}
  </details>
}

function PoreImpact({v}){
  if(!Number.isFinite(v.pore_common_delta_m3))return null;
  return <span className="pg-impact">
    共同格贡献 {sign(v.pore_common_delta_m3,1)} m³ · 新增格贡献 {sign(v.pore_added_m3,1)} m³ ·
    停用格扣减 {fmt(v.pore_removed_m3,1)} m³
  </span>
}

function IndividualTrial({issue,dataset,runId,api,agent,job,busy,edit,reviewed}){
 const entries=issue.details||[];
 const original=entries.map(row=>row.policy||issue.action);
 const [choices,setChoices]=useState(original);
 const [trial,show]=useState(null),[error,fail]=useState("");
 if(!entries.length||entries.length!==issue.wells||entries.length>100||
    new Set(entries.map(row=>row.well)).size!==issue.wells)
   return <p className="pg-note">逐井试算支持最多 100 口井，井名必须唯一。请在资料副本中核实重复表及单位。</p>;
 const change=next=>{setChoices(next);fail("");show(null);reviewed(null)};
 const changed=choices.some((v,i)=>v!==original[i]);
 const go=()=>job("逐井试算",async()=>{
  fail("");show(null);reviewed(null);
  try{
   const value=resultFor(await api("model/units/trial",agent,{dataset,run_id:runId,selections:choices}),dataset,runId);
   const codes=choices.map(v=>({exclude:"x",percent:"p",fraction:"f"})[v]).join("");
   const ref=value.params?.well_units;
   const bound=/[pf]/.test(codes)?/^[a-f0-9]{64}:[xpf]{1,100}$/.test(ref)&&ref.split(":")[1]===codes:ref==="";
   if(value.current!==issue.action||value.rows?.length!==entries.length||
     !value.rows.every((r,i)=>r.policy===choices[i])||!bound||value.params.ambiguous_pros!=="exclude")
     throw Error("逐井口径或待核井已改变，请刷新批次后重新试算。");
   show(value);reviewed(choices)
  }catch(e){fail(e.message)}
 });
 return <details className="pg-details pg-individual">
  <summary>逐井试算与复用</summary>
  <p className="pg-note">每口未标单位井可单独指定。原始最大值仅供查证，已有单位标注的曲线不受影响。</p>
  <div className="pg-picks">
   {entries.map((row,i)=>{
    const result=trial?.rows?.[i];
    return <div key={row.well} className="pg-pick">
     <div><b>{row.well}</b> · {fmt(row.samples)} 点 · 最大值 {Number.isFinite(row.max_positive)?Number(row.max_positive.toPrecision(5)):"—"}</div>
     <label>本批{units[original[i]]}
      <select aria-label={row.well+" 孔隙度解释"} value={choices[i]} disabled={!!busy}
       onChange={e=>change(choices.map((v,n)=>n===i?e.target.value:v))}>
       {["exclude","percent","fraction"].map(k=><option key={k} value={k}>{units[k]}</option>)}
      </select>
     </label>
     {result&&<small>入模样点 {fmt(result.before.samples)} → {fmt(result.after.samples)} ·
       井格控制点 {fmt(result.before.well_cells)} → {fmt(result.after.well_cells)}</small>}
    </div>
   })}
  </div>
  <div className="pg-line wrap">
   <button className="pt-button" disabled={!!busy} onClick={go}>
    {busy==="逐井试算"?"正在试算…":error?"重试逐井试算":trial?"复查这组选择":"试算这组选择"}
   </button>
   <button className="pg-link" disabled={!!busy||!changed} onClick={()=>change(original)}>恢复本批设置</button>
  </div>
  {error&&<p role="alert" className="pg-warning">{error}</p>}
  {trial&&<div className="pg-diff" role="status">
   <b>孔隙体积 {fmt(trial.pore_volume_m3)} m³ · 相对本批 {sign(trial.delta_pct,2)}%</b>
   <p>共 {fmt(trial.active_cells)} 个活动格，新增 {fmt(trial.added_cells)} 格，停用 {fmt(trial.removed_cells)} 格。
    共同格中 {fmt(trial.gt_1pp)} 格的孔隙度绝对变化超过 1 个百分点。</p>
   <PoreImpact v={trial}/>
   {changed&&<>
    <p>仅带入草稿。执行后将从第 3 步派生新批次。请先核实原始单位或将流程标注为假设对照。</p>
    <button className="pt-button" disabled={!!busy} onClick={()=>edit({ambiguous_pros:"exclude",well_units:trial.params.well_units})}>
      将试算设置带入第 3 步
    </button>
   </>}
  </div>}
 </details>
}

export function UnitReview({api,agent,dataset,report,job,busy,value,update,edit,allowIndividual,reviewed}) {
  const [error,fail]=useState("");
  const runId=report.run_id;
  const issue=report.details.logs.ambiguous_pros;
  const check=()=>job("单位试算",async()=>{
    fail("");update(null);
    try{
      const data=resultFor(await api("model/units",agent,{dataset,run_id:runId}),dataset,runId);
      if(data.current!==issue.action)throw Error("单位口径已改变，请刷新后复查。");
      update(data)
    }catch(e){fail(e.message)}
  });
  return <details className="pg-card pg-review">
    <summary>孔隙度单位试算 · {fmt(issue.wells)} 口井待核实</summary>
    <p className="pg-note">未标明单位且正值均不超过 1 的井有 {fmt(issue.samples)} 个正值测点。
      比如 0.08，按百分数代表 0.08%，按小数代表 8%。当前处理方式为{units[issue.action]}。</p>
    <div className="pg-line wrap">
      <button className="pt-button" disabled={!!busy} onClick={check}>
        {busy==="单位试算"?"正在试算…":error?"重试这批单位试算":value?"复查单位影响":"试算三种单位口径"}
      </button>
      <button className="pg-link" disabled={!!busy} onClick={()=>edit()}>到第 3 步核对单位</button>
    </div>
    <p className="pg-note">只读原资料，沿用当前构造与网格，在内存里重新赋值和质检。不会修改流程、模型文件或 Petrel 工程。</p>
    {allowIndividual&&<IndividualTrial {...{issue,runId,dataset,api,agent,job,busy,edit,reviewed}}/>}
    {error&&<p role="alert" className="pg-warning">{error}</p>}
    {value&&<div role="status">
      <span className="pg-scroll-note">左右滑动表格可核对完整数值。</span>
      <div className="pg-table"><table aria-label="不同孔隙度单位假设的影响">
        <thead><tr><th>解释口径</th><th>控制井</th><th>入模点</th><th>活动格</th>
          <th>平均孔隙度</th><th>孔隙体积 (m³)</th><th>相对本批</th></tr></thead>
        <tbody>{value.variants.map(v=>
          <tr key={v.policy}>
            <td>{units[v.policy]}{v.policy===value.current?" · 本批":""}</td>
            {v.available ? <>
              <td>{fmt(v.control_wells)}</td><td>{fmt(v.samples)}</td><td>{fmt(v.active_cells)}</td>
              <td>{pct(v.porosity_mean)}</td><td>{fmt(v.pore_volume_m3)}</td>
              <td>{v.policy===value.current?"基准":sign(v.delta_pct,2)+"%"}</td>
            </> : <td colSpan="6">{v.issue}</td>}
          </tr>
        )}</tbody>
      </table></div>
      <div className="pg-diff">
        {value.variants.filter(v=>v.available&&v.policy!==value.current).map(v=>
          <p key={v.policy}>{units[v.policy]}时，孔隙体积为 {fmt(v.pore_volume_m3)} m³
            {Number.isFinite(v.delta_pct)?"（相对本批 "+sign(v.delta_pct,2)+"%）":""}。新增 {fmt(v.added_cells)} 格，停用 {fmt(v.removed_cells)} 格。
            {v.common_cells ? "共同活动格中，有 "+fmt(v.gt_1pp)+" 格的孔隙度绝对变化超过 1 个百分点。" : "没有共同活动格。"}
            <PoreImpact v={v}/>
          </p>
        )}
      </div>
      <p className="pg-warning">这三种假设均沿用 {fmt(value.max_porosity_pct,2)}% 的孔隙度上限。
        试算无法证明真实单位。请逐井核对原始表头和测井解释说明，口径不一致时保留隔离。</p>
    </div>}
  </details>
}

