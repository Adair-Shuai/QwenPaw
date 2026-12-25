// Run with node integrations/petrel/tests/simulation-summary.cjs.
// Optional: --snapshot <copied .sim directory> <canonical summary digests JSON>.
// Pure client code, generated inputs and (optionally) closed local result families.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const repo = path.resolve(__dirname, "../../..");
const ui = path.join(repo, "plugins/bundle/petrel/ui/src");
const esbuild = require(require.resolve("esbuild", {paths:[path.join(repo,"console")]}));
const compiled = esbuild.buildSync({
  stdin: {contents:'export * from "./eclSummary.js"; export * from "./caseData.js";export {readEclRecords} from "./eclRecords.js";', resolveDir:ui},
  bundle:true,write:false,format:"esm",target:"es2020"
}).outputFiles[0].contents;

function word(value) {
  const bytes=Buffer.alloc(4);
  bytes.writeInt32BE(value);
  return bytes;
}
function block(bytes) {return Buffer.concat([word(bytes.length),bytes,word(bytes.length)])}
function record(keyword, values, type="INTE"){
  const width=type==="CHAR"||type==="DOUB"?8:4;
  const header=block(Buffer.concat([Buffer.from(keyword.padEnd(8)),word(values.length),Buffer.from(type)]));
  const parts=[header];
  for(let k=0;k<values.length;k+=2){
    const chunk=values.slice(k,k+2);
    const buf=Buffer.alloc(width*chunk.length);
    chunk.forEach((v,i)=>{
      if(type==="CHAR")buf.write(v.padEnd(8),width*i);
      else if(type==="DOUB")buf.writeDoubleBE(v,width*i);
      else if(type==="REAL")buf.writeFloatBE(v,width*i);
      else buf.writeInt32BE(v,width*i);
    });
    parts.push(block(buf));
  }
  return Buffer.concat(parts);
}
function file(name,bytes) {return new File(bytes,name)}
function spec({date=[31,12,2024,23,30,0],unit="HOURS",dim=5,time="TIME",name="QA",second="FPR"}={}){
  return file(name+".SMSPEC",[
    record("DIMENS",[dim]),record("STARTDAT",date),record("INTEHEAD",[1,300]),record("RUNTIMEI",[0,0,2]),
    record("NAMES",["","","BS-1",":+:+:+:+","BS-1"],"CHAR"),record("NUMS",[0,1,1,2,1]),
    record("KEYWORDS",[time,second,"WBHP","WBHP","WGPR"],"CHAR"),
    record("UNITS",[unit,"BARSA","BARSA","BARSA","SM3/DAY"],"CHAR"),
    record("RESTART",["PRIVATE/","SEED"],"CHAR"),
  ]);
}
const head=()=>record("SEQHDR",[-1298]);
const pair=(i,v,type="REAL")=>[record("MINISTEP",[i]),record("PARAMS",v,type)];
const a=[head(),...pair(0,[0,222.25,0,0,0]),...pair(1,[0.5,221.5,100,0,180])];
const b=[head(),...pair(2,[0.5,221.75,NaN,0,180]),...pair(3,[1.25,219.123456789,95,0,200],"DOUB")];
const first=file("QA.S0001",a), second=file("QA.S0002",b);
const unified=file("QA.UNSMRY",[...a,...b]);

