import React from 'react'

export const panelState=new Map()
const listeners=new Set()
let t,back
export function bind(translate,goBack){ t=translate;back=goBack }
function subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
// Keep unsaved project inputs in memory when DSH unmounts the main slot.
export function usePanelState(key,initial){
  if(!panelState.has(key)) panelState.set(key,initial)
  const value=React.useSyncExternalStore(subscribe,()=>panelState.get(key))
  const set=React.useCallback(next=>{
    const old=panelState.get(key)
    const v=typeof next==='function'?next(old):next
    if(!Object.is(old,v)){panelState.set(key,v);for(const f of listeners) f()}
  },[key])
  return [value,set]
}
export function panelFetch(path,init={}){
  const headers=new Headers(init.headers)
  headers.set('X-UGSci-Panel','1')
  return fetch('/ugsci-capacity'+path,{...init,headers,redirect:'error',credentials:'same-origin'})
}
export function Mark({size=18}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.65" aria-hidden="true">
    <path d="M2 13Q12 1 22 13M2 17Q12 9 22 17M2 21Q12 15 22 21M12 2v9m-3-3 3 3 3-3"/>
  </svg>
}
function Plus(){return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5"><path d="M8 2v12M2 8h12"/></svg>}
export function Home({cases,cat,busy,error,create,open,retry}){
  const [query,setQuery]=React.useState('')
  const shown=cases.filter(c=>(c.name+' '+c.cycle).toLowerCase().includes(query.trim().toLowerCase()))
  return <div className="uc-home">
    {(busy||(!cat&&!error)) && <div role="progressbar" aria-label="正在读取项目" className="uc-progress"/>}
    <div className="uc-top">
      <h1>{t('title')}</h1>
      <button className="uc-back" onClick={back}>返回会话</button>
    </div>
    <div className="uc-projects">
      <div className="uc-intro">
        <div><h2>评估项目</h2><p>按储气库和评估周期管理资料、计算结果与报告。</p></div>
        <button className="uc-primary" disabled={busy||!cat} onClick={()=>create()}><Plus/>新建评估</button>
      </div>
      {error && <div role="alert" className="uc-warning">{error} <button onClick={retry}>重新加载</button></div>}
      {!error&&!cat && <p role="status">正在连接本机计算服务…</p>}
      {cat&&cases.length===0&&<div className="uc-empty">
        <Mark size={44}/>
        <h3>新建第一个评估项目</h3>
        <p>先填写评估范围，也可以从 Excel、CSV 或报告中整理资料。</p>
        <button disabled={busy} onClick={()=>create('data')}>从资料开始 <span aria-hidden="true">→</span></button>
      </div>}
      {cases.length>0&&<>
        <div className="uc-filter"><span>全部项目 · {cases.length}</span>
        <input type="search" value={query} onChange={e=>setQuery(e.target.value)} aria-label="搜索项目" placeholder="搜索名称或周期"/></div>
        <div className="uc-list">{shown.map(c=><button disabled={busy} key={c.id} onClick={()=>open(c.id)}>
          <Mark size={22}/><span><strong>{c.name||'未命名评估'}</strong><small>{c.cycle||'待填写评估周期'}</small></span>
          <time>{String(c.updated_at||'').slice(0,10)}</time><span aria-hidden="true">›</span>
        </button>)}</div>
        {!shown.length&&<p>没有匹配的项目。<button onClick={()=>setQuery('')}>清空搜索</button></p>}
      </>}
      <div className="uc-note">项目保存在本机。使用评估助手或方法审查时，相关资料会发送给 DSH 默认模型。</div>
    </div>
  </div>
}
