import {diagnosticLabel, fieldKeyword, oceanQuantity} from "./metricCatalog.js";

// Only the explicitly listed read operations are reachable from the result viewer.
const limit=200, directoryLimit=50, readOps=new Set(["cases.list","cases.status","cases.results","cases.series"]);
export function fault(code,message) {
  return Object.assign(new Error(message),{code});
}
const bad=(message,code="SERIES_INVALID")=>{throw fault(code,message)};
const nonempty=s=>typeof s==="string"&&s.trim().length>0;
const datePattern=/^(\d{4}-\d\d-\d\d)(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)?)?$/;
export function modelTime(value){
  const match=nonempty(value)&&datePattern.exec(value);
  const day=match&&Date.parse(match[1]);
  if (!match||!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==match[1])
    bad("结果日期无效，请检查日期字段。");
  // Ocean can return an unspecified DateTime. Keep model calendar dates independent of browser TZ.
  const t=Date.parse(value.length>10&&!/(Z|[+-]\d\d:\d\d)$/.test(value)?value+"Z":value);
  if (!Number.isFinite(t))bad("时刻无效，请重新读取。");
  return t;
}

// Keep a single read attached to the same project while paging. A successful
// read-only response does not prove that the host stayed clean. Never clear a
// host flag, save, undo or repeat a case operation here.
export async function inspectProject(api,agent,project,pid,signal){
  const reply=await api("connection",agent,undefined,signal);
  if(signal?.aborted)throw new DOMException("读取已停止","AbortError");
  if(!reply?.ok||!reply.result?.open||reply.project!==project||
    (pid!=null&&reply.bridge?.pid!==pid))
    bad("无法确认同一 Petrel 实例和工程，请重新检测连接。","PROJECT_MISMATCH");
  return typeof reply.result.dirty==="boolean"?reply.result.dirty:null;
}

export function checkedReader(api,agent,project,pid,dirty,signal,pause){
  let started=false;
  async function verify(){
    try{
      const state=await inspectProject(api,agent,project,pid,signal);
      if(state!==dirty){
        const label=value=>value===null?"未知":value?"有未保存状态":"无未保存状态";
        bad("Petrel 标记由“"+label(dirty)+"”变为“"+label(state)+"”。无法从标记推断原因。","PROJECT_STATE_CHANGED");
      }
    }catch(error){
      if(signal?.aborted)throw error;
      pause();
      throw fault("PROJECT_READ_PAUSED",error.message+" 已停止读取并清除当前方案的缓存。");
    }
  }
  const limited=async(...args)=>{
    if(!started){await verify();started=true}
    let reply;
    try{
      reply=await api(...args);
    }finally{
      if(!signal?.aborted)await verify();
    }
    return reply;
  };
  return oceanReader(limited,agent,project,signal);
}