async function generated(lib){
  const {summaryFiles,readSummary,modelTime,stats,csvLines,displayOptions,compatible,pairedDeltas,deltaCsv,selectCurve,oceanDirectory,oceanReader}=lib;
  for(const prefix of ["F","W","G"]){
    for(const [suffix,label] of [["GPR","湿气产率"],["GIR","湿气注入速率"],["GPT","累计产湿气量"],["GIT","累计注湿气量"]]){
      const ordinary=prefix+suffix,wet=prefix+"W"+suffix;
      assert.equal(lib.language(wet).label,label);
      assert.notEqual(lib.language(ordinary).metric,lib.language(wet).metric);
      const descriptor={origin:"eclipse",code:wet,simulator:300};
      assert.equal(!!lib.gasBasisHint(descriptor),suffix==="GPR");
      if(suffix==="GPR"&&prefix!=="W"){
        const basis=(prefix==="F"?"全场":"井组")+"气量看 "+ordinary+"，湿气量看 "+wet;
        for(const code of [ordinary,wet]) assert.ok(lib.gasBasisHint({...descriptor,code}).includes(basis));
      }
      assert.equal(lib.gasBasisHint({...descriptor,simulator:100}),"");
      assert.equal(lib.gasBasisHint({...descriptor,origin:"ocean"}),"");
    }
  }
  const state={origin:"eclipse",code:"WSTAT",metric:"Well status",category:"I-1",simulator:100,unit:"",
    caseName:"BASE",samples:[1,1,2,null,3,0,7].map((raw,i)=>({t:i,date:"day"+i,raw}))};
  assert.equal(lib.stateText(state,3),"3 · 关井");
  assert.equal(lib.stateText({...state,origin:"ocean"},3),"状态码 3");
  assert.equal(lib.stateText(state,0),"0 · 未识别");
  assert.equal(lib.isWellState({...state,code:"WSTATX"}),false);
  assert.deepEqual(lib.stateStats(state.samples),{n:6,zeros:1,missing:1,other:2,duplicates:0,states:[2,1,1,0,0,0]});
  const altState={...state,caseName:"NEXT",samples:state.samples.map((v,i)=>i===2?{...v,raw:3}:v)};
  const pair=pairedDeltas(state,altState);
  assert.equal(pair.count,6);
  assert.equal(pair.different,1);
  assert.equal(pair.missing,1);
  assert.equal(pair.rms,undefined);
  const out=deltaCsv(state,altState,pair.points,displayOptions(state)[0]);
  assert.ok(out.includes("base_state,comparison_state,match")&&!out.includes("delta_raw"));
  const rawState=csvLines([state],displayOptions(state)[0]);
  assert.ok(rawState.includes("井状态码（原值）")&&!rawState.includes("Ocean"));
  assert.equal(displayOptions({...state,code:"WOTHER",metric:"Other"})[0].label,"摘要原值 · 未注明单位");
  const raw=await readSummary([second,spec(),first,file("other.S0001",a)]);
  const wetCase=await readSummary([spec({second:"WWGPR"}),first,second]);
  const wet=wetCase.curve(wetCase.rows[1]), ordinary=wetCase.curve(wetCase.rows[4]);
  assert.equal(wet.simulator,300);
  for(const curve of [ordinary,wet]){
    const hint=lib.gasBasisHint(curve);
    assert.match(hint,/GRAT 用第 6 项气量，按井核对 WGPR。/);
    assert.match(hint,/WGRA 用第 13 项湿气量，按井核对 WWGPR。/);
    assert.doesNotMatch(hint,/GRAT[^。]*湿气/);
  }
  assert.throws(()=>selectCurve([wet],{...ordinary,unit:wet.unit},true),{code:"SERIES_INCOMPATIBLE"});
  const single=await readSummary([spec(),unified]);
  assert.equal(raw.first,"2024-12-31T23:30:00.000");
  assert.equal(raw.end,"2025-01-01T00:45:00.000");
  assert.deepEqual([raw.points,raw.vectors,raw.loadedReports,single.loadedReports],[4,5,2,2]);
  assert.equal(raw.parent,"SEED");
  assert(!JSON.stringify(raw.warnings).includes("PRIVATE"));
  assert.match(raw.warnings.join(" "),/未命名/);
  assert.equal(raw.rows.filter(r=>r.disabled).length,1);
  assert.throws(()=>raw.curve(raw.rows[3]),/预留列/);
  assert.throws(()=>raw.curve(single.rows[1]),/已切换/);
  const c=raw.curve(raw.rows[1]), d=single.curve(single.rows[1]);
  assert.deepEqual(c.samples.map(x=>x.report),[1,1,2,2]);
  assert.deepEqual(c.samples.map(x=>x.raw),d.samples.map(x=>x.raw));
  assert.equal(c.samples[3].raw,219.123456789);
  assert.deepEqual(displayOptions(c)[1],{factor:0.1,label:"MPa (abs)"});
  const well=raw.curve(raw.rows[2]);
  const s=stats(well.samples);
  assert.deepEqual([s.duplicates,s.missing,s.zeros,s.n,s.delta],[1,1,1,3,95]);
  assert.equal(stats(well.samples.slice(2,4)).delta,null);
  assert.equal(compatible(c,well),false);
  assert.throws(()=>selectCurve([c],well,true),{code:"SERIES_INCOMPATIBLE"});
  assert.equal(selectCurve([c,d],d,true).length,2);
  assert.throws(()=>selectCurve([c,d,{...c,id:"r3"}],{...c,id:"r4"},true),{code:"SERIES_LIMIT"});
  const other={...d,caseName:"=unsafe",samples:d.samples.map((x,i)=>({...x,raw:x.raw+[5,90,64,-2][i]}))};
  const test=pairedDeltas(c,other);
  assert.deepEqual([test.common,test.count,test.duplicates,test.maxAbs,test.mean,test.last],[3,2,1,5,1.5,-2]);
  assert(Math.abs(test.rms-Math.sqrt(29/2))<1e-12);
  assert.match(pairedDeltas(c,{...d,category:"Field2"}).reason,/分类不同/);
  assert.match(pairedDeltas({...c,column:4},d).reason,/同名列/);
  assert.equal(pairedDeltas(c,{...d,samples:d.samples.map(x=>({...x,t:x.t+0.25}))}).common,0);
  assert.equal(pairedDeltas(c,{...d,samples:[{...d.samples[0],raw:null}]}).missing,1);
  assert.throws(()=>pairedDeltas(c,{...d,unit:"PSIA"}),{code:"SERIES_INCOMPATIBLE"});
  assert.match(deltaCsv(c,other,test.points,displayOptions(c)[1]),/"'=unsafe"/);
  assert.match(csvLines([{...well,caseName:" \t@bad"}],displayOptions(well)[0]),/"' \t@bad"/);
  assert.equal(modelTime("2025-01-01T00:00:00"),modelTime("2025-01-01T08:00:00+08:00"));
  assert.throws(()=>modelTime("2025-02-29"),{code:"SERIES_INVALID"});
  assert.throws(()=>summaryFiles([spec(),first,unified]),{code:"ECL_AMBIGUOUS"});
  assert.throws(()=>summaryFiles([spec(),first,file("QA.S0003",b)]),{code:"ECL_GAP"});
  assert.throws(()=>summaryFiles([spec(),first,first]),{code:"ECL_GAP"});
  assert.throws(()=>summaryFiles([spec(),{name:"QA.S0020",size:300*1024**2}]),{code:"ECL_LIMIT"});
  assert.throws(()=>summaryFiles([spec(),file("QA.S0001",[])]),/为空/);
  assert.throws(()=>summaryFiles([spec(),file("Beta.S0001",a)]),{code:"ECL_SOURCE"});
  const otherFolder=file("QA.S0002",b);
  Object.defineProperty(otherFolder,"webkitRelativePath",{value:"parent/child/QA.S0002"});
  assert.equal(summaryFiles([spec(),first,otherFolder]).parts.length,1);
  await assert.rejects(readSummary([spec({date:[30,2,2025]}),first]),/无效/);
  await assert.rejects(readSummary([spec({unit:"MONTHS"}),first]),/TIME/);
  await assert.rejects(readSummary([spec({second:"TIME"}),first]),/TIME/);
  await assert.rejects(readSummary([spec({dim:4}),first]),/DIMENS/);
  await assert.rejects(readSummary([spec(),file("QA.UNSMRY",[...b,...a])]),/逆序/);
  await assert.rejects(readSummary([spec(),file("QA.UNSMRY",[...a,head()])]),/缺失/);
  await assert.rejects(readSummary([spec(),file("QA.UNSMRY",[head(),record("PARAMS",[1],"REAL")])]),/PARAMS/);
  await assert.rejects(readSummary([spec(),file("QA.UNSMRY",[...a,record("MINISTEP",[2])])]),/缺失/);
  await assert.rejects(readSummary([spec(),file("QA.UNSMRY",[Buffer.concat(a).subarray(0,-3)])]));
  const abort=new AbortController();abort.abort();
  await assert.rejects(readSummary([spec(),first],{signal:abort.signal}),{name:"AbortError"});
  for(const [metric,code,label] of [
    ["NUMBER_PRESSURE_ITERATIONS","MLINEARP","压力迭代次数"],
    ["NUMBER_PRESSURE_ITERATIONS_PER_LINEAR","NCPRLINS","每次线性迭代的压力迭代次数"],
    ["NUMBER_PRESSURE_ITERATIONS_PER_NEWTON","NLINEARP","每次牛顿迭代的压力迭代次数"],
    ["NUMBER_PRESSURE_ITERATIONS_SINCE_START","MSUMLINP","累计压力迭代次数"],
    ["TIMESTEP_LENGTH","TIMESTEP","时间步长"]
  ]){
    const alias=oceanDirectory([{metric,name:metric,categories:["FIELD"],sample_count:null}],true).rows[0];
    assert.equal(alias.label,label);
    assert.equal(alias.code,code);
    assert.equal(lib.language(code).label,label);
    assert.deepEqual(displayOptions({...alias,origin:"ocean"}).map(x=>x.factor),[1]);
  }
  const factors=metric=>displayOptions({metric,name:"Pressure",origin:"ocean",modern:true}).map(x=>x.factor);
  for(const metric of ["PRESSURE","Pressure","Bottom hole pressure","HISTORIC_BOTTOM_HOLE_PRESSURE",
    "MAX_CHANGE_PRESSURE","PRESSURE_9_POINT","PRESSURE_OIL_DATUM"])assert.deepEqual(factors(metric),[1,1e-5,1e-6]);
  for(const metric of ["Unknown pressure","Pressure drop ratio","PRODUCTIVITY_INDEX",
    "PRODUCTION_RATE_ENERGY","synthetic","__proto__"])assert.deepEqual(factors(metric),[1]);
  assert.deepEqual(factors("INJECTION_RATE_WET_GAS"),[1,86400]);
  assert.deepEqual(factors("HISTORIC_PRODUCTION_RATE_OIL"),[1,86400]);
  const entry={metric:"PRESSURE",name:"Pressure",categories:["FIELD"],sample_count:null};
  const dirs=oceanDirectory([entry,entry],true);
  assert(dirs.rows.every(x=>x.disabled));
  const row=oceanDirectory([entry],true).rows[0], target={id:"sim:A",name:"A"};
  assert.equal(row.code,"FPR");
  function source(items,extras={}){
    return oceanReader(async (op,agent,body)=>{
      assert.equal(op,"execute");assert.equal(body.project,"test-only");assert.equal(body.read_only,true);
      assert.equal(body.steps[0].op,"cases.series");
      return {ok:true,executed:true,requires_confirmation:false,steps:[{index:1,request_id:"read",op:"cases.series",ok:true,
        result:{metric:row.metric,name:row.name,category:"FIELD",case_id:target.id,template:null,unit_verified:false,
          offset:0,provider:"project_results",scope:"FIELD",total:items.length,items,has_more:false,...extras}}]};
    },"petrel","test-only");
  }
  const snapshots=["2026-01-01T00:00:00.0000001","2026-01-01T00:00:00.0000002"].map((date,raw)=>({date,raw}));
  const series=await source(snapshots).series(target,row);
  assert.equal(stats(series.samples).duplicates,0);
  assert.equal(pairedDeltas(series,{...series,samples:series.samples.slice(1)}).count,1);
  await assert.rejects(source([...snapshots].reverse()).series(target,row),{code:"SERIES_INVALID"});
  await assert.rejects(source(snapshots,{case_id:"sim:B"}).series(target,row),{code:"SERIES_CHANGED"});
  await assert.rejects(source(snapshots,{total:4}).series(target,row),{code:"SERIES_CHANGED"});
  console.log("PASS generated split/unified, irregular calendar, exact pairing, invalid data, CSV and Ocean guard tests");
}

