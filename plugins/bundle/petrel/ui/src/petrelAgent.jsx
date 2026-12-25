const React=window.QwenPaw.host.React;
const {useEffect,useRef,useState}=React;
const groups={all:"全部资料",manual:"Petrel 手册",ocean:"Ocean 接口",domain:"专业知识",practice:"实践经验"};
const titles={surfaces:"层面",wells:"井轨迹",grid:"网格",tops:"井分层",logs:"测井曲线",faults:"断层解释"};
const conversations=new Map(); // Current tab only. Never store text in browser storage.
const css=`
.pt-root .pa-shell{width:100%;max-width:1360px;align-self:center;min-height:0;flex:1;display:grid;grid-template-columns:minmax(0,1.95fr) minmax(300px,1fr);gap:14px}
.pa-shell .pa-chat{min-height:0;display:flex;flex-direction:column;gap:12px}
.pa-shell .pa-title{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.pa-shell .pa-list{flex:1;min-height:120px}
.pa-shell .pa-turn{margin:4px 4px 16px 0;overflow-wrap:anywhere}
.pa-shell .pa-turn p{white-space:pre-wrap;line-height:1.65}
.pa-shell .pa-query{padding:12px 15px;background:var(--soft);border-radius:12px 12px 2px 12px;margin-left:10%;width:fit-content;max-width:90%;justify-self:end}
.pa-shell .pa-reply{margin:9px 0 10px;padding:0 2px}
.pa-shell .pa-empty{margin:18px auto;max-width:580px}
.pa-shell .pa-badge{color:var(--accent);font-size:12px;font-weight:600}
.pa-shell .pa-fields{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pa-shell .pa-fields select{width:auto}
.pa-shell .pa-fields label{display:flex;align-items:center;gap:5px}
.pa-shell input[type=checkbox]{width:auto;accent-color:var(--accent)}
.pa-shell .pa-foot{display:grid;gap:8px;padding-top:10px;border-top:1px solid var(--line)}
.pa-shell textarea{width:100%;min-height:62px;resize:vertical}
.pa-shell summary,.pt-root .pa-hint summary{cursor:pointer;color:var(--accent);font-weight:600;line-height:1.55}
.pa-shell .pa-source,.pt-root .pa-case{padding:11px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}
.pa-shell .pa-source small,.pa-shell .pa-title small,.pt-root .pa-case small{display:block;font-size:12px;color:var(--muted);margin:4px 0}
.pt-root .pa-case p{margin:5px 0;line-height:1.5}
.pa-shell .pa-case.is-paused{color:var(--muted)}
.pa-shell .pa-info{background:var(--bg);padding:9px 12px;font-size:12px;line-height:1.55;border-radius:8px}
.pa-shell .pa-memory{min-height:0;overflow:auto;overflow-wrap:anywhere}
.pa-shell .pa-memory .pt-button,.pa-shell .pa-case .pt-button{font-size:12px;padding:5px 9px}
.pt-root .pa-hint{font-size:12px;background:var(--bg);margin:8px 0;padding:7px 10px;border-radius:7px}
.pa-shell .pa-err{color:var(--alert);font-size:13px}
.pa-shell .pa-title h2{margin:0}
.pa-shell details{margin:8px 0}
.pa-shell .pa-topic{padding:5px 10px;color:var(--muted);font-size:12px;background:var(--bg);border-radius:5px}
.pa-shell .pa-switch{display:none}
@media(max-width:960px),(max-height:620px){.pt-root .pa-shell{display:block;overflow:auto}
 .pa-shell .pa-chat{height:100%;min-height:438px;gap:8px;margin-bottom:10px}
.pa-shell .pa-list{min-height:85px}
.pa-shell .pa-switch{display:inline-flex}
.pa-shell .pa-title h2{font-size:18px}
.pa-shell .pa-title .pt-button{padding:5px 8px}
}
@media(max-width:540px){.pa-shell .pa-foot{gap:6px}.pa-shell .pa-title{gap:5px}.pa-shell .pa-fields{gap:5px}.pa-shell .pa-title h2{font-size:17px}.pa-shell .pa-empty{margin:4px 0}.pa-shell .pa-foot textarea{height:68px}.pa-shell .pa-foot .pt-muted{font-size:12px}}
`;