export function oceanReader(api,agent,project,signal){
  const ids=new Set();
  const check=()=>{if(signal?.aborted)throw new DOMException("读取已停止","AbortError")};
  async function read(op,params){
    check();
    if(!project||!readOps.has(op)||!params.length||params.length>5)
      bad("请先选择已打开的工程。","PROJECT_REQUIRED");
    const steps=params.map(p=>({op,params:p}));
    const body=await api("execute",agent,{project,read_only:true,steps},signal);
    check();
    if(body?.ok!==true){
      const e=body?.error||{};
      throw fault(e.code||"RESULT_READ",e.message||"读取失败，请检查工程和结果。");
    }
    if(body.executed!==true||body.requires_confirmation!==false||!Array.isArray(body.steps)||body.steps.length!==steps.length)
      bad("未收到完整的只读回执。","INVALID_RECEIPT");
    return body.steps.map((s,i)=>{
      if(!s?.ok||s.op!==op||s.index!==i+1||!s.result||!nonempty(s.request_id)||ids.has(s.request_id))
        bad("操作、请求标识或序号不匹配，请重新读取。","INVALID_RECEIPT");
      ids.add(s.request_id);
      return s.result;
    });
  }
  async function directory(op,extra={},meta={}){
    const rows=[];
    for(let n=0;n<400;n++){
      const [r]=await read(op,[{...extra,offset:rows.length,limit:directoryLimit}]);
      if(!Array.isArray(r.items)||r.offset!==rows.length||r.items.length>directoryLimit
         ||typeof r.has_more!=="boolean"||r.has_more&&r.items.length!==directoryLimit)
        bad("目录分页不连续，请刷新当前列表。","DIRECTORY_CHANGED");
      const modern=r.provider==="project_results";
      if(r.provider!==undefined&&!modern||
         modern&&(r.scope!==(extra.category?"WELL":"FIELD")||r.items.some(row=>row?.categories?.length!==1||row.categories[0]!== (extra.category||"FIELD")))||
         n>0&&meta.modern!==modern)bad("汇总来源或分类已改变。","DIRECTORY_CHANGED");
      if(!n){
        meta.modern=modern;
        meta.wells=Array.isArray(r.well_names)?r.well_names.filter(nonempty).slice(0,64):[];
        meta.more=!!r.has_more_wells;
      }
      rows.push(...r.items);
      if(!r.has_more)return rows;
    }
    bad("目录超过 20,000 项，请用工作台的目录节点分段读取。","DIRECTORY_LIMIT");
  }
  async function cases(){
    const list=await directory("cases.list");
    if(list.some(c=>!nonempty(c?.id)||!nonempty(c.name))||new Set(list.map(c=>c.id)).size!==list.length)
      bad("方案标识缺失或重复，请刷新列表。","DIRECTORY_CHANGED");
    return list;
  }
  async function status(c){
    const [r]=await read("cases.status",[{case_id:c.id}]);
    if(r.id!==c.id||r.name!==c.name||r.status!=="inspected"||
      ["results_loaded","can_run","can_export","running","simulator_available"].some(k=>typeof r[k]!=="boolean"))
      bad("方案状态与目录不符，请刷新方案。","DIRECTORY_CHANGED");
    return r;
  }
  async function directoryFor(c,well=""){
    const meta={};
    const rows=await directory("cases.results",{case_id:c.id,...(well?{category:"WELL:"+well}:{})},meta);
    if(well&&!meta.modern)bad("当前桥接没有返回对应单井目录。","DIRECTORY_CHANGED");
    return {...oceanDirectory(rows,meta.modern),...meta,well};
  }
  async function series(c,row,progress=()=>{}){
    const samples=[];
    let total=row.count;
    if(row.disabled||(total!==null||!row.modern)&&(!Number.isInteger(total)||total<1||total>60000))
      bad(row.disabled||"请选择 1 至 60,000 点的曲线。","SERIES_LIMIT");
    const p={case_id:c.id,metric:row.metric,category:row.category};
    let template,previous;
    while(total===null||samples.length<total){
      const from=samples.length,pages=[];
      for(let i=from;i<(total===null?1:Math.min(from+limit*5,total));i+=limit)pages.push({...p,offset:i,limit});
      const parts=await read("cases.series",pages);
      for(const r of parts){
        if(total===null){
          if(!Number.isInteger(r.total)||r.total<1)bad("该向量没有有效时点。","SERIES_INVALID");
          if(r.total>60000)bad("曲线超过 60,000 点，请在工作台用分页节点读取。","SERIES_LIMIT");
          total=r.total;
        }
        if(Object.keys(p).some(k=>r[k]!==p[k])||r.total!==total||r.offset!==samples.length||
          (row.modern?r.provider!=="project_results"||r.scope!==(p.category==="FIELD"?"FIELD":"WELL")||r.template!==null:
            r.provider!==undefined||!nonempty(r.template))||r.unit_verified!==false||
          r.name!==row.name||template!==undefined&&r.template!==template||
          !Array.isArray(r.items)||r.items.length!==Math.min(total-samples.length,limit)||
          r.has_more!==(samples.length+r.items.length<total))
          bad("方案、分类、模板或点数在分页时发生变化，请重新读取该曲线。","SERIES_CHANGED");
        template=r.template;
        for(const item of r.items){
          const t=modelTime(item?.date);
          const sub=Number((item.date.match(/\.(\d+)/)?.[1]||"").padEnd(9,"0").slice(3));
          const sample={t,sub,date:item.date,raw:item.raw};
          if((previous&&nextTime(sample,previous)<0)||item.raw!==null&&!Number.isFinite(item.raw))
            bad("日期逆序或读到无效数值，已停止合并分页。");
          samples.push(sample);
          previous=sample;
        }
      }
      progress(samples.length,total);
    }
    return {...row,count:total,template,samples,unit:"",origin:"ocean",caseId:c.id,caseName:c.name};
  }
  return {cases,status,directoryFor,series};
}

