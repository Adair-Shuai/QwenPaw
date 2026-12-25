import {curveKey,csvLines,deltaCsv,displayOptions,gasBasisHint,isWellState,pairedDeltas,stateStats,stateText,stats} from "./caseData.js";

const React=window.QwenPaw.host.React;
const {useState,useMemo,useRef,useEffect}=React;
const colors=["var(--accent)","var(--sim-2)","var(--sim-3)"];
const short=(v,p=6)=>!Number.isFinite(v)?"—":Number(v.toPrecision(p)).toLocaleString("en-US",{maximumSignificantDigits:p});
const pad=v=>String(v).padStart(2,"0");
const md=s=>s.slice(0,10);
const stamp=s=>s.replace("T"," ").replace(/\.0+(Z?)$/,"$1");
const niceDate=t=>{
  const d=new Date(t);
  return d.getUTCFullYear()+"-"+pad(d.getUTCMonth()+1)+"-"+pad(d.getUTCDate());
};

function download(csv,curve,kind){
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");
  a.href=url;a.download="Petrel-"+(curve.code||curve.metric).replace(/[^\w\u4e00-\u9fa5-]/g,"_").slice(0,42)+"-"+kind+".csv";
  a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

// Reduce only inside each horizontal pixel. Always retain the temporal order
// of extrema, endpoints and missing intervals. CSV and statistics use all points.
export function graphPath(rows,X,Y){
  let buffer=[],previous,started=false,path="";
  const flush=()=>{
    if(!buffer.length)return;
    let min=0,max=0;
    buffer.forEach((p,i)=>{if(p.raw<buffer[min].raw)min=i;if(p.raw>buffer[max].raw)max=i});
    for(const i of [...new Set([0,min,max,buffer.length-1])].sort((a,b)=>a-b)){
      const p=buffer[i];
      path+=(started?"L":"M")+X(p.t).toFixed(2)+" "+Y(p.raw).toFixed(2);
      if(!started)path+="h0.01";
      started=true;
    }
    buffer=[];
  };
  for(const p of rows){
    if(p.raw===null){flush();started=false;continue}
    const bin=Math.floor(X(p.t));
    if(bin!==previous)flush();
    previous=bin;buffer.push(p);
  }
  flush();return path;
}

// State changes are observed at sample times. Never draw a diagonal
// interpolation through intermediate codes, or bridge a missing interval.
export function statePath(rows,X,Y){
  let path="",last=null;
  for(const p of rows){
    if(p.raw==null){last=null;continue}
    const x=X(p.t).toFixed(2),y=Y(p.raw).toFixed(2);
    if(last===null)path+="M"+x+" "+y+"h0.01";
    else path+="H"+x+(last===p.raw?"":"V"+y);
    last=p.raw;
  }
  return path;
}

// Residuals are discrete observations. Show the full range per pixel without
// drawing interpolated segments across missing or unmatched time steps.
function stemPath(points,X,Y){
  const bins=new Map();
  for(const p of points){
    const x=Math.floor(X(p.t)),span=bins.get(x)||[0,0];
    span[0]=Math.min(span[0],p.raw);span[1]=Math.max(span[1],p.raw);bins.set(x,span);
  }
  let path="";
  for(const [x,[lo,hi]] of bins)path+="M"+x+" "+Y(lo).toFixed(2)+"V"+Y(hi).toFixed(2)+"h0.01";
  return path;
}

function nearest(points,time){
  if(!points.length||time<points[0].t||time>points[points.length-1].t)return null;
  let left=0,right=points.length-1;
  while(left<right){
    const middle=(left+right)>>1;
    if(points[middle].t<time)left=middle+1;else right=middle;
  }
  if(left&&time-points[left-1].t<points[left].t-time)left--;
  return points[left];
}

function Plot({curves,unit,residual=false}){
  const element=useRef(null);
  const categorical=!residual&&curves.every(isWellState);
  const [width,setWidth]=useState(640),[cursor,setCursor]=useState(null);
  useEffect(()=>{
    const resize=()=>{if(element.current?.clientWidth)setWidth(Math.max(100,element.current.clientWidth))};
    resize();const watch=new ResizeObserver(resize);watch.observe(element.current);
    return ()=>watch.disconnect();
  },[]);
  const narrow=width<480,compact=width<214,stackDates=width<148;
  const h=narrow?220:270,top=16,bottom=h-(stackDates?45:31),lo=narrow?65:84,hi=width-12;
  const {paths,X,Y,first,last,ticks,yTicks,min,max,has}=useMemo(()=>{
    let first=Infinity,last=-Infinity,a=Infinity,b=-Infinity;
    for(const {samples} of curves)for(const p of samples){
      first=Math.min(first,p.t);last=Math.max(last,p.t);
      if(p.raw!==null){a=Math.min(a,p.raw);b=Math.max(b,p.raw)}
    }
    const has=Number.isFinite(a);
    if(!has)return {has};
    if(residual){a=Math.min(0,a);b=Math.max(0,b)}
    const delta=(b-a||Math.abs(b)||1)*0.06, min=a-delta,max=b+delta;
    const X=t=>first===last?(hi+lo)/2:lo+(hi-lo)*(t-first)/(last-first);
    const Y=v=>top+(bottom-top)*(max-v)/(max-min);
    const render=residual?stemPath:categorical?statePath:graphPath;
    const paths=curves.map(c=>render(c.samples,X,Y));
    const joints=narrow?1:width<730?3:5;
    const ticks=last===first?[first]:Array.from({length:joints+1},(_,i)=>i===joints?last:first+(last-first)*i/joints);
    const yTicks=categorical?
      [...new Set([b,...[6,5,4,3,2,1].filter(x=>x>a&&x<b),a])]:
      Array.from({length:5},(_,i)=>max-(max-min)*i/4);
    return {paths,X,Y,first,last,ticks,yTicks,min,max,has};
  },[curves,top,bottom,lo,hi,narrow,width,residual]);
  const move=e=>{
    const box=e.currentTarget.getBoundingClientRect();
    if(!box.width)return;
    const x=(e.clientX-box.left)*width/box.width;
    setCursor(first+Math.min(1,Math.max(0,(x-lo)/(hi-lo)))*(last-first));
  };
  const time=cursor!==null&&cursor>=first&&cursor<=last?cursor:null;
  const near=curves.map(c=>time===null?null:nearest(c.samples,time));
  const digits=(max-min)/Math.max(Math.abs(max),Math.abs(min))<0.002?8:5;
  const axis=v=>{
    const num=v*unit.factor;
    return Math.abs(num)>=1e6||Math.abs(num)<0.001&&num?num.toExponential(2):short(num,digits);
  };
  return <div className="sim-plot" ref={element}>
    {!has?<p className="sim-hint">选定时段没有有效数值。请调整日期或核查缺测数据。</p>:
      <><svg width="100%" height={h} viewBox={`0 0 ${width} ${h}`} preserveAspectRatio="none" role="img" aria-label={curves[0].label+" 时间曲线，按各方案实际采样时间绘制"}
        onPointerMove={move} onPointerDown={move} onPointerLeave={()=>setCursor(null)}>
        {yTicks.map((v,i)=><g key={i}><line x1={lo} y1={Y(v)} x2={hi} y2={Y(v)} stroke="var(--line)" strokeDasharray={i===4?"":"3 4"}/>
          <text x={lo-7} y={Y(v)+3.5} textAnchor="end" fontSize={narrow?9:11}>{axis(v)}</text></g>)}
        {ticks.map((t,i)=><text key={i} x={ticks.length===1?width/2:compact?(i?width-2:2):X(t)}
          y={h-10-(stackDates&&ticks.length>1&&!i?14:0)} fontSize={narrow?10:11}
          textAnchor={ticks.length===1?"middle":!i?"start":i===ticks.length-1?"end":"middle"}>
          {last-first<86400000?new Date(t).toISOString().slice(11,19):niceDate(t)}</text>)}
        {residual&&<line x1={lo} y1={Y(0)} x2={hi} y2={Y(0)} stroke="var(--muted)"/>}
        {paths.map((d,i)=><path key={i} d={d} stroke={colors[i]} strokeWidth={residual?2.5:1.9} fill="none" strokeLinejoin="round" strokeLinecap="round"/>)}
        {time!==null&&<line x1={X(time)} y1={top} x2={X(time)} y2={bottom} stroke="var(--muted)" strokeDasharray="3 3"/>}
        {near.map((p,i)=>p&&p.raw!==null&&<circle key={i} cx={X(p.t)} cy={Y(p.raw)} r="4.2" stroke="var(--card)" strokeWidth="1.7" fill={colors[i]}/>)}
      </svg>
      <div className="sim-hover">
        {time===null?<span>移动或轻点曲线查看最近采样点。多方案按各自时刻显示，缺测处断开。</span>:
          near.map((p,i)=><span key={i}><i style={{background:colors[i]}}/>{p?stamp(p.date)+"　"+(categorical?stateText(curves[i],p.raw):p.raw===null?"缺测":short(p.raw*unit.factor,9)):"此时段无采样"}</span>)}
      </div></>}
  </div>;
}

function Values({curve,unit}){
  const [current,page]=useState(1),size=25;
  const state=isWellState(curve);
  const pages=Math.ceil(curve.samples.length/size);
  if(!pages)return null;
  const number=Math.min(current,pages);
  return <details className="sim-table">
    <summary>逐点查看 · {curve.caseName} / {curve.category} · {curve.samples.length.toLocaleString("en-US")} 点</summary>
    <div className="sim-row">
      <button className="pt-button" disabled={number===1} onClick={()=>page(1)}>首页</button>
      <button className="pt-button" disabled={number===1} onClick={()=>page(number-1)}>上一页</button>
      <span>{number} / {pages}</span>
      <button className="pt-button" disabled={number===pages} onClick={()=>page(number+1)}>下一页</button>
      <button className="pt-button" disabled={number===pages} onClick={()=>page(pages)}>末页</button>
    </div>
    <div className="sim-overflow"><table><thead><tr><th>采样时间</th><th>原值</th>{state&&<th>井状态</th>}{unit.factor!==1&&<th>换算值</th>}</tr></thead><tbody>
      {curve.samples.slice((number-1)*size,number*size).map((p,i)=><tr key={i}>
        <td>{stamp(p.date)}</td><td>{p.raw===null?"缺测":String(p.raw)}</td>{state&&<td>{stateText(curve,p.raw)}</td>}
        {unit.factor!==1&&<td>{p.raw===null?"缺测":String(p.raw*unit.factor)}</td>}</tr>)}
    </tbody></table></div>
  </details>;
}

function Comparison({base,other,unit}){
  const result=useMemo(()=>pairedDeltas(base,other),[base,other]);
  const {points,count,common,missing,duplicates,mean,maxAbs,rms,last,peak}=result;
  const [show,toggle]=useState(false);
  const residuals=useMemo(()=>show&&points?[{label:"同刻差值",samples:points.map(({p,delta})=>({...p,raw:delta}))}]:[],[show,points]);
  if(result.state)return <section className="sim-diff" aria-label={"同刻井状态 "+other.caseName}>
    <div className="sim-row sim-title"><strong>同刻井状态 · {base.caseName} 与 {other.caseName}</strong>
      {!!count&&<button className="pt-button" onClick={()=>download(deltaCsv(base,other,points,unit),base,"states")}>导出同刻井状态 CSV</button>}
    </div>
    {common?<p>有效配对 {count} · 状态相同 {count-result.different} · 状态不同 {result.different} · 跳过重复 {duplicates}、缺测 {missing}</p>
      :<p>所选时段没有共同采样时刻，仅叠图。井状态不插值。</p>}
  </section>;
  return <section className="sim-diff" aria-label={"同刻对照 "+other.caseName}>
    <div className="sim-row sim-title"><strong>{isWellState(base)?"井状态叠图":"同刻对照 · "+other.caseName+" − "+base.caseName}</strong>
      {!!count&&<div className="sim-row"><button className="pt-button" aria-pressed={show} onClick={()=>toggle(!show)}>{show?"收起差值图":"查看差值图"}</button>
        <button className="pt-button" onClick={()=>download(deltaCsv(base,other,points,unit),base,"deltas")}>导出同刻差值 CSV</button></div>}</div>
    {result.reason?<p>{result.reason}</p>:!common?<p>所选时段没有共同采样时刻，仅叠图。未插值或拼接累计量。</p>:<>
      <p>共同采样 {common} 个时刻 · 有效配对 {count} · 跳过重复 {duplicates}、缺测 {missing} · {unit.label}</p>
      {!!count&&<><div className="sim-numbers">{[["平均差",mean],["最大绝对差",maxAbs],["均方根差",rms],["末对差值",last]].map(([name,v])=>
        <span key={name}>{name}<b title={String(v*unit.factor)}>{short(v*unit.factor,8)}</b></span>)}</div>
        <p>最大绝对差首次出现于 {stamp(peak)}。仅对相同时刻的唯一有效值做差，不做插值。</p>
        {show&&<Plot curves={residuals} unit={unit} residual/>}</>}
    </>}
  </section>;
}

export function Chart({curves,remove,append,busy}){
  const [from,begin]=useState(""),[to,end]=useState(""),[mode,choose]=useState(0);
  const units=displayOptions(curves[0]),unit=units[mode]||units[0];
  const invalid=!!(from&&to&&to<from);
  const data=useMemo(()=>curves.map(c=>{
    const samples=c.samples.filter(p=>(!from||md(p.date)>=from)&&(!to||md(p.date)<=to));
    return {...c,samples,summary:isWellState(c)?stateStats(samples):stats(samples)};
  }),[curves,from,to]);
  const count=data.reduce((n,c)=>n+c.samples.length,0);
  const commonStart=curves.map(c=>md(c.samples[0].date)).sort().at(-1);
  const commonEnd=curves.map(c=>md(c.samples[c.samples.length-1].date)).sort()[0];
  const native=curves[0].origin==="ocean",state=curves.every(isWellState);
  const basis=curves.map(gasBasisHint).find(Boolean);
  const [first,finish]=curves.reduce(([lo,hi],c)=>{
    const a=md(c.samples[0].date),b=md(c.samples[c.samples.length-1].date);
    return [lo&&lo<a?lo:a,hi&&hi>b?hi:b];
  },["",""]);
  return <>
    <div className="sim-row sim-title">
      <div><h2>{curves[0].label} <small>{curves[0].code||curves[0].template}</small></h2>
        <p className="sim-period"><span>{from||first} 至 {to||finish}</span> <span>{curves.length} 条曲线{from||to?" · 已筛选":""}</span></p></div>
      <button className="pt-button" disabled={!count||invalid} onClick={()=>download(csvLines(data,unit),data[0],"curves")}>导出所选时段 CSV</button>
    </div>
    <div className="sim-row sim-controls">
      <select aria-label="显示单位" value={mode} onChange={e=>choose(+e.target.value)}>
        {units.map((u,i)=><option key={i} value={i}>{u.label}</option>)}
      </select>
      <label>从 <input aria-label="开始日期" type="date" value={from} onChange={e=>begin(e.target.value)}/></label>
      <label>至 <input aria-label="截止日期" type="date" value={to} onChange={e=>end(e.target.value)}/></label>
      {curves.length>1&&<button disabled={commonStart>commonEnd} title={commonStart>commonEnd?"方案间没有重叠的日期":"缩放至所有方案日期重叠的部分，差值仍按相同时刻计算"}
        onClick={()=>{begin(commonStart);end(commonEnd)}}>共同日期</button>}
      <button onClick={()=>{begin("");end("")}}>全部时段</button>
    </div>
    {basis&&<p className="sim-hint sim-basis">{basis}</p>}
    {(curves[0].code==="NAIMFRAC"||curves[0].metric==="FRACTION_IMPLICIT_CELLS_AIM")&&
      <p className="sim-hint">ECLIPSE 300 的 NAIMFRAC 已表示百分数。请核实当前来源，避免重复乘 100。</p>}
    {state&&<p className="sim-hint sim-state-note">按状态码统计采样点数。阶梯线按采样时刻显示变化，真实开关井时间请核对计划和计算日志。
      {native?"Ocean 仅显示原始状态码。请核对模拟器的状态定义。":"原值 0 单独计入其他代码。"}
    </p>}
    {native&&curves[0].metric==="PRODUCTIVITY_INDEX"&&<p className="sim-hint">请核实采液指数 WPI 的量纲。Ocean 返回的单位信息可能与 SMSPEC 不一致，请先查同井同刻原文件。</p>}
    {native&&!state&&<p className="sim-hint">该桥接未提供可验证的数值单位。{unit.factor===1?"仅显示原值。":"当前换算依赖手选的原单位假设，请对照已知时点复核。"}</p>}
    {invalid?<p role="alert" className="pt-red">开始日期晚于截止日期。</p>:<>
      <div className="sim-legends">{curves.map((c,i)=><div key={curveKey(c)}><i style={{background:colors[i]}}/>
        <span>{c.caseName} · {c.category}{c.column?" · 第 "+c.column+" 列":""}</span>
        <button aria-label={"移除曲线 "+c.caseName+" "+c.category} disabled={busy} onClick={()=>remove(c)}>×</button></div>)}</div>
      <Plot curves={data} unit={unit}/>
      {data.slice(1).map(c=><Comparison key={curveKey(c)} base={data[0]} other={c} unit={unit}/>)}
      {data.map((c,i)=>{
        const s=c.summary;
        return <div className="sim-stats" key={curveKey(c)} style={{"--sim-trace":colors[i]}}>
          <div className="sim-row sim-title">
            <strong>{c.caseName} · {c.category}</strong>
            <span>{s.n.toLocaleString("en-US")} 个有效点 · 缺测 {s.missing} · 零值 {s.zeros}{s.duplicates?" · 同刻 "+s.duplicates:""}</span>
          </div>
          {state?<div className="sim-numbers sim-states">
            {s.states.map((count,i)=>count>0&&<span key={i}>{stateText(c,i+1)}<b>{count} 点</b></span>)}
            {s.other>0&&<span>其他代码<b>{s.other} 点</b></span>}
          </div>:<div className="sim-numbers">{[["最小",s.min],["最大",s.max],["样本均值",s.mean],["末值",s.last],["末值减首值",s.delta]].map(([key,v])=>
            <span key={key}>{key}<b title={v===null?"没有有效数值":String(v*unit.factor)}>{v===null?"—":short(v*unit.factor,8)}</b></span>)}</div>}
          {!state&&s.n>0&&s.n===s.zeros&&<p className="sim-hint">所选时段均为零。请核对井状态、关井时间与缺省值，不能据此判定地层压力或产能。</p>}
          {!s.n&&<p>所选时段没有有效样本。</p>}
          {native&&<button className="pt-button" disabled={busy} onClick={()=>append(c)}>将完整曲线统计加入工作台</button>}
          <Values key={from+"/"+to} curve={c} unit={unit}/>
        </div>;
      })}
      <p className="sim-note">{state?"各状态按采样点计数，不能据此推断持续时长。":"均值按有效样本计算。"}统计保留零值，日期筛选包含起止两天。累计量跨重启批次需单独复核。{native?"工作台节点始终统计全曲线原值，页面的日期和换算不会写入节点。":""}</p>
    </>}
  </>;
}
