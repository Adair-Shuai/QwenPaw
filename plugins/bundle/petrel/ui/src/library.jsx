const React=window.QwenPaw.host.React;
const {useState,useEffect}=React;

export function WorkflowLibrary({agent,api,job,say,load,active,setActive,current,mark,download,busy}){
 const [items,replace]=useState(null),[error,warn]=useState(""),[archived,filter]=useState(false);
 const visible=items?.filter(r=>r.archived===archived);
 function update(data){
  if(!data.ok)throw Error(data.error.message);
  replace(data.result);warn("")
 }
 function refresh(){return api("library",agent).then(update).catch(e=>warn(e.message))}
 useEffect(()=>{let alive=true;api("library",agent).then(data=>{if(alive)update(data)}).catch(e=>{if(alive)warn(e.message)});
   return ()=>{alive=false}},[agent]);
 function action(verb,record){
  job("保存流程",async()=>{
   warn("");
   try{
    const send={action:verb};
    if(record){send.id=record.id;send.revision=record.revision}
    if(verb==="create"||verb==="replace"){
     const doc=current();
     if(verb==="create"){
      const name=window.prompt("给本机流程命名",doc.name+(active?" 副本":""))?.trim();
      if(!name)return;
      doc.name=name
     }
     if(verb==="replace"&&!window.confirm("确定将当前内容保存为「"+record.doc.name+"」的新版本？"))return;
     send.doc=doc;
    }
    const result=await api("library",agent,send);
    update(result);
    if(send.doc){
     const saved=result.result.find(r=>r.id===result.saved);
     if(saved){
      setActive(saved);
      mark(false);
      filter(false);
      say("已存入本机流程库 · "+saved.doc.name+" · 版本 "+saved.revision);
     }
    }else{
     if(active?.id===record.id)setActive(null);
     say(verb==="archive"?"已归档，可在归档列表恢复。":"已恢复到本机流程库。")
    }
   }catch(e){warn(e.message)}
  })
 }
 return <section aria-label="本机流程库" className="pt-library-shelf">
  <h2>本机流程库</h2>
  <p className="pt-muted">在这台电脑上按专家保存可执行流程。换浏览器仍可打开。执行时重新核对工程与工具权限。</p>
  <div className="pt-row pt-import">
   <button disabled={!!busy} className="pt-primary" onClick={()=>action("create")}>将当前流程存入库</button>
   {active&&<button disabled={!!busy} className="pt-button" onClick={()=>action("replace",active)}>更新已打开的流程 · v{active.revision}</button>}
   <button disabled={!!busy} className="pt-button" onClick={()=>filter(!archived)}>{archived?"返回流程库":"查看归档"}</button>
   <button disabled={!!busy} onClick={refresh}>刷新列表</button>
  </div>
  {error&&<p role="alert" className="pt-red">{error}</p>}
  {visible?.map(r=><div className="pl-record" key={r.id}>
   <div className="pl-name"><b>{r.doc.name}</b>
    <small>v{r.revision} · {r.doc.steps.length} 步 · {r.doc.breakpoints.length} 个断点 · {new Date(r.updated).toLocaleString()}</small></div>
   {!archived&&<button disabled={!!busy} className="pt-button" onClick={()=>{try{if(load(r.doc))setActive(r)}catch(e){warn(e.message)}}}>载入工作台</button>}
   <button disabled={!!busy} onClick={()=>download(r.doc)}>下载流程</button>
   <button disabled={!!busy} onClick={()=>action(archived?"restore":"archive",r)}>{archived?"恢复":"归档"}</button>
  </div>)}
  {visible?.length===0&&<p className="pt-muted">{archived?"没有归档。":"可以先在工作台完成参数校验，再将当前流程存入库。"}</p>}
 </section>
}