// Only exact matches get mnemonic aliases. Native labels and well names stay intact.
const descriptions={
  PR:["Pressure","平均压力"], BP:["Well block pressure","井区压力"], BHP:["Bottom hole pressure","井底压力"],
  THP:["Tubing head pressure","井口压力"], GIP:["Gas in place","地层含气量"],
  OIP:["Oil in place","地层含油量"], WIP:["Water in place","地层含水量"],
  GPR:["Gas production rate","产气速率"], GIR:["Gas injection rate","注气速率"],
  WGPR:["Wet gas production rate","湿气产率"], WGIR:["Wet gas injection rate","湿气注入速率"],
  WGPT:["Wet gas production cumulative","累计产湿气量"], WGIT:["Wet gas injection cumulative","累计注湿气量"],
  GPT:["Gas production cumulative","累计产气量"], GIT:["Gas injection cumulative","累计注气量"],
  WPR:["Water production rate","产水速率"], WIR:["Water injection rate","注水速率"],
  WPT:["Water production cumulative","累计产水量"], WIT:["Water injection cumulative","累计注水量"],
  OPR:["Oil production rate","产油速率"], OPT:["Oil production cumulative","累计产油量"],
  GOR:["Gas oil ratio","气油比"], WCT:["Water cut","含水率"],
  OIR:["Oil injection rate","注油速率"], OIT:["Oil injection cumulative","累计注油量"],
  WGR:["Water gas ratio","水气比"], OGR:["Oil gas ratio","油气比"],
  PI:["Productivity index","采液指数"], BHPT:["Bottom hole pressure target or limit","井底压力目标或限值"],
  BP4:["Four point well block pressure","周井四点压力"], BP5:["Five point well block pressure","周井五点压力"],
  BP9:["Nine point well block pressure","周井九点压力"],
  PPG:["Gas datum pressure","基准面气相压力"], PPO:["Oil datum pressure","基准面油相压力"],
  PPW:["Water datum pressure","基准面水相压力"],
  GIPG:["Free gas in place","地层游离气量"], GIPL:["Solution gas in place","地层溶解气量"],
  OIPL:["Liquid oil in place","地层液相油量"], OIPG:["Vapour oil in place","地层气相含油量"],
  RS:["Solution gas oil ratio","溶解气油比"], RV:["Vapour oil gas ratio","汽化油气比"],
  VIT:["Cumulative injected reservoir volume","累计注入地下体积"],
  VIR:["Injected reservoir volume rate","地下注入体积速率"],
  VPT:["Cumulative produced reservoir volume","累计采出地下体积"],
  VPR:["Produced reservoir volume rate","地下采出体积速率"],
  EPR:["Energy production rate","产出能量速率"],
  STAT:["Well status","井状态"], EFF:["Well efficiency","井效率系数"],
};
export function language(key){
  if(diagnosticLabel(key))return {metric:key,label:diagnosticLabel(key)};
  const k=/^[WFG]/.test(key)?key.slice(1):"";
  const historic=k.endsWith("H")&&descriptions[k.slice(0,-1)];
  const pair=historic||descriptions[k];
  if (!pair)return {metric:key,label:key};
  return {metric:historic?"Historic "+pair[0].toLowerCase():pair[0],label:(historic?"历史":"")+pair[1]};
}
const ids={
  PRESSURE:"PR",BOTTOM_HOLE_PRESSURE:"BHP",TUBING_HEAD_PRESSURE:"THP",
  IN_PLACE_GAS:"GIP",IN_PLACE_WATER:"WIP",IN_PLACE_OIL:"OIP",
  PRODUCTION_CUML_OIL:"OPT",PRODUCTION_CUML_WATER:"WPT",PRODUCTION_CUML_GAS:"GPT",
  INJECTION_CUML_GAS:"GIT",INJECTION_CUML_WATER:"WIT",
  PRODUCTION_RATE_OIL:"OPR",PRODUCTION_RATE_GAS:"GPR",PRODUCTION_RATE_WATER:"WPR",
  INJECTION_RATE_WATER:"WIR",INJECTION_RATE_GAS:"GIR",WELL_STATE:"STAT",UPTIME_FRACTION:"EFF",
  INJECTION_RATE_OIL:"OIR",INJECTION_CUML_OIL:"OIT",WATER_GAS_RATIO:"WGR",OIL_GAS_RATIO:"OGR",
  PRODUCTION_RATE_WET_GAS:"WGPR",INJECTION_RATE_WET_GAS:"WGIR",PRODUCTION_RATE_ENERGY:"EPR",
  PRODUCTIVITY_INDEX:"PI",BOTTOM_HOLE_PRESSURE_TARGET_LIMIT:"BHPT",
  PRESSURE_4_POINT:"BP4",PRESSURE_5_POINT:"BP5",PRESSURE_9_POINT:"BP9",
  PRESSURE_GAS_DATUM:"PPG",PRESSURE_OIL_DATUM:"PPO",PRESSURE_WATER_DATUM:"PPW",
  IN_PLACE_FREE_GAS:"GIPG",IN_PLACE_SOLUTION_GAS:"GIPL",IN_PLACE_LIQUID_OIL:"OIPL",IN_PLACE_VAPOUR_OIL:"OIPG",
  SOLUTION_GAS_OIL_RATIO:"RS",VAPOR_OIL_GAS_RATIO:"RV",
  RES_VOLUME_INJECTION_CUML:"VIT",RES_VOLUME_INJECTION_RATE:"VIR",
  RES_VOLUME_PRODUCTION_CUML:"VPT",RES_VOLUME_PRODUCTION_RATE:"VPR",
  GAS_OIL_RATIO:"GOR",WATER_CUT:"WCT"
};
export function oceanDirectory(rows,modern=false){
  const entries=[],seen=new Map();
  for(const [n,r] of rows.entries()){
    if(!nonempty(r?.metric)||!nonempty(r.name)||!Array.isArray(r.categories)||
      !(modern&&r.sample_count===null)&&(!Number.isInteger(r.sample_count)||r.sample_count<0)||r.categories.some(c=>!nonempty(c)))
      bad("目录缺少指标、分类或样本数。","DIRECTORY_CHANGED");
    for(const [i,cat] of (r.categories.length?r.categories:[""]).entries()){
      const k=JSON.stringify([r.metric,cat]);
      const base=modern&&r.metric.startsWith("HISTORIC_")?r.metric.slice(9):r.metric;
      const key=modern?(Object.hasOwn(ids,base)?ids[base]:""):Object.keys(descriptions).find(b=>descriptions[b][0]===r.metric);
      const field=cat==="Field"||cat==="FIELD";
      const special=modern&&field&&fieldKeyword(r.metric);
      const code=special||(key==="PR"&&!field&&modern?"WBP":key?(field?"F":modern?"W":"")+key+(base===r.metric?"":"H"):"");
      const label=diagnosticLabel(code)||(base===r.metric?"":"历史")+(code==="WBP"?"井区压力":descriptions[key]?.[1]||r.name);
      const entry={id:n+"-"+i,metric:r.metric,name:r.name,category:cat,label,modern,
        code:modern||field?code:"",count:r.sample_count,
        search:!modern&&key&&!field?"W"+key+" G"+key:"",
        disabled:!cat?"没有可查询分类":r.sample_count===0?"没有时点":r.sample_count>60000?"超过 60,000 点，请在工作台分页读取":""};
      if(seen.has(k))entry.disabled=seen.get(k).disabled="同名指标与分类不唯一，请在 Petrel 区分来源";
      seen.set(k,entry);entries.push(entry);
    }
  }
  return {rows:entries,vectors:rows.length};
}

