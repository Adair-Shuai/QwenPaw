import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
const dir = path.dirname(fileURLToPath(import.meta.url))
const modules = path.resolve(dir, '../../console/node_modules')
const require = createRequire(path.resolve(dir,'../../console/package.json'))
await require('esbuild').build({
  entryPoints:[path.join(dir, 'ui-entry.js')], bundle:true, nodePaths:[modules],
  outfile:path.join(process.argv[2], 'app.js'), format:'iife', target:'es2020',
  minify:true, loader:{'.css':'text'}, define:{'process.env.NODE_ENV':'"production"'},
  plugins:[{name:'dsh-copy',setup(build){
    build.onLoad({filter:/\.jsx$/}, args=>({
      contents:fs.readFileSync(args.path,'utf8')
        .replaceAll('Inventory-agent','库容评估智能体')
        .replaceAll('库存评价智能体','库容评估智能体'),
      loader:'jsx'
    }))
  }}]
})
for (const name of ['react','react-dom','scheduler']) {
  fs.copyFileSync(path.join(modules,name,'LICENSE'),path.join(process.argv[2],name+'.LICENSE'))
}
