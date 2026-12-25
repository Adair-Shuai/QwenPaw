import {readEclRecords} from "./eclRecords.js";
import {fault,language} from "./caseData.js";

const maxBytes=256*1024*1024, maxColumns=25000, maxRows=60000;
let sessionId=0;
const fieldKeys=["DIMENS","STARTDAT","KEYWORDS","WGNAMES","NAMES","NUMS","UNITS","RESTART","RUNTIMEI","INTEHEAD"];
const invalid=(s,code="ECL_SUMMARY")=>{throw fault(code,s)};
const unitMs=new Map([["DAYS",86400000],["DAY",86400000],["HOURS",3600000],["HOUR",3600000],["SECONDS",1000]]);
const plain=s=>String(s).replace(/\0+$/g,"").trim();
const noFolders=f=>!f.webkitRelativePath||f.webkitRelativePath.split("/").length===2;
const stop=signal=>{if(signal?.aborted)throw new DOMException("读取已停止","AbortError")};

export function summaryFiles(input){
  // The browser only grants the files selected for this reading. Ignore all subdirectories and logs.
  const files=Array.from(input).filter(noFolders);
  const specs=files.filter(f=>/^.+\.SMSPEC$/i.test(f.name));
  if(specs.length!==1)invalid("请选择单个算例的文件夹，或仅选择一份 .SMSPEC 和同名 .S编号 或 .UNSMRY。","ECL_SOURCE");
  const spec=specs[0], name=spec.name.slice(0,-7);
  const un=[],fragments=[],rests=[];
  let bytes=spec.size;
  for(const file of files){
    const match=/^(.+)\.(UNSMRY|S(\d{4,}))$/i.exec(file.name);
    if(!match)continue;
    if(match[1].toUpperCase()!==name.toUpperCase()){
      rests.push(file.name);continue;
    }
    bytes+=file.size;
    if(!file.size)invalid(file.name+" 为空，可能仍在计算，请等待输出结束。");
    if(!match[3])un.push({file});
    else fragments.push({file,report:Number(match[3])});
  }
  if(un.length>1||un.length&&fragments.length)invalid("合并与分片摘要并存，请指定其中一组，避免重复计数。","ECL_AMBIGUOUS");
  if(!un.length&&!fragments.length)invalid("缺少与 "+name+" 同名的 .S编号 或 .UNSMRY 文件。","ECL_SOURCE");
  if(bytes>maxBytes||fragments.length>20000)invalid("单次读取上限为 256 MiB 和 20,000 个摘要分片，请缩小时间范围。","ECL_LIMIT");
  fragments.sort((a,b)=>a.report-b.report);
  for(let i=0;i<fragments.length;i++){
    if(!Number.isSafeInteger(fragments[i].report)||i&&fragments[i].report!==fragments[i-1].report+1)
      invalid("报告号重复或不连续，请核对 "+fragments[i].file.name+" 前后的文件。","ECL_GAP");
  }
  return {spec,name,bytes,parts:un.length?un:fragments,ignored:rests.length};
}

function referenceDate(start){
  if(!start||start.length!==3&&start.length!==6)
    invalid("STARTDAT 缺失或格式不支持。");
  const [day,month,year,hour=0,minute=0,microseconds=0]=start;
  if(year<100||year>9999||hour<0||hour>23||minute<0||minute>59||microseconds<0||microseconds>=60000000)
    invalid("STARTDAT 起始日期或时刻超出范围。");
  const dt=new Date(Date.UTC(year,month-1,day,hour,minute,0,Math.trunc(microseconds/1000)));
  if(dt.getUTCDate()!==day||dt.getUTCMonth()!==month-1||dt.getUTCFullYear()!==year)
    invalid("STARTDAT 的日、月或年无效。");
  return dt.getTime()+(microseconds%1000)/1000;
}

function header(records){
  const get=(key,required=false)=>{
    const matches=records.filter(r=>r.keyword===key);
    if(matches.length>1||required&&!matches.length)invalid("摘要关键字 "+key+" 缺失或重复。");
    if(matches.length){
      const numeric=["DIMENS","STARTDAT","INTEHEAD","RUNTIMEI","NUMS"].includes(key);
      if(numeric?matches[0].type!=="INTE":!/^CHAR$|^C\d{3}$/.test(matches[0].type))
        invalid(key+" 编码类型与摘要格式不符。");
    }
    return matches[0]?.values;
  };
  const dims=get("DIMENS",true), count=dims[0];
  const keywords=get("KEYWORDS",true).map(plain),units=get("UNITS",true).map(plain);
  const groups=(get("WGNAMES")||get("NAMES"))?.map(plain),nums=get("NUMS");
  if(!count||count<1||count>maxColumns||[keywords,units,groups,nums].some(x=>x&&x.length!==count))
    invalid("DIMENS 与列名、单位、分类或索引数量不一致，或超过 25,000 列。");
  const start=referenceDate(get("STARTDAT",true));
  const time=keywords.indexOf("TIME"), step=unitMs.get(units[time]);
  if(time===-1||time!==keywords.lastIndexOf("TIME")||!step)invalid("需要唯一的 TIME 列，其单位应为天、小时或秒。");
  const parent=get("RESTART")?.join("").replace(/\0/g,"").trim().split(/[\\/]/).pop()||"";
  const byId=new Map();
  const rows=keywords.map((key,i)=>{
    const well=groups?.[i];
    const placeholder=/^[WG]/.test(key)&&well&&/^[+:]+$/.test(well);
    const name=well&&!/^[+:]+$/.test(well)?well:"";
    const category=key.startsWith("F")?"Field":name||(nums?.[i]?"#"+nums[i]:"全局");
    const semantic=language(key), template=key;
    const row={id:String(i),index:i,metric:semantic.metric,label:semantic.label,
      code:key||"列 "+(i+1),template,category,name:key,unit:units[i],count:0,search:String(i+1)};
    if(placeholder)row.disabled="未命名的预留列，不作为有效井或井组";
    const k=JSON.stringify([key,category]);
    const other=byId.get(k);
    if(other){
      other.column=other.index+1;
      row.column=i+1;
    }else byId.set(k,row);
    return row;
  });
  const runtime=get("RUNTIMEI");
  const totalReports=runtime&&runtime[2]>0?runtime[2]:null;
  return {rows,count,start,step,time,parent,totalReports,simulator:get("INTEHEAD")?.[1]};
}