export function gasBasisHint(curve){
  if(curve?.origin!=="eclipse"||curve.simulator!==300)return "";
  const key=curve.code;
  if(!/^[FWG]W?GPR$/.test(key))return "";
  const wet=key[0]+"WGPR",ordinary=key[0]+"GPR";
  return (wet===key?wet+" 表示湿气产率。":ordinary+" 表示产气速率。")+
    "E300 的 WCONPROD 中，GRAT 用第 6 项气量，按井核对 WGPR。WGRA 用第 13 项湿气量，按井核对 WWGPR。"+
    (key[0]==="W"?"请同时复核压力限制和实际井控。":
      (key[0]==="F"?"全场":"井组")+"气量看 "+ordinary+"，湿气量看 "+wet+"。汇总时须核对范围和控制方式。");
}

// State numbers identify categories. Only decode the six documented
// ECLIPSE states on local 100/300 summaries with the exact WSTAT key.
export function isWellState(c){
  return c?.code==="WSTAT"||c?.origin==="ocean"&&["WELL_STATE","Well status","WSTAT"].includes(c.metric);
}
const wellLabels=["生产","注入","关井","停井","优先级关井","优先级停井"];
const knownState=v=>Number.isInteger(v)&&v>=1&&v<=wellLabels.length;
export function stateText(c,v){
  if(v==null)return "缺测";
  if(c.origin==="eclipse"&&[100,300].includes(c.simulator))
    return String(v)+" · "+(knownState(v)?wellLabels[v-1]:"未识别");
  return "状态码 "+String(v);
}

