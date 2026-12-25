import React, {useState} from "react";
import {createRoot} from "react-dom/client";
import css from "./review.css";

// Use the same map, true corner geometry and picking code as the plugin.
// The reader supplies a snapshot in memory and has no network transport.
window.QwenPaw = {host:{React}};
const {GeoPreview} = require("../../../plugins/bundle/petrel/ui/src/GeoPreview.jsx");

const number=(n,p=0)=>Number.isFinite(n)?n.toLocaleString("zh-CN",{
  minimumFractionDigits:p,maximumFractionDigits:p
}):"—";
const pct=(v,p=1)=>Number.isFinite(v)?number(v*100,p)+"%":"—";
const methods={idw:"反距离平方加权",well_mean:"可见井等权均值",shrink_50:"局部插值与同侧井均值各半"};
const linkNames={workflow:"流程 JSON","model.grdecl":"绝对坐标网格",mapaxes:"MAPAXES 网格",absolute:"绝对坐标网格",precision:"精度记录","properties.csv":"属性表","ties.csv":"分层核对表","qc.json":"质检明细"};
const bins=["0 口", "1 口", "2 口", "≥ 3 口"];
const icon = <svg viewBox="0 0 34 35" width="34" height="35" aria-hidden="true">
  <path fill="#1c756c" d="M1 9 17 1l16 8-16 8Z"/>
  <path fill="#42a593" d="M1 13 17 21l16-8v6l-16 8-16-8Z"/>
  <path fill="#91bfad" d="M1 23 17 31l16-8v4l-16 8-16-8Z"/>
</svg>;

function Scores({values}){
 const {poro:p,lith:l}=values;
 const okay=Number.isFinite(p.mae_pp)&&Number.isFinite(p.baseline_mae_pp);
 const known=Number.isFinite(l.accuracy)&&Number.isFinite(l.baseline_accuracy);
 const under=(okay&&p.mae_pp>=p.baseline_mae_pp)||(known&&l.accuracy<=l.baseline_accuracy);
 return <section className="paper">
   <div className="between"><h2>整井留出</h2><small>固定构造面与断层</small></div>
   <table>
    <thead><tr><th>控制点指标</th><th>本模型</th><th>简单对照</th></tr></thead>
    <tbody>
     <tr><td>孔隙度误差 ↓</td><td className={okay&&p.mae_pp>=p.baseline_mae_pp?"warn":""}>{number(p.mae_pp,3)}</td><td>{number(p.baseline_mae_pp,3)}</td></tr>
     <tr><td>岩性命中率 ↑</td><td className={known&&l.accuracy<=l.baseline_accuracy?"warn":""}>{pct(l.accuracy,2)}</td><td>{pct(l.baseline_accuracy,2)}</td></tr>
    </tbody>
   </table>
   <p className="quiet">孔隙度平均绝对误差以百分点计，对照为训练井等井权均值。岩性用训练井众数作对照。孔隙度可预测点占 {pct(p.coverage,2)}，岩性占 {pct(l.coverage,2)}。</p>
   {under&&<p className="notice">至少一项预测指标未超过简单对照。请先核对井控与外推范围，再判断模型用途。</p>}
   <details>
    <summary>留出点与离散度</summary>
    <p>孔隙度可预测 {number(p.predicted)} / {number(p.controls)} 个井格控制点，来自 {number(p.predicted_wells)} 口井。预测标准差为观测的 {pct(p.spread_ratio)}。</p>
    <p>岩性可预测 {number(l.predicted)} / {number(l.controls)} 个井格控制点。未覆盖的控制点不参与精度比较。</p>
   </details>
 </section>
}

function Coverage({item,idx,set}){
 const current=item.coverage[idx];
 const [key,setKey]=useState("poro");
 const rows=current[key];
 return <section className="paper" aria-label="半径对照">
  <div className="between"><h2>同层井控</h2>
    <div className="mode">{item.coverage.map((v,i)=><button key={i} aria-pressed={idx===i} onClick={()=>set(i)}>
      {number(v.radius_m)} 米
    </button>)}</div>
  </div>
  <p className="quiet">按活动格中心统计同 K 层、未被该砂组断层交线遮挡的不同井。改变半径只更新检查结果。</p>
  <div className="between"><b>控制井数量</b>
    <select aria-label="井控属性" value={key} onChange={e=>setKey(e.target.value)}>
     <option value="poro">孔隙度</option><option value="lith">岩性</option>
    </select>
  </div>
  <div className="strip" aria-hidden="true">{rows.map((n,i)=><i key={i} className={"tone"+i} style={{width:pct(n/current.active_cells,4)}}/>)}</div>
  <ul className="counts">
   {rows.map((n,i)=><li key={i}><span><i className={"tone"+i}/>{bins[i]}</span><b>{number(n)} 格</b><span>{pct(n/current.active_cells)}</span></li>)}
  </ul>
  <p className="quiet" aria-live="polite">两项属性各有至少 3 口可见井的活动格共 <strong>{number(current.both_ge3)}</strong> 个，占 <strong>{pct(current.both_ge3/current.active_cells,2)}</strong>。井数不能证明网格位于井网包围范围内。</p>
  <details>
   <summary>各层控制情况</summary>
   <table><thead><tr><th>K</th><th>活动格</th><th>控制井</th><th>0 井格</th><th>≥ 3 井格</th></tr></thead>
    <tbody>{current.layers.map(row=><tr key={row.k}><td>{row.k}</td><td>{number(row.active_cells)}</td><td>{number(row[key+"_wells"])}</td><td>{number(row[key][0])}</td><td>{number(row[key][3])}</td></tr>)}</tbody></table>
  </details>
 </section>
}

