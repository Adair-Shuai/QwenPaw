import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

const dir = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(path.resolve(dir,'../../console/package.json'))
const target = process.argv[2]
const name = JSON.parse(fs.readFileSync(path.join(target,'package.json'),'utf8')).name
const substitute = (s,a,b) => {
  if(!s.includes(a)) throw Error('Workbench source changed near '+a)
  return s.replace(a,b)
}
function adapt(s) {
  s=s.replaceAll('window.QwenPaw.host.React','require("react")')
    .replaceAll('Inventory-agent','库容评估智能体').replaceAll('库存评价智能体','库容评估智能体')
  if(!s.includes('function ScopedApp')) return s
  s=s.replace(/const Q = window.QwenPaw,[\s\S]*?React = Q.host.React;/,'const React = require("react");')
    .replace(/const style = document.createElement[\s\S]*?document.head.appendChild\(style\);/,'export { styles };')
    .replace(/function ScopedApp\(\)[\s\S]*/,'export { App };')
  s=substitute(s,'Q.host.fetch(API + path, init)','panelFetch(API + path, init)')
  // The browser clears the live FileList when the picker resets, before save() resolves.
  s=substitute(s,'upload(e.target.files);','upload(Array.from(e.target.files));')
  const a=s.indexOf('function App() {'), b=s.indexOf('const windowRequest',a)
  if(a<0||b<0) throw Error('App state boundary changed')
  const head=s.slice(a,b).replace(/\[(\w+), (\w+)\] = useState\(/g,'[$1, $2] = usePanelState("$1", ')
    .replace('usePanelState("assistantHidden", false)','usePanelState("assistantHidden", true)')
  s='import { Home, panelFetch, usePanelState } from "native-panel";\n'+s.slice(0,a)+head+s.slice(b)
  s=substitute(s,'  const windowRequest = useRef(0),','  const [reload, retry] = useState(0);\n  const windowRequest = useRef(0),')
  s=substitute(s,'  }, []);\n  const edit = (patch)', '  }, [reload]);\n  const edit = (patch)')
  s=substitute(s,'  const create = () =>\n    run(async () => {','  const create = (step="scope") =>\n    run(async () => {')
  s=substitute(s,'accept(await request("/cases", json({})));\n      setTab("scope");','accept(await request("/cases", json({})));\n      setTab(typeof step==="string" ? step : "scope");')
  s=substitute(s,'    <div className="sc-app sc-workflow">','    <div className="sc-app sc-workflow">\n      {busy && <div role="progressbar" aria-label="处理中" className="uc-progress"/>}')
  const nav=s.indexOf('        <div>\n          <h1 style=',s.indexOf('<aside className="sc-sidebar">'))
  const label=s.indexOf('        <label className="sc-project-select">',nav)
  if(nav<0||label<0) throw Error('Project navigation changed')
  s=s.slice(0,nav)+'        <button className="uc-return" disabled={busy} onClick={()=>run(async()=>{await save(); await refresh();setRecord(null);setAssistantHidden(true)})}><span aria-hidden="true">‹</span>全部项目</button>\n'+s.slice(label)
  s=substitute(s,'  return (\n    <div className="sc-app sc-workflow">',
    '  if(!record) return <Home {...{cases,cat,busy,error,create,open}} retry={()=>{setError("");retry(i=>i+1)}}/>;\n  return (\n    <div className="sc-app sc-workflow">')
  s=s.replace('展开评估助手','评估助手').replace('<button disabled={busy} onClick={calculate}>','<button className="uc-calculate" disabled={busy} onClick={calculate}>')
  s=substitute(s,'<div className="sc-app sc-workflow">',`<div className="sc-app sc-workflow" onKeyDown={e=>{
    if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="s") {
      e.preventDefault()
      if (dirty&&!busy) run(save)
    } else if(e.key==="Escape" && !assistantHidden && !e.defaultPrevented){
      e.stopPropagation()
      setAssistantHidden(true)
    }
  }}>`)
  s=substitute(s,'<button disabled={busy || !dirty} onClick={() => run(save)}>','<button title="保存 (Ctrl+S)" disabled={busy || !dirty} onClick={() => run(save)}>')
  return s
}
await require('esbuild').build({
  entryPoints:[path.join(dir,'client.jsx')],bundle:true,platform:'browser',format:'cjs',
  external:['react'],target:'es2020',minify:true,loader:{'.css':'text'},
  outfile:path.join(target,'client.js'),
  banner:{js:'window.__ModuleLoader__.load({id:'+JSON.stringify(name)+',factory(require){const module={exports:{}};'},
  footer:{js:'return module.exports;}});'},
  plugins:[{name:'native-panel',setup(build){
    build.onResolve({filter:/^native-panel$/},()=>({path:path.join(dir,'home.jsx')}))
    build.onLoad({filter:/\.jsx$/},args=>({
      contents:adapt(fs.readFileSync(args.path,'utf8').replace(/\r\n/g,'\n')),loader:'jsx'
    }))
  }}]
})