export function stateStats(points){
  const states=[0,0,0,0,0,0],result={n:0,zeros:0,duplicates:0,missing:0,other:0,states};
  let prev;
  for(const p of points){
    if(prev&&nextTime(prev,p)===0)result.duplicates++;
    prev=p;
    const v=p.raw;
    if(v==null){result.missing++;continue}
    result.n++;
    if(v===0)result.zeros++;
    if(knownState(v))states[v-1]++;else result.other++;
  }
  return result;
}

export function compatible(a,b){
  return a.origin===b.origin&&a.metric===b.metric&&a.template===b.template&&a.unit===b.unit;
}
export const curveKey=c=>JSON.stringify([c.origin,c.caseId,c.id,c.metric,c.category]);
export function selectCurve(existing,curve,compare){
  if(!compare)return [curve];
  if(existing.length&&!compatible(existing[0],curve))
    bad("对比需要相同来源类型、指标、模板和原单位，请先单独查看。","SERIES_INCOMPATIBLE");
  const idx=existing.findIndex(c=>curveKey(c)===curveKey(curve));
  if(idx>=0)return existing.map((c,i)=>i===idx?curve:c);
  if(existing.length>=3)bad("最多同时看 3 条曲线，请先移除一条。","SERIES_LIMIT");
  return [...existing,curve];
}

// Chart coordinates are in milliseconds. For Ocean keep the sub-ms digits too,
// so distinct instants never match just because Date.parse rounded them down.
function nextTime(a,b){
  return a.t-b.t||(a.sub||0)-(b.sub||0);
}

export function pairedDeltas(base,other){
  if(!compatible(base,other))bad("指标、模板、来源类型或单位不一致。","SERIES_INCOMPATIBLE");
  if(base.category!==other.category||base.column||other.column)
    return {reason:"分类不同或同名列重复，仅叠图。请选择相同井名或相同分区的唯一指标。"};
  const a=base.samples,b=other.samples,points=[];
  const state=isWellState(base)&&isWellState(other);
  let i=0,j=0,duplicates=0,missing=0,common=0,maxAbs=0,norm=0,mean=0,peak=null;
  while(i<a.length&&j<b.length){
    const p=a[i],q=b[j],order=nextTime(p,q);
    if(order<0){i++;continue}
    if(order>0){j++;continue}
    const from=i++,to=j++;
    while(i<a.length&&!nextTime(p,a[i]))i++;
    while(j<b.length&&!nextTime(q,b[j]))j++;
    common++;
    if(i-from!==1||j-to!==1){duplicates++;continue}
    if(p.raw===null||q.raw===null){missing++;continue}
    if(state){points.push({p,q,match:p.raw===q.raw});continue}
    const delta=q.raw-p.raw;
    if(!Number.isFinite(delta))return {reason:"差值超出可显示范围，请核实原值。"};
    points.push({p,q,delta});
    if(!peak||Math.abs(delta)>maxAbs){maxAbs=Math.abs(delta);peak=p.date}
    norm=Math.hypot(norm,delta);
    mean+=(delta-mean)/points.length;
  }
  const count=points.length;
  if(state)return {points,count,common,missing,duplicates,state:true,different:points.filter(x=>!x.match).length};
  return {points,count,common,missing,duplicates,mean:count?mean:null,maxAbs:count?maxAbs:null,peak,
    rms:count?norm/Math.sqrt(count):null,last:count?points[count-1].delta:null};
}

