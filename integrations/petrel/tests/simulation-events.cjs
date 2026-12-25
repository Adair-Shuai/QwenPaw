// Pure UI checks. Optional arguments point only to closed, isolated result copies.
const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const project=path.resolve(__dirname,"../../..");
const ui=path.join(project,"plugins/bundle/petrel/ui/src");
const esbuild=require(require.resolve("esbuild",{paths:[path.join(project,"console")]}));
const source=esbuild.buildSync({
  stdin:{contents:'export * from "./eclSummary.js"; export * from "./simulationLog.js"; export * from "./wellEventReview.js";',resolveDir:ui},
  format:"esm",target:"es2020",write:false,bundle:true
}).outputFiles[0].contents;

function fixtures({pairClock,wellWindow}) {
  const stem="PAIR";
  const dates=["2024-03-01","2024-03-02","2024-03-04","2024-03-05"];
  const rows=[{code:"WSTAT",category:"I1",unit:""},{code:"WBHP",category:"I1",unit:"BARSA"},
    {code:"WSTAT",category:"I10",unit:""}, {code:"WGIR",category:"I1",disabled:"reserved"}];
  const frames=[0,1,3,4].map((day,index)=>({day,group:[1,1,2,3][index],date:dates[index]+"T00:00:00",
    values:[[2,212],[2,212],[3,213],[3,0]][index]}));
  const summary={name:"Pair",simulator:300,startMs:Date.UTC(2024,2,1),rows,
    firstReport:1,lastReport:3,loadedReports:3,totalReports:3,points:4,eventFrame:i=>frames[i]};
  const event={level:"well",well:"I1",following:2,date:dates[1],day:1};
  const log={family:"E300",counts:{errors:0,bugs:0},status:"review",wellEvents:[event],
    reports:frames.slice(1).map((p,i)=>({number:i+1,day:p.day,date:p.date.slice(0,10)}))};
  const clock=pairClock(log,summary,stem);
  const checked=wellWindow(clock,log,summary,event);
  assert(checked.ok);
  assert.deepEqual(checked.cols.map(r=>r.code),["WSTAT","WBHP"]);
  assert.deepEqual(checked.samples.map(r=>r.values),[[2,212],[3,213],[3,0]]);
  assert(checked.before&&checked.after);
  assert.match(checked.samples[1].position,/其后首点 · 后续报告末点/);
  const partial={...summary,eventFrame:(i,cols)=>{
    const p=summary.eventFrame(i,cols);
    return i===2?{...p,values:[3,null]}:p;
  }};
  const gap=wellWindow(pairClock(log,partial,stem),log,partial,event);
  assert.equal(gap.samples[1].values[1],null);
  assert.equal(gap.samples[2].values[1],0);
  const unified={...summary,firstReport:null,lastReport:null};
  assert(pairClock(log,unified,stem).ok);
  const broken=(code,m,s=summary,name=stem)=>{
    const result=wellWindow(pairClock(m,s,name),m,s,event);
    assert.equal(result.code,code);
    assert(!result.ok&&!result.samples);
  };
  broken("NO_SUMMARY",log,null);
  broken("DIFFERENT_CASE",log,summary,"Pair2");
  broken("DIFFERENT_SIMULATOR",log,{...summary,simulator:100});
  broken("OPEN_OR_FAILED",{...log,status:"failed"});
  broken("OPEN_OR_FAILED",{...log,status:"incomplete"});
  broken("OPEN_OR_FAILED",{...log,counts:{errors:1,bugs:0}});
  broken("REPORT_RANGE",log,{...summary,loadedReports:2});
  broken("REPORT_RANGE",log,{...summary,totalReports:null});
  broken("REPORT_SEQUENCE",log,{...summary,eventFrame:i=>({...frames[i],group:0})});
  broken("REPORT_DATE",log,{...summary,eventFrame:i=>({...frames[i],date:i===1?dates[2]:frames[i].date})});
  broken("REPORT_DATE",log,{...summary,eventFrame:i=>({...frames[i],day:i===1?1.2:frames[i].day})});
  broken("REPORT_DATE",{...log,reports:log.reports.map((p,i)=>({...p,number:i+2}))});
  broken("EVENT_DATE",log,{...summary,startMs:Date.UTC(2024,1,1)});
  broken("NO_WELL_COLUMNS",log,{...summary,rows:rows.slice(2)});
  broken("MULTIPLE_COLUMNS",log,{...summary,rows:[{...rows[0],column:7}]});
  broken("DUPLICATE_TIME",log,{...summary,eventFrame:i=>frames[i||1]});
  assert.equal(wellWindow(clock,log,summary,{...event}).code,"NO_FOLLOWING");
  event.following=3;
  broken("EVENT_RANGE",log);
  event.following=2;
  const between={...event,day:2,date:"2024-03-03"};
  const inside=wellWindow(clock,{...log,wellEvents:[between]},summary,between);
  assert(inside.ok);
  assert.deepEqual(inside.samples.map(s=>s.day),[1,3,4]);
  const last={...event,day:4,following:3,date:dates.at(-1)};
  const tail=wellWindow(clock,{...log,wellEvents:[last]},summary,last);
  assert(tail.before&&!tail.after&&tail.samples.length===1);
  console.log("PASS linked well event samples, exact wells, position, dates, duplicate time and stale-input guards");
}

async function copied(lib,folder) {
  const names=fs.readdirSync(folder);
  const items=names.filter(f=>/^.+\.SMSPEC$/i.test(f));
  assert.equal(items.length,1);
  const stem=items[0].slice(0,-7);
  const read=async name=>{
    const file=await fs.openAsBlob(path.join(folder,name));
    return {name,size:file.size,slice:file.slice.bind(file),arrayBuffer:file.arrayBuffer.bind(file)};
  };
  const files=await Promise.all(names.filter(f=>f.startsWith(stem+".")&&/\.(?:SMSPEC|S\d{4,}|UNSMRY)$/i.test(f)).map(read));
  const summary=await lib.readSummary(files);
  const log=await lib.readSimulationLog(await read(stem+".PRT"));
  const result=lib.pairClock(log,summary,stem);
  const events=log.wellEvents.map(event=>{
    const group=lib.wellWindow(result,log,summary,event);
    if(!group.ok)return {line:event.line,reason:group.code};
    return {line:event.line,well:event.well,day:event.day,date:event.date,following:event.following,
      cols:group.cols.map(r=>[r.code,r.unit]),samples:group.samples};
  });
  const issues={};
  if(!result.ok)issues[result.code]=1;
  for(const item of events)if(item.reason)issues[item.reason]=(issues[item.reason]||0)+1;
  const report={stem,status:log.status,clock:result.ok,reports:log.reports.length,
    count:events.length,paired:events.filter(e=>e.samples).length,issues,events};
  console.log(stem,report.reports,report.paired,"/",report.count,issues,result.reason||"");
  if(process.env.PETREL_TEST_EVIDENCE_DIR) {
    fs.writeFileSync(path.join(process.env.PETREL_TEST_EVIDENCE_DIR,stem+"-windows.json"),
      JSON.stringify(report),{encoding:"utf8",flag:"wx"});
  }
  assert(result.ok);
  assert.equal(report.count,report.paired);
}

(async()=>{
  const lib=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
  fixtures(lib);
  for(const folder of process.argv.slice(2))await copied(lib,folder);
})().catch(e=>{
  console.error(e.name,String(e.message).slice(0,260));
  console.error(String(e.stack).split("\n").slice(1,4).map(s=>s.slice(0,174)).join("\n"));
  process.exitCode=1;
});