function label(c){
  return c.op+(titles[c.kind]?" · "+titles[c.kind]:"");
}
function Evidence({item:c}){
  return <>
    <strong>{c.label}</strong> · {label(c)}
    <small>{c.updated&&new Date(c.updated).toLocaleString()} · 原第 {c.index} 步 · {c.count} 次</small>
    {c.code&&<div>{c.code}{c.fields?.length?" · "+c.fields.join("、"):""}</div>}
    {!!c.changed?.length&&<div>复查时变更的字段 · {c.changed.join("、")}</div>}
    <p>{c.advice}</p>
    <small>证据指纹 · {c.prior_proof&&c.prior_proof+" → "}{c.proof}</small>
  </>;
}

export function CaseHint({api,agent,op,refresh,kind,cases}){
  const [state,set]=useState(null);
  const seq=useRef(0);
  useEffect(()=>()=>{seq.current++},[agent,op,kind,refresh,cases]);
  if(!Array.isArray(cases)||!op)return null;
  const selected=state&&state.op===op&&state.agent===agent&&state.kind===kind&&state.refresh===refresh&&state.snapshot===cases;
  const list=selected?state.cases:cases.filter(c=>c.op===op&&(!kind||kind===c.kind));
  if(!list.length)return null;
  async function verify(e){
    const key=++seq.current;
    if(!e.currentTarget.open)return;
    try{
      const res=await api("assistant",agent,{action:"hints",op,...(titles[kind]?{kind}:{})});
      if(key===seq.current)set({agent,op,kind,refresh,snapshot:cases,cases:res?.ok?res.result.cases:[]});
    }catch{if(key===seq.current)set({agent,op,kind,refresh,snapshot:cases,cases:[]})}
  }
  return <details key={op+"-"+kind} className="px-help pa-hint" onToggle={verify}>
    <summary>同类经验 · {list[0].label} · 仅供核对</summary>
    {list.map(c=><div className="px-lesson pa-case" key={c.id}><Evidence item={c}/></div>)}
  </details>;
}

function References({items}){
  if(!items?.length)return null;
  return <details>
    <summary>核对本机依据 · {items.length} 条</summary>
    {items.map((r,i)=><div className="pa-source" key={i}>
      <div className="pa-badge">{groups[r.category]} · {r.kind}</div>
      <b>{r.title}</b>
      <small>{r.source}</small>
      {r.excerpt&&<div>{r.excerpt}</div>}
    </div>)}
  </details>;
}

function savedChat(agent){
  const previous=conversations.get(agent);
  return previous&&Date.now()-previous.time<1800000?previous:{items:[]};
}