function Information({batch}){
 const s=batch.summary,v=batch.validation;
 return <section className="paper">
  <h2>模型范围</h2>
  <dl>{[
    ["层段",batch.zone],["孔隙度估计",methods[batch.method]||batch.method],
    ["搜索范围",v.same_k_radius_m?("同 K 层 · "+number(v.same_k_radius_m)+" 米"):v.same_k_only?"同 K 层":"区间内三维邻域"],
    ...(v.same_k_radius_m?[["每项最少井数",v.min_wells+" 口"]]:[]),
    ["几何有效格",number(v.overall.geometric_cells)],
    ["属性活动格占几何有效格",pct(v.overall.grid_coverage)],
    ["反转格",number(s.inverted_cells)],["断层交线段",number(s.fault_segments)],
    ["活动格总体积",number(s.bulk_volume_m3/1e8,3)+" 亿 m³"],
    ["孔隙体积",number(s.pore_volume_m3/1e8,3)+" 亿 m³"],
  ].map(([k,value])=><div key={k}><dt>{k}</dt><dd>{value}</dd></div>)}</dl>
  <p className="quiet">仅统计已赋孔隙度的活动格。未计净毛比和流体饱和度，不能作为储量。断层交线限制属性插值，不表达断距或封堵性。</p>
  <details><summary>检查各砂组</summary>
    <table><thead><tr><th>砂组区间</th><th>K</th><th>活动格</th><th>孔隙度井</th></tr></thead>
     <tbody>{v.intervals.map((z,i)=><tr key={i}><td>{z.top.toUpperCase()} / {z.base.toUpperCase()}</td><td>{z.first_k}–{z.last_k}</td><td>{number(z.active_cells)}</td><td>{number(z.poro.wells)}</td></tr>)}</tbody></table>
  </details>
 </section>
}

function Precision({data}){
 if(!data)return null;
 const outside=data.values[0].slice(2).some(value=>value>1e-5);
 return <>
  <p className={outside?"notice":"quiet"}>{outside?"绝对坐标版经 XTGeo 读回后的体积误差超过 0.001%。":"两种坐标的 XTGeo 体积误差均在 0.001% 内。"}
   仅在接收软件支持 MAPAXES 时选用局部原点版，核对绝对位置后再使用。</p>
  <details><summary>查看 XTGeo {data.version} 读回误差</summary>
   <table><thead><tr><th>检查项</th><th>绝对坐标</th><th>MAPAXES</th></tr></thead>
    <tbody>{["中心 X 最大差","中心 Y 最大差","总体积相对差","孔隙体积相对差"].map((k,i)=>
      <tr key={i}><td>{k}</td>{data.values.map((arr,j)=><td key={j} className={i>1&&arr[i]>1e-5?"warn":""}>{i>1?pct(arr[i],7):number(arr[i]*1000,3)+" mm"}</td>)}</tr>
    )}</tbody>
   </table>
   <p className="quiet">局部原点 X、Y 为 {data.origin.join("，")} 米。两版采用相同网格、深度和属性，仅对坐标编码做了平移。</p>
  </details>
 </>;
}