export async function readSummary(input,{signal,progress}={}){
  const {spec,name,parts,ignored}=summaryFiles(input);
  const meta=header(await readEclRecords(spec,fieldKeys,{signal}));
  const {rows,count,start,step,time,parent,totalReports,simulator}=meta;
  const times=[],values=[],reports=[],groups=[],warnings=[];
  let last=-Infinity, n=0;
  const split=parts[0].report!==undefined;
  const sequenceId=split?parts[0].report:null;
  const unused=rows.filter(r=>r.disabled).length;
  if(unused)warnings.push("已禁用 "+unused+" 个未命名的井或井组预留列。请按已启用的名称查看曲线。");
  if(ignored)warnings.push("已排除 "+ignored+" 个其他算例的摘要文件。");
  if(parent)warnings.push("由 "+parent+" 重启。仅显示本次输出，请单独核对起点和累计量。");
  if(parts.some(p=>p.file.size>128*1024*1024))invalid("单个摘要数据文件超出 128 MiB，请使用分片摘要。","ECL_LIMIT");
  for(let i=0;i<parts.length;i+=12){
    stop(signal);
    const batch=await Promise.all(parts.slice(i,i+12).map(async part=>({
      ...part,records:await readEclRecords(part.file,["SEQHDR","PARAMS","MINISTEP"],{signal}),
    })));
    stop(signal);
    for(const part of batch){
      const before=values.length;
      let expects=false,emptyGroup=false;
      for(const r of part.records){
        if(r.keyword==="SEQHDR"){
          if(expects||emptyGroup||r.type!=="INTE"||r.count!==1)invalid("摘要中间缺少 PARAMS 或 SEQHDR 格式异常。");
          n++;emptyGroup=true;
          continue;
        }
        if(r.keyword==="MINISTEP"){
          if(expects||r.count!==1||r.type!=="INTE")invalid("MINISTEP 格式异常或对应的 PARAMS 缺失。");
          expects=true;continue;
        }
        if(!expects||r.count!==count||!["REAL","DOUB"].includes(r.type))
          invalid(part.file.name+" 的 PARAMS 格式或列数与 SMSPEC 不符。");
        expects=false;emptyGroup=false;
        const t=start+r.values[time]*step;
        if(!Number.isFinite(t)||t<last||t>253402300799999||t< -59011459200000)
          invalid(part.file.name+" 中的时间无效或逆序。");
        if(values.length>=maxRows||count*(values.length+1)>24000000)
          invalid("超过 60,000 个时点或 2,400 万个数值，请选择连续的较短时段。","ECL_LIMIT");
        values.push(r.values);times.push(t);reports.push(part.report??null);groups.push(part.report??n);last=t;
      }
      if(expects||emptyGroup||before===values.length)invalid(part.file.name+" 的时序数据缺失或尚未写完。");
    }
    progress?.(Math.min(i+12,parts.length),parts.length);
    if(i%120===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
  const loadedReports=split?parts.length:n;
  if(!totalReports||loadedReports!==totalReports||split&&sequenceId!==1)
    warnings.push("仅汇总所选文件的时点。"+(totalReports?"文件头的报告数为 "+totalReports+"，当前读取 "+loadedReports+" 组。":"请按原始报告核实覆盖范围。"));
  rows.forEach(r=>{r.count=values.length});
  const dates=times.map(t=>new Date(Math.round(t)).toISOString().slice(0,-1));
  const id=globalThis.crypto?.randomUUID?.()||"local-"+(++sessionId);
  const info={id,name,rows,vectors:count,start:new Date(start).toISOString().slice(0,10),
    points:values.length,first:dates[0],end:dates[dates.length-1],parent,simulator,warnings,loadedReports,
    firstReport:sequenceId,lastReport:parts[parts.length-1].report??null,totalReports};
  const curve=row=>{
    if(rows[row.index]!==row)invalid("算例已切换，请重新选择指标。");
    if(row.disabled)invalid(row.disabled);
    const samples=values.map((v,i)=>({
      t:times[i],date:dates[i],report:reports[i],raw:Number.isFinite(v[row.index])?v[row.index]:null
    }));
    return {...row,samples,simulator,origin:"eclipse",caseId:id,caseName:name};
  };
  // The report order in a unified summary is only a candidate. The PRT
  // cross-check must verify the full report calendar before using it.
  const eventFrame=(index,selected=[])=>{
    if(!Number.isInteger(index)||index<0||index>=values.length)
      invalid("采样序号已失效，请重新选择算例。");
    const raw=values[index];
    return {
      day:raw[time]*step/86400000, date:dates[index], group:groups[index],
      values:selected.map(row=>{
        if(rows[row.index]!==row||row.disabled||row.column)
          invalid("核对所选井的原始指标与唯一列。");
        return Number.isFinite(raw[row.index])?raw[row.index]:null;
      })
    };
  };
  return {...info,curve,eventFrame,startMs:start};
}
