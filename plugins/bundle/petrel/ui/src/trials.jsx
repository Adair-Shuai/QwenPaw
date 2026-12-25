const React=window.QwenPaw.host.React;
const {useState,useEffect}=React;
const stages=["wells","trajectories","logs","surfaces","constraints","grid","properties","qc","export"];
const methods={idw:"反距离平方",well_mean:"等井权均值",shrink_50:"50% 收缩"};
const options={
  estimator:["孔隙度估计法","idw,well_mean,shrink_50","properties"],
  neighbors:["近邻点数","4,6,8","properties"],
  same_k_radius_m:["同层半径（米）","1000,1500","properties"],
  nz:["垂向层数","8,12","grid"],
  layers:["按层段建模","d3-1/d4-1,d4-1/d5-1","surfaces"],
  wells:["逐井检查属性控制点","","properties"],
  one:["按当前选区参数计算","",""],
  advanced:["自定义参数与变量","",""]
};
const conditions={"qc.active_cells":"活动格","qc.porosity_mean":"平均孔隙度","qc.inverted_cells":"倒置格",
  "qc.warning_count":"质检警告","qc.pore_volume_m3":"孔隙体积 m³","properties.active_cells":"赋值活动格",
  "properties.poro.wells":"孔隙度井数","well.poro_cells":"指定井孔隙度格数","grid.active_cells":"网格活动格"};
const metricNames={active_cells:"活动格",porosity_mean:"平均孔隙度",pore_volume_m3:"孔隙体积 m³",warning_count:"警告",
  well_poro_cells:"该井孔隙度格数",well_lith_cells:"该井岩性格数",poro_wells:"孔隙度井数",lith_wells:"岩性井数"};
const label={ready:"预检通过",completed:"已完成",paused:"条件未通过，已暂停",failed:"失败"};
const defaults={mode:"estimator",values:options.estimator[1],workers:2,checkpoint:"",gate:"",op:">=",value:"1",json:"",name:""};
const pretty=v=>JSON.stringify(v,null,2);
export function suggestedTrial(rows,lo,hi,prompt){
  const text=prompt.trim();
  if(!text||/(不要|取消|禁止|不必|无需|别再)/.test(text))return null;
  const gate=/网格.{0,12}后.{0,12}(?:质量检查|质检|质量核对)/.test(text);
  const variants=/(?:对比|比较|复制|试试|试验|换).{0,20}(?:估计|插值|算法|孔隙度)/.test(text);
  if(!gate&&!variants)return null;
  const segment=rows.slice(lo-1,hi);
  const found=segment.map((s,i)=>s.op===(gate?"geology.grid":"geology.properties")?lo+i:null).filter(Boolean);
  if(found.length!==1)return {error:"请让选区包含一个"+(gate?"网格":"属性赋值")+"节点，或选择全部后重试。"};
  const start=found[0];
  // Never put an export or a Petrel operation into an implicitly created experiment.
  const end=rows.findIndex((s,i)=>i>=start-1&&i<hi&&s.op==="geology.qc");
  const last=end<0?start:end+1;
  const local=rows.slice(start-1,last);
  if(!local.every((r,j)=>r.op==="geology."+stages[stages.indexOf(gate?"grid":"properties")+j]))
    return {error:"请缩小选区，只包含连续的本地建模步骤。"};
  const form=gate?{...defaults,mode:"one",workers:1,gate:"grid.active_cells",op:">",value:"0",name:"网格后检查"}:
    {...defaults,name:"孔隙度方案对照"};
  return {start,end:last,form,text:gate?"生成网格检查试验，在网格完成后检查活动格数大于 0，再继续所选阶段。":"复制属性参数，对比反距离平方、等井权均值及两者各半三种方式。"};
}
function base(rows,start,end){
  const slice=rows.slice(start-1,end),first=slice[0],dataset=first?.params.dataset;
  const names=slice.map(s=>s.op.split(".")[1]);
  const i=stages.indexOf(names[0]);
  if(i<0||!slice.every((s,j)=>s.op==="geology."+stages[i+j]))throw Error("仅可组合连续的本机地质步骤。请选取井头至导出之间的区间。");
  if(!dataset||slice.some(s=>s.params.dataset!==dataset))throw Error("选区必须绑定同一套本机资料。请在操作参数中核对。");
  const params={};
  slice.forEach(({params:{dataset,checkpoint,...values}},j)=>{params[names[j]]=values});
  return {dataset,start:names[0],end:names[names.length-1],params};
}
function build(input,form){
  const {mode,workers,checkpoint,gate,value,op}=form;
  const output={...input,workers,checkpoint};
  if(!/^[0-9a-f]{16}$/.test(checkpoint))throw Error("请先选定起始批次，或手动填写 16 位批次号。");
  if(mode==="advanced"){
    let raw;
    try{raw=JSON.parse(form.json)}catch{throw Error("自定义参数的 JSON 无效，请核对括号与逗号。")}
    if(!raw||!Array.isArray(raw.items)||Object.keys(raw).some(k=>!["items","params","conditions"].includes(k)))throw Error("仅接受 params、items 和 conditions。");
    return {...output,...raw}
  }
  const params={...input.params},field=options[mode][2];
  if(field&&!params[field])throw Error("请将 "+field+" 阶段加入选区，可使用上方推荐区间。");
  const values=form.values.trim().split(/[,，、\s]+/).filter(Boolean);
  if(mode!=="one"&&(!values.length||values.length>8||new Set(values).size!==values.length))
    throw Error("请输入 1 至 8 个不重复的值，使用逗号分隔。");
  const items=mode==="one"?[{id:"current",label:"选区计算"}]:values.map((v,j)=>{
    const item={id:"case"+(j+1),label:v};
    if(mode==="layers"){
      const pair=v.toLowerCase().split("/");
      if(pair.length!==2)throw Error("请用 d3-1/d4-1 的格式填写层段。");
      return {...item,top:pair[0],base:pair[1]};
    }
    if(mode==="wells")return {...item,well:v};
    if(mode==="estimator"){
      if(!Object.hasOwn(methods,v))throw Error("估计法可用 idw、well_mean 或 shrink_50。");
      return {...item,label:methods[v],value:v}
    }
    if(!Number.isFinite(Number(v)))throw Error("请输入有效数值。");
    return {...item,value:Number(v)}
  });
  if(!["wells","layers","one"].includes(mode))params[field]={...params[field],[mode]:{ref:"item.value"}};
  const rules=[];
  if(gate){
    if(!value.trim()||!Number.isFinite(Number(value)))throw Error("请填写质检阈值。");
    rules.push({ref:gate,op,value:Number(value)})
  }
  return {...output,params,items,conditions:rules}
}