export function PetrelAgent({api,agent,job,busy,say,doc,selectedIndex,focus,refresh,onCases}){
  const [chat,setChat]=useState(()=>savedChat(agent));
  const [question,type]=useState(""), [source,choose]=useState("all"), [remote,useRemote]=useState(false);
  const [db,update]=useState(null), [notice,warn]=useState(""), [page,move]=useState(0);
  const [filter,setFilter]=useState("all"), [expired,expire]=useState(false);
  const live=useRef(false), list=useRef(null), input=useRef(null), rev=useRef(0), shell=useRef(null);
  const draft=(typeof doc==="function"?doc():doc)||{};
  const rows=Array.isArray(draft.steps)?draft.steps:[];
  const chosen=rows[selectedIndex-1];
  const selection=chosen?.op;
  const kind=chosen?.params?.kind;
  const ops=rows.map(r=>r.op);
  const aligned=ops.length<=40&&ops.every(op=>typeof op==="string"&&op);
  function keep(next){
    conversations.set(agent,next);
    if(conversations.size>20)conversations.delete(conversations.keys().next().value);
    setChat(next);
  }
  async function load(){
    const id=++rev.current;
    try{
      const res=await api("assistant",agent,{action:"status"});
      if(!live.current||id!==rev.current)return;
      if(res?.ok){update(res.result);onCases?.(res.result.case_hints||[]);warn("")}
      else warn(res?.error?.message||"本机案例库暂时不可用。");
    }catch{if(live.current&&id===rev.current)warn("读取案例库失败，请重新读取。")}
  }
  useEffect(()=>{
    live.current=true;load();
    return ()=>{live.current=false;rev.current++};
  },[agent,refresh]);
  useEffect(()=>{if(list.current)list.current.scrollTop=list.current.scrollHeight},[chat]);
  function change(body){
    if(body.action==="forget"&&!window.confirm("仅删除当前专家的这条案例。是否继续？"))return;
    if(body.action==="clear_cases"&&!window.confirm("清空当前专家的全部长期案例？此操作无法撤销，不会删除流程或工程。"))return;
    job("管理案例",async()=>{
      rev.current++;
      const res=await api("assistant",agent,body);
      if(!live.current)return;
      if(!res?.ok){warn(res?.error?.message||"更新失败，请重新读取。");return}
      update(res.result);warn("");move(0);
      // Do not leave a deleted case in an earlier source card.
      if(chat.items.some(t=>t.references.some(r=>r.kind==="本机案例"))){
        keep({...chat,items:chat.items.map(t=>({...t,references:t.references.filter(r=>r.kind!=="本机案例")}))});
      }
      onCases?.(res.result.case_hints||[]);
      say("已复查当前专家的案例设置。");
    });
  }
  function clear(){
    job("新建对话",async()=>{
      if(chat.conversation){
        const r=await api("assistant",agent,{action:"clear_chat",conversation:chat.conversation});
        if(!r?.ok){say(r?.error?.message||"未能清空对话。");return}
      }
      conversations.delete(agent);
      if(live.current){setChat({items:[]});type("");expire(false);input.current?.focus()}
    });
  }
  function send(){
    const q=question.trim();
    if(!q||busy||expired)return;
    job("Petrel 助手",async()=>{
      const body={action:"ask",question:q,source,use_model:remote};
      if(aligned){
        body.ops=ops;
        if(selection)Object.assign(body,{op:selection,selected_index:selectedIndex});
        if(titles[kind])body.kind=kind;
      }
      if(chat.conversation)Object.assign(body,{conversation:chat.conversation,turn:chat.turn});
      const response=await api("assistant",agent,body);
      if(!live.current)return;
      if(!response?.ok||response.executed!==false){
        if(response?.error?.code==="ASSISTANT_EXPIRED")expire(true);
        say(response?.error?.message||"助手没有返回有效建议，请重试。");return;
      }
      const result=response.result;
      keep({conversation:result.conversation,turn:result.turn,time:Date.now(),
        items:[...chat.items,{question:q,...result}].slice(-12)});
      type("");
    });
  }
  const cases=(db?.cases||[]).filter(c=>filter==="all"||filter==="selected"&&c.op===selection||
    filter==="issue"&&["failed","unknown","review"].includes(c.status)||
    filter==="pass"&&["recovered","verified","validated","completed","read"].includes(c.status));
  const current=Math.min(page,Math.max(0,Math.ceil(cases.length/8)-1));
  return <div className="pa-shell" ref={shell}>
    <style>{css}</style>
    <section className="pt-pane pa-chat">
      <div className="pa-title">
        <h2>Petrel 专属助手</h2>
        <button className="pt-button pa-switch" onClick={()=>{shell.current.scrollTop=shell.current.clientHeight}}>案例</button>
        <button className="pt-button" onClick={clear} disabled={!!busy}>新建对话</button>
      </div>
      <div className="pa-fields"><span className="pa-topic">仅提供建议 · 无执行权限</span>
        {selection&&<button disabled={!!busy} className="pt-button" onClick={()=>focus(selectedIndex)}>第 {selectedIndex} 步 · {selection}</button>}
      </div>
      <div className="pt-scroll pa-list" role="log" aria-live="polite" ref={list}>
        {!chat.items.length&&<div className="pa-empty">
          <h3>先看依据，再决定怎么改</h3>
          <p>可以围绕当前操作连续追问，或查找本机手册、Ocean 接口和过往案例。不会运行流程、修改工程或替你确认写入。</p>
          <div className="pa-fields">{["搭建工作流时，怎样检查上游引用？","断层棒导入后怎么验证？","预检失败和提交结果未知分别怎么处理？"].map(q=>
            <button className="pt-button" key={q} onClick={()=>{type(q);input.current?.focus()}}>{q}</button>)}</div>
        </div>}
        {chat.items.map(t=><article className="pa-turn" key={t.turn}>
          <p className="pa-query">{t.question}</p>
          <div className="pa-badge">{t.mode==="model"?"当前专家模型 · 建议":"本机检索 · 建议"} · 第 {t.turn} 轮</div>
          <p className="pa-reply">{t.answer}</p>
          {!!t.context?.["主题"]?.length&&<small className="pt-muted">关联主题 · {t.context["主题"].join("、")}</small>}
          {t.diagnostic&&<div className="pa-err">{t.diagnostic.message} 已保留本机建议。</div>}
          {t.warnings.map((text,i)=><div className="pt-muted" key={i}>{text}</div>)}
          <References items={t.references}/>
        </article>)}
      </div>
      <div className="pa-foot">
        <div className="pa-fields">
          <select aria-label="助手知识范围" value={source} onChange={e=>choose(e.target.value)}>
            {Object.entries(groups).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select>
          <label><input type="checkbox" checked={remote} disabled={!!busy} onChange={e=>useRemote(e.target.checked)}/>使用当前专家模型</label>
        </div>
        <div className="pt-muted">{remote?"只向模型发送受控主题、意图、操作顺序、规则与案例信号。问题原文、参数和本机资料原文不发给模型。":"仅在本机检索。对话不写入长期案例，刷新页面后不会恢复对话正文。"}</div>
        <textarea ref={input} rows={3} maxLength={600} aria-label="向 Petrel 助手提问" placeholder="描述建模目标或错误码，请勿粘贴私密资料" value={question} disabled={!!busy}
          onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();send()}}}/>
        <div className="pa-title"><small>{expired?"请先新建对话":question.length+" / 600 · Ctrl + Enter"}</small>
          <button disabled={!!busy||!question.trim()||expired} className="pt-primary" onClick={send}>{busy==="Petrel 助手"?"检索中…":"提问"}</button></div>
      </div>
    </section>
    <aside className="pt-pane pa-memory pt-scroll">
      <div className="pa-title"><h3>本机长期案例 {db&&"· "+db.total}</h3>
        <button className="pt-button pa-switch" onClick={()=>{shell.current.scrollTop=0}}>回到对话</button>
        <button className="pt-button" disabled={!!busy} onClick={load}>重新读取</button></div>
      {notice&&<p className="pa-err" role="alert">{notice}</p>}
      {db&&<>
        <p className="pa-info">仅当前专家可用，最多保留 {db.limit} 条。记录操作、字段名、状态、错误码和证据指纹，不保留参数值、工程信息或原始错误文本。指纹用于本地比对，不能替代本次回执。</p>
        <div className="pa-fields">
          <button className="pt-button" disabled={!!busy} onClick={()=>change({action:"settings",enabled:!db.enabled})}>{db.enabled?"暂停记录与复用":"恢复记录与复用"}</button>
          <button className="pt-button pt-red" disabled={!!busy||!db.total} onClick={()=>change({action:"clear_cases",confirm:true})}>清空案例</button>
        </div>
        <p className="pt-muted">{db.enabled?"已开启自动记录与相似问题提醒。":"已暂停。保留的案例仅供本页管理。"}</p>
        <select aria-label="筛选长期案例" value={filter} onChange={e=>{setFilter(e.target.value);move(0)}}>
          <option value="all">全部案例</option><option value="issue">失败与待核实</option><option value="pass">通过与修复</option>
          {selection&&<option value="selected">当前操作</option>}
        </select>
        {!cases.length&&<p className="pt-muted">当前范围还没有案例。案例只来自工作台实际校验与执行回执。</p>}
        {cases.slice(current*8,current*8+8).map(c=><div className={"pa-case"+(c.enabled?"":" is-paused")} key={c.id}>
          <Evidence item={c}/>
          <div className="pa-fields">
            <button className="pt-button" disabled={!!busy} onClick={()=>change({action:"toggle",id:c.id,enabled:!c.enabled})}>{c.enabled?"停用此例":"启用此例"}</button>
            <button className="pt-button" disabled={!!busy} onClick={()=>change({action:"forget",id:c.id})}>删除此例</button>
          </div>
        </div>)}
        {cases.length>8&&<div className="pa-title">
          <button className="pt-button" disabled={!current} onClick={()=>move(current-1)}>上一页</button>
          <small>{current+1} / {Math.ceil(cases.length/8)}</small>
          <button className="pt-button" disabled={(current+1)*8>=cases.length} onClick={()=>move(current+1)}>下一页</button></div>}
      </>}
    </aside>
  </div>;
}
