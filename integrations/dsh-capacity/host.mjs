import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { join, dirname, basename, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { request } from 'node:http'

export const name = 'ugsci-storage-capacity'
export const inject = ['tools', 'skills', 'llm', 'agentDefaultModel', 'webServer', 'profileContext']
const dir = dirname(fileURLToPath(import.meta.url))
const instructions = readFileSync(join(dir, 'inventory.md'), 'utf8')

export function apply(ctx) {
  let active
  const modelRequests = new Map()
  async function answer(msg, send) {
    const controller = new AbortController()
    modelRequests.set(msg.id, controller)
    const timer = setTimeout(() => controller.abort(), 85000)
    try {
      const selection = ctx.agentDefaultModel.currentSelection()
      let text = '', end
      for await (const chunk of ctx.llm.stream({
        ...selection, system: instructions, signal: controller.signal,
        messages: [{ role: 'user', content: [{ type: 'text', text: msg.prompt }] }],
      })) {
        if (chunk.type === 'text-delta') text += chunk.text
        if (chunk.type === 'finish') end = chunk.reason.kind
      }
      if (end !== 'stop' || !text.trim()) throw Error('incomplete')
      send({ id: msg.id, text })
    } catch {
      send({ id: msg.id, error: 'DSH_MODEL_UNAVAILABLE' })
    } finally {
      clearTimeout(timer)
      modelRequests.delete(msg.id)
    }
  }
  function start() {
    if (active) return active
    const pending = new Map()
    const env = {}
    if (ctx.profileContext?.dir) {
      const profile = resolve(ctx.profileContext.dir)
      env.UGSCI_CAPACITY_DATA = resolve(profile,'..','..','extensions','ugsci-capacity',basename(profile),'project-data')
    }
    for (const key of ['SystemRoot','WINDIR','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP','PATH','COMSPEC','LANG','HOME','TMPDIR']) {
      if (process.env[key]) env[key] = process.env[key]
    }
    const child = spawn(join(dir,'runtime','python.exe'), ['-B','-u',join(dir,'worker.py')], {
      cwd:dir, windowsHide:true, env, stdio:['pipe','pipe','inherit'],
    })
    const send = obj => {
      if (child.stdin.writable) child.stdin.write(JSON.stringify(obj)+'\n')
    }
    function close() {
      if (active?.child !== child) return
      active = undefined
      for (const controller of modelRequests.values()) controller.abort()
      for (const {finish} of pending.values()) finish(Error('库容工作台已断开，请检查安装后重试。'))
      child.stdin.end()
      if (child.exitCode === null) child.kill()
    }
    active = {child, close, send, pending}
    child.on('error', close).on('exit', close)
    child.stdin.on('error',close)
    createInterface({input:child.stdout}).on('line', line => {
      let msg
      try { msg = JSON.parse(line) } catch { close(); return }
      if (msg.kind === 'ask') void answer(msg, send)
      else if (msg.kind === 'abort') modelRequests.get(msg.id)?.abort()
      else pending.get(msg.id)?.finish(msg.error ? Error(msg.error) : null, msg.result)
    })
    return active
  }
  const views = new Set()
  function connect(worker) {
    if (!worker.connection) worker.connection = new Promise((ok,fail)=>{
      const id = randomUUID()
      const timer = setTimeout(()=>worker.close(),30000)
      worker.pending.set(id,{finish(error,value){
        clearTimeout(timer)
        worker.pending.delete(id)
        if(error) fail(error)
        else ok(value)
      }})
      worker.send({id,action:'_connect',args:{}})
    })
    return worker.connection
  }
  async function handler(req,res,peer) {
    const reply = (status,detail)=>{
      if (res.destroyed) return
      if (res.headersSent) return res.destroy()
      res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'})
      res.end(JSON.stringify({detail}))
    }
    if (peer?.principal?.kind !== 'owner' || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress))
      return reply(403,'仅限本机 DSH 所有者使用。')
    const page = new URL(req.url,'http://localhost')
    if (page.pathname === '/ugsci-capacity/events' && req.method === 'GET') {
      res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store, no-transform'})
      res.write(': ready\n\n')
      views.add(res)
      const tick = setInterval(()=>res.write(': alive\n\n'),25000)
      res.once('close',()=>{clearInterval(tick);views.delete(res)})
      return
    }
    if (!/^\/ugsci-capacity\/storage-capacity\/(catalog|cases)(\/[a-zA-Z0-9_-]+)*$/.test(page.pathname)
        || !['GET','POST','PUT'].includes(req.method) || req.headers['x-ugsci-panel'] !== '1')
      return reply(403,'请求无效，请从侧栏重新进入库容评估。')
    const unavailable = ()=>reply(503,'本机计算服务未响应。请检查插件目录中的 runtime/python.exe，然后重试。')
    try {
      const {port, secret} = await connect(start())
      if(res.destroyed) return
      const headers={'x-capacity':secret}
      for (const k of ['content-length','content-type']) if(req.headers[k]) headers[k]=req.headers[k]
      const upstream = request({hostname:'127.0.0.1',port,method:req.method,headers,
        path:page.pathname.slice('/ugsci-capacity'.length)+page.search}, response=>{
        res.writeHead(response.statusCode,{
          'content-type':response.headers['content-type'] || 'application/octet-stream',
          'x-content-type-options':'nosniff','cache-control':'no-store',
          'content-security-policy':"default-src 'none'; sandbox"
        })
        response.on('error',unavailable).pipe(res)
      })
      upstream.on('error',unavailable)
      res.on('close',()=>upstream.destroy())
      req.pipe(upstream)
    } catch { unavailable() }
  }
  if (ctx.webServer) ctx.effect(()=>ctx.webServer.register({kind:'prefix',path:'/ugsci-capacity',auth:'required',handler}))
  ctx.on('dispose', () => {
    for (const view of views) view.end()
    active?.close()
  })
  ctx.skills.register({
    name:'ugsci-capacity', source:'runtime', content:instructions,
    description:'库容评估智能体 · 储气库库存评价、资料门控、方法复核、工作气量与库容评估工作台。'
  })
  function tool(action, description, fields={}) {
    ctx.tools.register({
      name:'ugsci_capacity_'+action, description,
      parameters:{ type:'object', properties:fields, required:Object.keys(fields), additionalProperties:false },
      output:{ schema:{type:'string'}, render:(_args,text)=>[{type:'text',text}] },
      async execute(args, exec) {
        exec.signal.throwIfAborted()
        if(action==='open' && ctx.webServer) {
          if (!views.size) return '请在 DSH 左侧导航或「更多」中点击「库容评估」。若没有入口，请刷新插件页。'
          for (const view of views) view.write('data: open\n\n')
          return '已通知 DSH 在主面板打开库容评估。若当前窗口在后台，可直接点击左侧「库容评估」。'
        }
        const worker = start()
        const id = randomUUID()
        return new Promise((resolve,reject) => {
          const stop = () => finish(Error('操作已取消'))
          const timer = setTimeout(()=>finish(Error('工作台服务未响应，请重新打开并检查运行环境。')), 45000)
          function finish(err,result) {
            clearTimeout(timer)
            exec.signal.removeEventListener('abort',stop)
            worker.pending.delete(id)
            if(err) reject(err)
            else resolve(typeof result === 'string'?result:JSON.stringify(result))
          }
          worker.pending.set(id,{finish})
          exec.signal.addEventListener('abort',stop,{once:true})
          worker.send({id,action,args})
        })
      }
    })
  }
  tool('open','仅当用户要求打开库容评估工作台时调用，在 DSH 主面板打开可导入、计算和导出报告的工作台。')
  tool('schema','获取地下储气库库容评估输入格式、计量单位、方法和空白单元。')
  tool('evaluate','用工作台确定性引擎复算用户提供的评估数据。先检查模板，缺失数据不得杜撰。不写入项目。',{
    case_json:{type:'string',description:'符合 ugsci_capacity_schema 的完整 v2 评估 JSON 对象字符串'}
  })
}
