// Rebase only the declared object links. Unparsed JSON with an object link is
// blocked by the caller, just like a normal move in the workbench.
function rewrite(value, translate){
  if(!value || typeof value!=="object")return value;
  if(Array.isArray(value))return value.map(v=>rewrite(v,translate));
  if(Object.keys(value).length===1&&Number.isInteger(value.$id)){
    if(value.$id<1)throw Error("有未绑定的对象，请先修复上游引用。");
    return {$id:translate(value.$id)};
  }
  return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,rewrite(v,translate)]));
}
export function section(rows,start,end){
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end<start||end>rows.length)
    throw Error("请重新选择子流程起止节点。");
  return rows.slice(start-1,end).map((row,j)=>({...row,params:rewrite(row.params,n=>{
    if(n<start||n>end)throw Object.assign(Error("第 "+(start+j)+" 步依赖外部第 "+n+" 步，请将来源加入选区或先重新绑定。"),{index:start+j});
    return n-start+1;
  })}));
}

export function insertSection(rows,part,at){
  if(!Number.isInteger(at)||at<0||at>rows.length||!part.length||rows.length+part.length>40)
    throw Error("组合后超出 40 步，请缩短选区或单独打开子流程。");
  const main=rows.map(row=>({...row,params:rewrite(row.params,n=>n>at?n+part.length:n)}));
  const copy=part.map(row=>({...row,params:rewrite(row.params,n=>n+at)}));
  main.splice(at,0,...copy);
  return main;
}

// Visual grouping must never change the execution order, breakpoints or
// checked identity of a handoff. No grouping for a partial/mismatched triple.
export function handoffs(rows){
  const found=[];
  for(let i=0;i+2<rows.length;i++){
    const slice=rows.slice(i,i+3);
    const [pre,write,post]=slice;
    if(pre.op!=="geology.check"||pre.params.expect!=="ready"||
       write.op!=="geology.import"||post.op!=="geology.check"||post.params.expect!=="verified")continue;
    const {kind,dataset,checkpoint=""}=pre.params;
    if(!kind||!dataset||!slice.every(s=>s.params.kind===kind&&s.params.dataset===dataset&&
      (s.params.checkpoint??"")===checkpoint))continue;
    found.push({index:i,kind,points:slice.filter(s=>s.breakpoint).length});
    i+=2;
  }
  return found;
}

export function changedParams(rows,before,after){
  const steps=after?.steps;
  if(!Array.isArray(steps)||!steps.length||steps.length>rows.length||before.steps.length!==steps.length)
    throw Error("草稿长度已变化。请重新预览本次修改。");
  const next=rows.slice();
  let first=null;
  steps.forEach(({op,params},i)=>{
    const current=rows[i],old=before.steps[i];
    if(op!==old.op||op!==current.op||!params||typeof params!=="object"||
       ["dataset","checkpoint","project"].some(k=>(old.params[k]??"")!==(params[k]??"")))
      throw Error("第 "+(i+1)+" 步的对象或批次已改变。请重新选择当前流程。");
    // Preserve raw input text (including JSON spacing) for untouched fields.
    const keys=new Set([...Object.keys(old.params),...Object.keys(params)]);
    const patch=[...keys].filter(k=>JSON.stringify(old.params[k])!==JSON.stringify(params[k]));
    if(!patch.length)return;
    if(op==="geology.import"||op==="geology.check")throw Error("交接配置仅允许在本机手工调整。");
    const merged={...current.params};
    for(const key of patch){
      if(!Object.hasOwn(params,key))delete merged[key];
      else Object.defineProperty(merged,key,{value:params[key],enumerable:true,writable:true,configurable:true});
    }
    next[i]={...current,params:merged};
    first??=i+1;
  });
  if(!first)throw Error("参数没有变化。已保留原流程和调试记录。");
  return {next,first};
}