export function deltaCsv(base,other,points,display){
  if(isWellState(base)&&isWellState(other)){
    const lines=["source,base,comparison,keyword,category,base_report,comparison_report,base_date,comparison_date,base_state,comparison_state,match"];
    for(const {p,q,match} of points)lines.push([base.origin,base.caseName,other.caseName,base.code,base.category,p.report,q.report,
      p.date,q.date,p.raw,q.raw,match?1:0].map(csvCell).join(","));
    return "\uFEFF"+lines.join("\r\n")+"\r\n";
  }
  const lines=["source,base,comparison,keyword,metric,category,base_report,comparison_report,base_date,comparison_date,base_raw,comparison_raw,delta_raw,original_unit,delta_display,display_unit"];
  for(const {p,q,delta} of points)
    lines.push([base.origin,base.caseName,other.caseName,base.code,base.metric,base.category,p.report,q.report,
      p.date,q.date,p.raw,q.raw,delta,base.unit||(base.origin==="ocean"?"unverified":""),delta*display.factor,display.label].map(csvCell).join(","));
  return "\uFEFF"+lines.join("\r\n")+"\r\n";
}

export function stats(points){
  let n=0,zeros=0,min=Infinity,max=-Infinity,mean=0,duplicates=0;
  let lastStamp;
  for(const p of points){
    if(lastStamp&&nextTime(p,lastStamp)===0)duplicates++;
    lastStamp=p;
    if(p.raw===null)continue;
    if(p.raw===0)zeros++;
    min=Math.min(min,p.raw);max=Math.max(max,p.raw);
    n++;mean+=(p.raw-mean)/n;
  }
  const first=points[0]?.raw??null,last=points[points.length-1]?.raw??null;
  return {n,zeros,duplicates,missing:points.length-n,min:n?min:null,max:n?max:null,mean:n?mean:null,
    first,last,delta:first!==null&&last!==null?last-first:null};
}
export function displayOptions(curve){
  const declared=curve.origin==="ocean";
  if(isWellState(curve))return [{label:"井状态码（原值）",factor:1}];
  const raw={label:curve.unit||(declared?"Ocean 原值 · 单位未核实":"摘要原值 · 未注明单位"),factor:1};
  const quantity=declared&&oceanQuantity(curve.metric);
  if (quantity==="pressure")
    return [raw,{label:"假定原值为 Pa → bar",factor:1e-5},{label:"假定原值为 Pa → MPa",factor:1e-6}];
  if(quantity==="surfaceRate")
    return [raw,{label:"假定原值为 Sm³/s → Sm³/d",factor:86400}];
  if(!declared&&["BARSA","BARS","BAR"].includes(curve.unit))
    return [raw,{label:curve.unit==="BARSA"?"MPa (abs)":"MPa",factor:0.1}];
  return [raw];
}
function csvCell(value){
  if(value===null||value===undefined)return "";
  if(typeof value==="number")return String(value);
  let text=String(value);
  if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(text))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
export function csvLines(curves,display){
  const lines=[["source","case","keyword","metric","category","template","report","date","raw","unit","display","display_unit"].join(",")];
  for(const c of curves)for(const s of c.samples){
    lines.push([c.origin,c.caseName,c.code,c.metric,c.category,c.template,s.report,s.date,s.raw,c.unit||(c.origin==="ocean"?"unverified":""),
      s.raw===null?null:s.raw*display.factor,display.label].map(csvCell).join(","));
  }
  return "\uFEFF"+lines.join("\r\n")+"\r\n";
}
