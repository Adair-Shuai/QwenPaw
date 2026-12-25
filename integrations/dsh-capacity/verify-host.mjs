// Exercise the packaged JS host and worker without launching a browser or using a paid model.
import assert from 'node:assert/strict'
import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'

const original = cp.spawn
let capture
const urlReady = new Promise(ok => { capture = ok })
cp.spawn = (cmd, args, opts) => {
  const bootstrap = [
    'import worker,asyncio,tempfile,sys',
    'tmp=tempfile.TemporaryDirectory()',
    'worker.service.ROOT=worker.Path(tmp.name)',
    'worker.webbrowser.open=lambda url:print(url,file=sys.stderr,flush=True) or True',
    'asyncio.run(worker.main())',
  ].join('\n')
  const child = original(cmd,['-B','-u','-c',bootstrap],{...opts,stdio:['pipe','pipe','pipe']})
  createInterface({input:child.stderr}).on('line', line=>{
    if (line.startsWith('http://127.0.0.1:')) capture(new URL(line))
  })
  return child
}
syncBuiltinESMExports()
const host = await import(pathToFileURL(resolve(process.argv[2], 'host.mjs')))
const tools = new Map()
let dispose, request, offline = true
host.apply({
  tools:{register:tool=>tools.set(tool.name,tool)},
  skills:{register:skill=>assert.equal(skill.name,'ugsci-capacity')},
  on:(event, callback)=>{ if (event==='dispose') dispose=callback },
  agentDefaultModel:{currentSelection:()=>({provider:'qa',model:'local'})},
  llm:{async *stream(options){
    request=options
    if(offline) throw Error('provider unreachable')
    yield {type:'text-delta',text:'{"reply":"测试已收到",'}
    yield {type:'text-delta',text:'"changes":[]}'}
    yield {type:'finish',reason:{kind:'stop'}}
  }}
})
try {
  const result=await tools.get('ugsci_capacity_open').execute({},{signal:AbortSignal.timeout(15000)})
  const url=await urlReady
  assert(!result.includes(url.hash.slice(1)))
  const call=async (path, body)=>fetch(url.origin+'/storage-capacity/cases'+path,{
    method:body?'POST':'GET',
    headers:{'X-Capacity':url.hash.slice(1),'content-type':'application/json'},
    body:body?JSON.stringify(body):undefined
  })
  const entry=await (await call('',{})).json()
  const path='/'+entry.id
  const body={message:'请检查合成项目',revision:entry.revision,document_ids:[]}
  const fail=await call(path+'/assistant',body)
  assert.equal(fail.status,503)
  assert.match(await fail.text(),/DSH_MODEL_UNAVAILABLE/)
  assert.deepEqual((await (await call(path)).json()).case,entry.case)
  assert.equal(request.provider,'qa')
  assert.equal(request.model,'local')
  assert.match(request.system,/库容评估智能体/)
  assert.match(request.messages[0].content[0].text,/请检查合成项目/)
  offline=false
  const retry=await call(path+'/assistant',body)
  assert.equal(retry.status,200)
  assert.match(await retry.text(),/测试已收到/)
  console.log('PASS JS/Python bridge, private launch, unavailable model, preserved project and retry')
} finally {
  dispose()
  cp.spawn=original
  syncBuiltinESMExports()
}
