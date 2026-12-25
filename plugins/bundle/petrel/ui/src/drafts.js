import {direct} from "./native.jsx";

const object = value => !!value && typeof value==="object" && !Array.isArray(value);
const reference = value => object(value) && Object.keys(value).length===1 &&
  Number.isSafeInteger(value.$id) && value.$id>=0;
const scalar = v => v==null || typeof v==="string" || typeof v==="boolean" || Number.isFinite(v);

function fieldShape(key,value,type){
  // Drafts can contain missing inputs, unfinished JSON and an unbound $id:0
  // after removing a source. Required fields and ranges belong to /plan.
  if(value==null)return true;
  if(type==="dict"){
    if(typeof value==="string")return true;
    return object(value) && Object.values(value).every(v=>scalar(v)||reference(v)||
      object(v)&&Object.keys(v).length===1&&
        (typeof v.id==="string"||key==="bindings"&&typeof v.date==="string"));
  }
  if(key.endsWith("_id")&&reference(value))return true;
  if(type==="str")return typeof value==="string";
  if(type==="bool")return typeof value==="boolean";
  return Number.isFinite(value)||typeof value==="string";
}

// Never replace the editor (including its unsaved changes and debug session)
// until every row can be displayed, including rows outside the current view.
export function parseDraft(doc,schema){
  const src=Array.isArray(doc)?doc:doc?.steps;
  if(!Array.isArray(src)||!src.length||src.length>40)throw Error("请提供 1 至 40 个建模步骤。");
  if(doc.name!=null&&typeof doc.name!=="string")throw Error("流程名称须为文本。");
  const points=doc.breakpoints??[];
  if(!Array.isArray(points)||points.some(i=>!Number.isInteger(i)||i<1||i>src.length))
    throw Error("断点必须是流程内有效的步骤编号。");
  const labels=doc.workflowSteps??{};
  if(!object(labels)||Object.keys(labels).some(k=>!/^[1-9][0-9]?$/.test(k)||+k>src.length))
    throw Error("工作流标注须对应有效的步骤编号。");
  const list=src.map((s,i)=>{
    const op=s?.op, params=s?.params===undefined?{}:s.params;
    const spec=typeof op==="string"&&Object.hasOwn(schema.operations,op)&&schema.operations[op];
    const at="第 "+(i+1)+" 步";
    if(!spec||!object(params))throw Error(at+"的操作或参数格式不受支持。");
    for(const [key,value] of Object.entries(params)){
      if(key==="project"||!Object.hasOwn(spec.fields,key))
        throw Error(at+"含有不支持的参数 "+key+"。");
      if(!fieldShape(key,value,spec.fields[key].type))
        throw Error(at+"的 "+key+" 格式错误，请核对参数类型和对象引用。");
    }
    const nativeStep=labels[i+1];
    if(nativeStep!==undefined&&(op!=="workflows.run"||!schema.native_steps.includes(nativeStep)||direct(nativeStep)))
      throw Error(at+"的工作流节点与原生步骤不匹配。");
    return {op,params:JSON.parse(JSON.stringify(params)),...(nativeStep?{nativeStep}:{}),
      ...(points.includes(i+1)?{breakpoint:true}:{})};
  });
  return {list,points};
}

export function unfinished(doc){
  return doc.steps.some(s=>["bindings","parameters"].some(k=>typeof s.params?.[k]==="string"));
}

function records(raw){
  if(raw===null)return [];
  let value;
  try{value=JSON.parse(raw)}catch{/* Preserve the original storage value. */}
  if(!Array.isArray(value))throw Error("浏览器草稿列表格式异常。原数据已保留，请先下载当前流程备份并检查浏览器存储。");
  return value;
}

export function readDrafts(key,schema){
  const docs=records(localStorage.getItem(key)),valid=[],invalid=[];
  const names=new Set(),duplicates=new Set();
  for(const d of docs){
    if(names.has(d?.name))duplicates.add(d?.name);
    names.add(d?.name);
  }
  docs.forEach((doc,i)=>{
    try{
      if(typeof doc?.name!=="string"||!doc.name.trim())throw Error("缺少名称。");
      if(duplicates.has(doc.name))throw Error("名称重复，请另存。");
      parseDraft(doc,schema);
      valid.push(doc);
    }catch(e){
      invalid.push({doc,message:"第 "+(i+1)+" 份草稿 · "+e.message});
    }
  });
  return {valid,invalid};
}

export const sameDraft=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const conflict="草稿已被更改、改名或删除。未覆盖其他版本，请另存为副本，或从「我的草稿」重新打开后再编辑。";

// Keep the existing per-expert list format. Read the latest list inside
// the lock, verify the exact source the user saw and change that entry only.
export async function writeDraft(key,source,target,copy=false){
  let entered=false;
  function commit(){
    entered=true;
    const raw=localStorage.getItem(key);
    const all=records(raw);
    const matches=source&&all.filter(d=>d?.name===source.name);
    if(source&&(matches.length!==1||!sameDraft(matches[0],source)))throw Error(conflict);
    const next=source&&!copy?all.filter(d=>d!==matches[0]):all;
    if(target){
      if(next.some(d=>d?.name===target.name))throw Error("已存在同名草稿，请换一个名称。");
      next.unshift(target);
    }
    const text=JSON.stringify(next);
    // On older hosts without Web Locks use a synchronous read/merge/write
    // and detect observed races. Do not automatically replay a failed write.
    if(localStorage.getItem(key)!==raw)throw Error(conflict);
    localStorage.setItem(key,text);
    if(localStorage.getItem(key)!==text)throw Error(conflict);
  }
  try{
    if(navigator.locks?.request)return await navigator.locks.request(key,commit);
  }catch(e){
    if(entered||!["SecurityError","NotSupportedError"].includes(e.name))throw e;
  }
  commit();
}
