const React=window.QwenPaw.host.React;
const {useState,useEffect}=React;
export {Trials} from "./trials.jsx";

export function Selection({rows,idx,start,end,setRange,names}){
  const nodes=rows.map((s,i)=><option key={i} value={i+1}>{i+1} · {names[s.op]||s.op}</option>);
  return <div className="ps-selection">
    <div className="pt-row"><b>选区 {start===end?"第 "+start+" 步":start+" – "+end+" 步"}</b>
      <button onClick={()=>setRange(null)}>跟随选中</button>
      <button onClick={()=>setRange([1,rows.length])}>全选</button></div>
    <div className="ps-columns">
      <label>从<select aria-label="选区起点" value={start} onChange={e=>setRange([+e.target.value,Math.max(+e.target.value,end)])}>{nodes}</select></label>
      <label>到<select aria-label="选区终点" value={end} onChange={e=>setRange([Math.min(start,+e.target.value),+e.target.value])}>{nodes}</select></label>
    </div>
    <small>当前第 {idx+1} 步 · 按住 Shift 点另一节点可选一段</small>
  </div>
}

export function SectionTools({rows,idx,start,end,agent,api,job,say,busy,focus,takeSection,insertPart}){
  const [title,name]=useState(""),[error,warn]=useState(null);
  const [list,replace]=useState([]),[key,select]=useState("");
  const [position,choose]=useState("after");
  const at=position==="before"?idx:position==="end"?rows.length:Math.min(idx+1,rows.length);
  const match=list.find(r=>r.id===key);
  const receive=data=>{
    if(!data?.ok)throw Error(data?.error?.message||"流程库读取失败。");
    replace(data.result.filter(r=>!r.archived));
    if(data.saved)select(data.saved)
  };
  useEffect(()=>{
    let alive=true;
    api("library",agent).then(d=>{if(alive)receive(d)}).catch(e=>{if(alive)warn(e)});
    return ()=>{alive=false}
  },[agent]);
  function doIt(action){
    job("子流程",async()=>{
      warn(null);
      try{
        if(action==="refresh"){receive(await api("library",agent));return}
        if(action==="insert"){
          // The user picked a specific revision. Never substitute an updated definition.
          const data=await api("library",agent);
          receive(data);
          const item=data.result.find(r=>r.id===key&&!r.archived&&r.revision===match?.revision);
          if(!item)throw Error("子流程已归档或更新，请核对最新版本后再插入。");
          insertPart(item.doc,at);
          return
        }
        const part=takeSection(title.trim()||"复制选区");
        if(action==="copy"){insertPart(part,end);return}
        const data=await api("library",agent,{action:"create",doc:part});
        if(!data?.ok)throw Object.assign(Error(data?.error?.message||"未保存，请重新核对选区。"),{index:data?.error?.index&&start+data.error.index-1});
        receive(data);
        say("已将「"+part.name+"」存入本机流程库，可单独打开或插入其他流程。");
      }catch(e){warn(e);if(e.index&&rows[e.index-1])focus(e.index)}
    })
  }
  return <div className="ps-grid">
    {!!rows.length&&<>
      <label>子流程名<input placeholder="例如，属性赋值与质检" value={title} maxLength={120} onChange={e=>name(e.target.value)}/></label>
      <div className="pt-row"><button className="pt-primary" disabled={!title.trim()||!!busy} onClick={()=>doIt("save")}>保存选区</button>
        <button className="pt-button" onClick={()=>doIt("copy")}>复制到选区后</button></div>
      <small>保留内部引用、原生标注和断点。需要外部回执时，请连同来源一起选中。不同算法的对照请用「组合试验」。</small>
    </>}
    <div className="pt-row"><b>从本机流程库插入</b><button onClick={()=>doIt("refresh")}>刷新</button></div>
    <select aria-label="选择子流程" value={match?key:""} onChange={e=>select(e.target.value)}>
      <option value="">请选择已保存流程</option>
      {list.map(r=><option value={r.id} key={r.id}>{r.doc.name} · {r.doc.steps.length} 步 · v{r.revision}</option>)}
    </select>
    {match&&<small>{match.doc.steps.length} 步 · {match.doc.breakpoints.length} 个断点 · 插入副本，执行前重新核对对象与批次。</small>}
    {!!rows.length&&<select aria-label="子流程插入位置" value={position} onChange={e=>choose(e.target.value)}>
      <option value="after">第 {idx+1} 步之后</option><option value="before">第 {idx+1} 步之前</option><option value="end">流程末尾</option>
    </select>}
    <button className="pt-primary" disabled={!match||!!busy} onClick={()=>doIt("insert")}>插入子流程</button>
    {error&&<p className="pt-red" role="alert">{error.message}
      {rows[error.index-1]&&<button onClick={()=>focus(error.index)}>定位第 {error.index} 步</button>}
    </p>}
  </div>
}