function Review({cases}){
 const [choice,choose]=useState(0),[idx,set]=useState(0);
 const batch=cases[choice],c=batch.summary;
 const current=batch.coverage[idx];
 const link="http://127.0.0.1:5173/petrel#petrel-model="+batch.dataset+"/"+batch.run;
 const api=async path=>{
   if(!path.startsWith("model/preview?"))throw Error("离线查看仅提供当前批次的快照。");
   return {ok:true,result:batch.grid}
 };
 return <>
 <style>{css}</style>
 <header className="mast">
   <div className="identity">{icon}<div><div className="kicker">PETREL　/　静态地质建模</div><h1>模型复核</h1></div></div>
   <div className="status"><b>本机快照</b><span>独立查看 · 不连接工程</span></div>
 </header>
 <div className="switcher" role="group" aria-label="模型方案">{cases.map((item,i)=>
   <button key={item.run} onClick={()=>choose(i)} aria-pressed={choice===i}>{item.title}</button>)}
 </div>
 <div className="headline" aria-live="polite">
   <div><small>活动格 / 总格数</small><strong>{number(c.active_cells)} <em>/ {number(c.total_cells)}</em></strong></div>
   <div><small>活动格平均孔隙度</small><strong>{pct(c.porosity_mean,2)}</strong></div>
   <div><small>{number(current.radius_m)} 米内无孔隙度控制井</small><strong>{number(current.poro[0])} <em>格</em></strong></div>
   <a className="launch" href={link} target="_blank" rel="noreferrer">在 5173 打开此批次 ↗</a>
 </div>
 <div className="layout">
  <div className="main">
   <GeoPreview key={batch.run} agent="local" api={api} dataset={batch.dataset} runId={batch.run} coverage={current}/>
   <section className="paper">
    <div className="between"><h2>本机文件</h2><small>批次 {batch.run}</small></div>
    <div className="files">{Object.keys(linkNames).filter(k=>batch.links[k]).map(k=>
      <a key={k} href={batch.links[k]} download>{k==="model.grdecl"&&batch.mapaxes?"MAPAXES 网格":linkNames[k]}{k==="model.grdecl"?" · 原版":""} ↓</a>)}
    </div>
    <p className="quiet" data-review-track>井轨迹交接共 {number(batch.track.stations)} 站。
      {batch.track.tolerance===0?"采用旧版 5 米分箱。":batch.track.tolerance===-1?"保留全部建模站。":
        `按 ${number(batch.track.tolerance*1000,2)} 毫米容差采样，按测深线性回算相对建模站的最大偏差为 ${number(batch.track.max_error*1000,3)} 毫米。`}
    </p>
    <Precision data={batch.precision}/>
    <p className="quiet">建议保留整个目录。仅打开本页也可查看快照。流程在同一台电脑、同一专家下复用，迁移时需重新核对资料绑定。</p>
   </section>
  </div>
  <aside><Scores values={batch.validation.overall}/><Coverage item={batch} idx={idx} set={set}/><Information batch={batch}/></aside>
 </div>
 {cases.length>1&&<section className="paper comparison">
  <div className="between"><h2>方案对照</h2><small>当前井控半径 {number(current.radius_m)} 米</small></div>
  <div className="wide">
  <table><thead><tr><th>方案</th><th>活动格</th><th>几何覆盖</th><th>平均孔隙度</th><th>孔隙度可预测点占比</th><th>孔隙度误差 ↓</th><th>岩性命中率 ↑</th><th>两项均 ≥ 3 井</th></tr></thead>
   <tbody>{cases.map((b,i)=><tr key={b.run} aria-current={choice===i}>
    <td><button onClick={()=>choose(i)}>{b.title}</button></td>
    <td>{number(b.summary.active_cells)}</td>
    <td>{pct(b.validation.overall.grid_coverage,2)}</td>
    <td>{pct(b.summary.porosity_mean,2)}</td>
    <td>{pct(b.validation.overall.poro.coverage,2)}</td>
    <td>{number(b.validation.overall.poro.mae_pp,3)} 个百分点</td>
    <td>{pct(b.validation.overall.lith.accuracy,2)}</td>
    <td>{pct(b.coverage[idx].both_ge3/b.coverage[idx].active_cells,2)}</td>
   </tr>)}</tbody>
  </table>
  </div>
  <p className="quiet">几何覆盖为已赋孔隙度的活动格占几何有效格的比例。可预测点占比按整井留出统计。更换层段或搜索范围会改变样本、覆盖范围和对照井集。请在相同层段和样本范围内比较估计方法。</p>
 </section>}
 <footer>本地地质候选模型 · 井名以序号表示，坐标与属性仍属项目资料。离线查看不会写入 Petrel。<br/>源文件集合 SHA-256　<code>{batch.series}</code></footer>
 </>;
}

async function open(){
 const tag=document.getElementById("batch-data");
 const bytes=Uint8Array.from(atob(tag.textContent),c=>c.charCodeAt(0));
 tag.remove();
 const decoded=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
 const data=await new Response(decoded).json();
 createRoot(document.getElementById("model-review")).render(<Review cases={data}/>);
}
open().catch(e=>{
 const main=document.getElementById("model-review");
 main.setAttribute("role","alert");
 main.textContent="快照打开失败，请用支持本机解压的新版 Edge 或 Chrome 打开完整文件。"+e.message;
});