// The digest from the independent raw reader is column-major Float64 LE.
// Include all raw columns in the digest, even hidden placeholders when present.
// Compare the raw decoder and the selectable curve projection separately.
// Optional independent receipts, with no native model or solver access.
// Match the exact keyword at the verified column, including field diagnostics.
function aliasProof(lib, reports) {
  let total = 0, samples = 0;
  const quantities = new Set();
  for (const file of reports) {
    const data = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    const rows = data.rows ?? data.series;
    assert(rows.length > 0);
    for (const item of rows) {
      const metric = item.ocean || item.metric;
      const keyword = item.keyword || item.name;
      const category = item.category === "FIELD" ? "FIELD" : "WELL:" + item.category.replace(/^WELL:/,"");
      const r = lib.oceanDirectory([{metric, name: metric, categories: [category], sample_count:null}], true).rows[0];
      assert.equal(r.code, keyword, metric);
      assert.equal(r.label, lib.language(keyword).label, keyword);
      assert.match(r.label, /[一-龥]/);
      assert.equal(r.metric, metric);
      const factors = lib.displayOptions({...r,origin:"ocean"}).map(x=>x.factor);
      const unit = item.unit ?? item.file_unit;
      if (factors.includes(1e-5)) assert.match(unit, /^(BARSA|BARS)$/);
      if (factors.includes(86400)) assert.match(unit, /^SM3\/(D|DAY)$/);
      if (!unit || keyword === "WPI") assert.deepEqual(factors,[1]);
      quantities.add(metric);
      samples += item.count ?? item.raw.length;
      total++;
    }
  }
  console.log("PASS", quantities.size, "unique Ocean identifiers,", total, "series,", samples, "sampled values represented");
}

