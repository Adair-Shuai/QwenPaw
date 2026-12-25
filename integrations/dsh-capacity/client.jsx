import React from 'react'
import { App, styles } from '../../plugins/apps/storage-capacity/src/app.jsx'
import { Mark, bind, panelState } from './home.jsx'
import theme from './native.css'

const id='ugsci-capacity'
export const inject=['slots','layout','locale']
function Panel(){
  return <section className="ugsci-native" aria-label="库容评估工作台">
    <style>{styles+theme}</style>
    <App/>
  </section>
}
export function apply(ctx) {
  ctx.effect(()=>ctx.locale.register(id,{zh:{title:'库容评估'},en:{title:'Storage capacity'}}))
  const t=ctx.locale.bind(id)
  bind(t,()=>ctx.layout.selectPanel(null))
  ctx.slots.inject('main',()=>ctx.slots.register({name:'main',key:id,locale:id},Panel))
  ctx.slots.inject('sidebar.panellist',()=>ctx.slots.register({
    name:'sidebar.panellist',id,order:5,label:()=>t('title'),locale:id
  },Mark))
  ctx.effect(()=>{
    const events=new EventSource('/ugsci-capacity/events')
    events.onmessage=({data})=>{
      if(data==='open' && document.visibilityState==='visible') ctx.layout.selectPanel(id)
    }
    const warn=e=>{if(panelState.get('dirty')){e.preventDefault();e.returnValue=''}}
    window.addEventListener('beforeunload',warn)
    return ()=>{events.close();window.removeEventListener('beforeunload',warn)}
  })
}