function Result({item,retry,viewModel,dataset,canRun}){
  const measured=Object.entries(item.metrics||{}).filter(([k,v])=>metricNames[k]&&Number.isFinite(v));
  return <article className="ps-result">
    <div className="pt-row"><b>{item.label}</b><span className={item.error?"pt-red":"pt-chip"}>{label[item.status]}</span></div>
    {measured.map(([k,v])=><div className="ps-measure" key={k}><span>{metricNames[k]}</span><b>{v.toLocaleString("zh-CN",{maximumFractionDigits:5})}</b></div>)}
    {item.checks?.map((c,i)=><p key={i}>{conditions[c.ref]||c.ref}　{String(c.actual)} {c.op} {String(c.expected)} · {c.passed?"通过":"未通过"}</p>)}
    {item.error&&<p className="pt-red">{item.error.code} · {item.error.message} {item.error.target}</p>}
    <details><summary>参数与依据</summary><p>{item.summary}</p><pre>{pretty(item.params)}</pre></details>
    {item.run_id&&<button className="pt-button" onClick={()=>viewModel({dataset,run:item.run_id})}>查看批次 {item.run_id.slice(0,8)}</button>}
    {canRun&&<button className="pt-button" onClick={()=>retry(item.id)}>{item.error?"仅重试":"只运行"}「{item.label}」</button>}
  </article>
}
export function Trials({rows,agent,api,job,busy,say,focus,start,end,setRange,trial,setTrial,viewModel}){
  const [state,update]=useState(()=>trial?.form||defaults);
  const [recipes,list]=useState([]),[runs,recent]=useState([]),[err,warn]=useState(null);
  const [record,pick]=useState("");
  const source=rows[start-1]?.params.dataset;
  const patch=changes=>{
    const form={...state,...changes};
    update(form);setTrial(t=>({...t,form}));warn(null)
  };
  const problem=e=>warn({message:e.message||"操作未完成。",target:e.target,index:e.index,code:e.code});
  const valid=d=>{if(!d?.ok)throw d?.error||Error("未收到服务回执。");return d.result};
  const signature=JSON.stringify([rows.slice(start-1,end).map(s=>[s.op,s.params]),start,end,{...state,name:undefined}]);
  const actual=trial?.signature===signature?trial.result:null;
  useEffect(()=>{
    let alive=true;
    recent([]);
    api("datasets",agent).then(d=>{if(alive)recent(valid(d).find(r=>r.dataset===source)?.runs||[])}).catch(e=>{if(alive)problem(e)});
    api("experiments",agent).then(d=>{if(alive)list(valid(d))}).catch(e=>{if(alive)problem(e)});
    return ()=>{alive=false};
  },[agent,source]);
  function suggest(which=state.mode){
    const op=options[which][2]||"properties";
    const a=rows.findIndex(s=>s.op==="geology."+op);
    if(a<0){problem(Error("请先在流程中添加 "+op+" 阶段。"));return}
    const b=rows.findIndex((s,i)=>i>=a&&s.op==="geology.qc");
    setRange([a+1,b<0?a+1:b+1]);warn(null)
  }
  function raw(config){
    const {params,items,conditions=[]}=config;
    return pretty({params,items,conditions})
  }
  function select(value){
    if(value==="advanced"){
      try{
        const config=build(base(rows,start,end),{...state,checkpoint:"0000000000000000"});
        patch({mode:value,json:raw(config)})
      }catch(e){patch({mode:value,json:raw({params:{},items:[{id:"A"}]})})}
    }else patch({mode:value,values:options[value][1]})
  }
  function request(mode,only){
    job(mode==="preview"?"核对方案":"本机组合试验",async()=>{
      warn(null);
      try{
        const config=build(base(rows,start,end),state);
        if(mode==="run"&&(!actual||trial.key!==JSON.stringify(config)))throw Error("方案已变化，请重新核对。");
        const envelope=await api("compose",agent,{mode,config,...(only?{only}:{})});
        const response=valid(envelope);
        const expected=config.items.filter(x=>!only||x.id===only);
        if(response?.mode!==mode||response?.dataset!==config.dataset||response?.checkpoint!==config.checkpoint||
          response?.start!==config.start||response?.end!==config.end||response?.items?.length!==expected.length||
          !expected.every(x=>response.items.filter(r=>r.id===x.id).length===1))throw Error("返回结果与方案不匹配，请核对批次，未自动重复运行。");
        const result=only?{...actual,items:actual.items.map(r=>r.id===only?response.items[0]:r)}:response;
        setTrial({result,signature,form:state,key:JSON.stringify(config)});
        say(mode==="preview"?"已检查方案和来源。未执行建模。":"本机试验结束。请逐项复查结果，未写入 Petrel。")
      }catch(e){problem(e);if(mode==="run")setTrial({form:state})}
    })
  }
  function save(){
    job("保存试验",async()=>{
      try{
        const config=build(base(rows,start,end),state);
        const result=await api("experiments",agent,{action:"create",doc:{name:state.name.trim(),config}});
        list(valid(result));pick(result.saved);warn(null);say("已保存组合试验。只保存参数和来源，不保存运行授权。")
      }catch(e){problem(e)}
    })
  }
  function restore(){
    const doc=recipes.find(r=>r.id===record)?.doc;
    if(!doc)return;
    const c=doc.config;
    const a=rows.findIndex(r=>r.op==="geology."+c.start&&r.params.dataset===c.dataset);
    const b=rows.findIndex((r,i)=>i>=a&&r.op==="geology."+c.end&&r.params.dataset===c.dataset);
    if(a<0||b<0){problem(Error("请打开同一资料且包含 "+c.start+" 至 "+c.end+" 的流程。"));return}
    setRange([a+1,b+1]);
    const form={...defaults,mode:"advanced",checkpoint:c.checkpoint,workers:c.workers||1,json:raw(c),name:doc.name+" 副本"};
    update(form);setTrial({form});warn(null);
    say("已载入试验定义，未修改原工作流。请复查来源与参数。")
  }
  const halted=actual?.items.some(s=>s.status==="failed");
  const firstGate=!!state.gate;
  const preset=state.mode!=="advanced";
  return <div className="ps-grid">
    <small>从指定批次派生新结果，最多 8 项。仅运行本机选区，按条件暂停。工作台断点属于单步调试，不会进入试验。</small>
    {!!recipes.length&&<div className="pt-row"><select aria-label="已保存试验" value={record} onChange={e=>pick(e.target.value)}>
      <option value="">选择试验定义</option>{recipes.filter(r=>!r.archived).map(r=><option key={r.id} value={r.id}>{r.doc.name}</option>)}
    </select><button className="pt-button" disabled={!record} onClick={restore}>载入试验</button></div>}
    <label>循环内容<select value={state.mode} onChange={e=>select(e.target.value)}>
      {Object.entries(options).map(([k,v])=><option value={k} key={k}>{v[0]}</option>)}
    </select></label>
    {options[state.mode][2]&&<button className="pt-button" onClick={()=>suggest()}>使用推荐区间 · 至质检</button>}
    {preset&&state.mode!=="one"&&<label>{state.mode==="wells"?"井名（逐井核验控制点）":"方案值（逗号分隔）"}
      <input aria-label="循环值" placeholder={state.mode==="wells"?"每项只填一口井":""} value={state.values} maxLength={1024} onChange={e=>patch({values:e.target.value})}/>
    </label>}
    {state.mode==="estimator"&&<small>idw 反距离平方 · well_mean 等井权 · shrink_50 两者各半</small>}
    <label>起始批次<select aria-label="试验来源" value={state.checkpoint} onChange={e=>patch({checkpoint:e.target.value})}>
      <option value="">请选择有效批次</option>
      {state.checkpoint&&!runs.some(r=>r.run_id===state.checkpoint)&&<option value={state.checkpoint}>{state.checkpoint}</option>}
      {runs.map(r=><option value={r.run_id} key={r.run_id}>{r.run_id} · {r.stage}</option>)}
    </select></label>
    <details><summary>输入其他批次号</summary>
      <input aria-label="试验批次号" maxLength={16} value={state.checkpoint} onChange={e=>patch({checkpoint:e.target.value.trim()})}/>
    </details>
    {preset?<><label>通过条件<select aria-label="通过条件" value={state.gate} onChange={e=>patch({gate:e.target.value})}>
      <option value="">使用引擎默认检查</option>{Object.entries(conditions).map(([k,v])=><option value={k} key={k}>{v}</option>)}
    </select></label>
    {firstGate&&<div className="ps-columns">
      <select aria-label="比较符" value={state.op} onChange={e=>patch({op:e.target.value})}>{[">=",">","<=","<","==","!="].map(k=><option value={k} key={k}>{k}</option>)}</select>
      <input type="number" step="any" aria-label="条件阈值" value={state.value} onChange={e=>patch({value:e.target.value})}/>
    </div>}</>:<>
      <label>参数、循环项和通过条件<textarea aria-label="试验定义" rows={12} maxLength={65536} value={state.json} onChange={e=>patch({json:e.target.value})}/></label>
      <details><summary>如何引用上游结果</summary>
       <p>用 {"{\"ref\":\"item.value\"}"} 表示每轮值。用 source.grid.params.nz 引用原批次层数，用 grid.active_cells 引用上游网格活动格数。</p>
       <p>每轮的 params 覆盖选区参数。conditions 按上游实测值判断，未通过只暂停该项。不可输入代码或工程指令。</p>
       <pre>{pretty({params:{properties:{neighbors:{ref:"item.value"}}},items:[{id:"A",value:6},{id:"B",value:8}],conditions:[{ref:"qc.active_cells",op:">=",value:{ref:"source.qc.active_cells"}}]})}</pre>
      </details>
    </>}
    <label>并行数<select aria-label="并行数" value={state.workers} onChange={e=>patch({workers:+e.target.value})}>
      <option value="1">1 · 顺序运行</option><option value="2">2 · 同时计算两项</option>
    </select></label>
    <div className="pt-row"><input aria-label="试验名称" maxLength={120} placeholder="试验名称" value={state.name} onChange={e=>patch({name:e.target.value})}/>
     <button className="pt-button" onClick={save} disabled={!!busy||!state.name.trim()}>保存试验</button></div>
    <div className="pt-row"><button className="pt-button" disabled={!!busy} onClick={()=>request("preview")}>核对方案</button>
      <button className="pt-primary" disabled={!!busy||!actual||halted||!actual.items.every(i=>i.status==="ready")} onClick={()=>request("run")}>{busy==="本机组合试验"?"计算中…":"执行全部方案"}</button></div>
    {err&&<div className="pt-red" role="alert">{err.message} {err.code} {err.target}
      {rows[err.index-1]&&<button onClick={()=>focus(err.index)}>定位第 {err.index} 步</button>}</div>}
    {actual&&<div className="ps-grid" aria-live="polite">
      <b>{actual.items.length} 个方案 · {actual.workers} 路计算</b>
      {actual.note&&<p className={actual.source_validation==="checkpoint"?"pt-tip":"pt-muted"}>{actual.note}</p>}
      {actual.items.map(item=><Result key={item.id} item={item} retry={id=>request("run",id)}
        canRun={!busy&&(item.status==="ready"||actual.mode==="run"&&!!item.error)}
        viewModel={viewModel} dataset={actual.dataset}/>)}
    </div>}
  </div>
}