async function copied(lib,base,digests,names=["XM_FIX67_HIST26","XM_UGS_WG5"],subdir=null){
  const known=JSON.parse(fs.readFileSync(digests,"utf8").replace(/^\uFEFF/,""));
  for(const name of names){
    const folder=path.join(base,subdir||name), want=known[name];
    const files=fs.readdirSync(folder).filter(f=>f.startsWith(name+".")&&/^\.(SMSPEC|S\d{4,})$/.test(path.extname(f)))
      .map(f=>file(f,[fs.readFileSync(path.join(folder,f))]));
    const data=await lib.readSummary(files);
    assert.equal(data.points,want.rows);
    assert.equal(data.vectors,want.cols);
    assert.equal(data.loadedReports,want.reports);
    const disabled=data.rows.filter(r=>r.disabled);
    assert.deepEqual(disabled.map(r=>r.index),want.unallocated);
    for(const row of disabled)assert.throws(()=>data.curve(row),/预留列/);
    const matrix=Buffer.alloc(data.points*data.vectors*8);
    let line=0;
    for(const part of files.filter(f=>/\.S\d+$/.test(f.name)).sort((a,b)=>a.name.localeCompare(b.name))){
      for(const {values} of await lib.readEclRecords(part,["PARAMS"])){
        assert.equal(values.length,data.vectors);
        for(let j=0;j<values.length;j++)matrix.writeDoubleLE(values[j],(j*data.points+line)*8);
        line++;
      }
    }
    assert.equal(line,data.points);
    assert.equal(crypto.createHash("sha256").update(matrix).digest("hex"),want.sha256);
    const hash=crypto.createHash("sha256");
    for(const row of data.rows.filter(r=>!r.disabled)){
      const curve=data.curve(row);
      const raw=Buffer.alloc(data.points*8);
      curve.samples.forEach((p,i)=>{
        assert.equal(typeof p.raw,"number");
        raw.writeDoubleLE(p.raw,i*8);
      });
      hash.update(raw);
    }
    const actual=hash.digest("hex");
    assert.equal(actual,want.valid_digest);
    console.log("PASS",name,data.loadedReports,"reports,",data.vectors,"vectors x",data.points,"points, raw SHA",want.sha256,"reserved",disabled.length,"selectable SHA",actual);
  }
}

(async()=>{
  const lib=await import("data:text/javascript;base64,"+Buffer.from(compiled).toString("base64"));
  await generated(lib);
  if(process.argv[2]==="--aliases"){
    assert(process.argv.length>3);
    aliasProof(lib,process.argv.slice(3));
  }else if(process.argv.length>2){
    assert.equal(process.argv.length,5);
    if(process.argv[2]==="--native-pulse"){
      await copied(lib,process.argv[3],process.argv[4],["TINY100"],"PULSE2");
    }else if(process.argv[2]==="--pulse"){
      await copied(lib,process.argv[3],process.argv[4],["PULSE1"]);
    }else{
      assert.equal(process.argv[2],"--snapshot");
      await copied(lib,process.argv[3],process.argv[4]);
    }
  }
})().catch(e=>{
  console.error(e.name,e.message.slice(0,420));
  console.error(String(e.stack).split("\n").filter(x=>x.includes("simulation-summary.cjs")).slice(0,4).join("\n"));
  process.exitCode=1;
});
