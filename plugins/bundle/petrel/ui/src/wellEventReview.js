// The log carries no reliable run fingerprint. A name and matching clocks
// exclude a number of mismatches, but the user still verifies the batch.
const quantities=["WSTAT","WBHP","WGIR","WGPR","WWIR","WOPR","WWPR","WOIR"];
const refusal=(code,reason)=>({ok:false,code,reason});
const dayMs=86400000;

export function pairClock(log,summary,stem) {
  if(!summary)return refusal("NO_SUMMARY",
    "请在「本机摘要」打开本次计算的完整摘要，再回到这里核对。");
  if(!stem||stem.toUpperCase()!==summary.name.toUpperCase())
    return refusal("DIFFERENT_CASE","算例名不同。请在「本机摘要」切换到这份日志对应的算例。");
  if(![100,300].includes(summary.simulator)||"E"+summary.simulator!==log.family)
    return refusal("DIFFERENT_SIMULATOR","模拟器类型不符或无法核实。请核对原文件。");
  if(!["terminated","review"].includes(log.status)||log.counts.errors!==0||log.counts.bugs!==0)
    return refusal("OPEN_OR_FAILED","日志不完整或记录了运行失败。请先复核原运行和本次输出。");
  const reports=log.reports;
  if(!reports.length||reports.length!==summary.loadedReports||
      summary.totalReports!==reports.length||
      (summary.firstReport!=null&&(summary.firstReport!==1||summary.lastReport!==reports.length)))
    return refusal("REPORT_RANGE","报告范围或数量不符。请使用本次完整输出，包含第 1 步到末步。");
  const ends=[],days=[];
  let prev=0;
  for(let i=0;i<summary.points;i++){
    const {day,group}=summary.eventFrame(i);
    if(!Number.isFinite(day)||day<0||day<days[i-1]||!Number.isInteger(group)||
        group<1||group<prev||group>prev+1||group>reports.length)
      return refusal("REPORT_SEQUENCE","摘要时间或报告组顺序异常。请逐份核实输出。");
    days.push(day);ends[group-1]=i;prev=group;
  }
  if(ends.length!==reports.length)
    return refusal("REPORT_RANGE","缺少完整的报告组。请核对摘要文件。");
  for(let j=0;j<reports.length;j++){
    const r=reports[j], p=summary.eventFrame(ends[j]);
    // Days are stored as float32 or float64. Allow printing precision only
    // when checking report endpoints, never to pick an event sample.
    const tolerance=Math.max(log.family==="E100"?0.00501:0.000051, Math.abs(p.day)*1.2e-7);
    if(r.number!==j+1||!Number.isFinite(r.day)||Math.abs(r.day-p.day)>tolerance||r.date!==p.date.slice(0,10))
      return refusal("REPORT_DATE","第 "+(j+1)+" 步的报告号、日期或模拟天数不一致。请检查是否选错计算批次。");
  }
  return {ok:true,days,ends};
}

export function wellWindow(clock,log,summary,event) {
  if(!clock.ok)return clock;
  if(event?.level!=="well"||!log.wellEvents.includes(event)||!event.well||
      !Number.isInteger(event.following)||clock.ends[event.following-1]==null)
    return refusal("NO_FOLLOWING","没有唯一的井控事件或后续报告，无法核对。");
  const day=event.day, ms=summary.startMs+day*dayMs;
  if(!Number.isFinite(day)||day<0||!Number.isFinite(ms)||Math.abs(ms)>8.64e15||
      new Date(Math.round(ms)).toISOString().slice(0,10)!==event.date)
    return refusal("EVENT_DATE","事件日期与摘要时间基准不一致。请复核起算日期和重启设置。");
  const {days,ends}=clock;
  const end=ends[event.following-1], previous=ends[event.following-2];
  if(day>days[end]||(previous!=null&&day<days[previous]))
    return refusal("EVENT_RANGE","事件时刻不在对应的报告区间。请复核打印精度和输出时刻。");
  const found=summary.rows.filter(r=>!r.disabled&&r.category===event.well&&quantities.includes(r.code));
  if(found.some(r=>r.column))return refusal("MULTIPLE_COLUMNS","同一井及指标有重复列。请在本机摘要按列号区分。");
  const cols=quantities.map(code=>found.find(r=>r.code===code)).filter(Boolean);
  if(!cols.length)return refusal("NO_WELL_COLUMNS","摘要没有该井可唯一核对的状态、压力或注采率。请核对井名与 SUMMARY 输出。");
  let firstAfter=0;
  while(firstAfter<days.length&&days[firstAfter]<=day)firstAfter++;
  const picks=new Map();
  function add(i,label) {
    if(i<0||i>=days.length)return;
    picks.set(i,picks.has(i)?picks.get(i)+" · "+label:label);
  }
  add(firstAfter-1,"前一或同刻采样");
  add(firstAfter,"其后首点");
  add(firstAfter+1,"其后第二点");
  add(end,"后续报告末点");
  const samples=[];
  for(const [index,position] of [...picks].sort(([i],[j])=>i-j)){
    if(days[index]===days[index-1]||days[index]===days[index+1])
      return refusal("DUPLICATE_TIME","核对位置有重复采样时刻。请在本机摘要查看原始记录。");
    const sample=summary.eventFrame(index,cols);
    samples.push({...sample,position});
  }
  return {ok:true,cols,samples,before:firstAfter>0,after:firstAfter<days.length};
}
