// Offline tests. Optional positional arguments are three approved PRT copies:
// node simulation-log.cjs <LJHQA3D.PRT> <XM_UGS_WG5.PRT> <XM_FIX67_HIST26.PRT>
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const root = path.resolve(__dirname, "../../..");
const ui = path.join(root, "plugins/bundle/petrel/ui/src");
const header = [
  "  E300 | BUILD | RELEASE | 2022.2 | build",
  " 0: -- AUTHOR AliceSensitive, LICENSE ABC123 C:\\private-dir\\case",
  " @--Message:Reading from INCLUDE file C:\\private-dir\\case",
];
const report = [
  " REPORT   Summary of report step     1.0000    Days report step 1,  7 Sep 2026",
  " Total report steps: 1   Total time steps: 17   Total non-linear its: 226   Total linear its: 697",
];
const footer = [
  " Unconverged stability checks     0    0",
  " Error summary",
  " Comments  1",
  " Warnings  0",
  " Problems  0",
  " Errors    0",
  " Bugs      0",
  " Final cpu    1832.91 elapsed    1832.91",
  " Total number of time steps forced to be accepted          0",
];
const issues = [
  " @--Warning",
  " @ No NNC information (TRANNNC...) will be output",
  " @--Problem at 0.62345 Days 6 Sep 2026",
  " @ CPR Solver Non-Linear Convergence problem",
  " @ Residual too large by a factor of   3.21E+1",
  " @--Message at 0.62345 Days 6 Sep 2026",
  " @ Reducing MIF (HRep) timestep to  1.2E-04   due to:",
  " @ Throughput 1.400 > limit 1.00",
];
const good = [...header, ...report, ...footer].join("\r\n");
const review = [...header, ...issues, ...report, ...footer].join("\r\n")
  .replace("Warnings  0", "Warnings  1").replace("Problems  0", "Problems  1");
const failure = good.replace(" Errors    0", " Errors    1");
const truncated = review.slice(0, -44);
const e100 = good.replace("E300", "E100");
function fake(content, name = "AliceSensitive.PRT") {
  const blob = new Blob([content]);
  return { name, size: blob.size, slice: blob.slice.bind(blob) };
}

function fixture() {
  const deps = path.join(root, "console");
  const esbuild = require(require.resolve("esbuild", { paths: [deps] }));
  const js = esbuild.buildSync({
    stdin: {
      contents: [
        "const React=require('react');window.QwenPaw={host:{React}};",
        "const root=require('react-dom/client').createRoot(document.getElementById('root'));",
        "const {SimulationLog}=require('./SimulationLog.jsx');",
        "window.renderLog=active=>root.render(<div className='pt-root'><SimulationLog active={active}/></div>);",
        "window.renderLog(true);",
      ].join("\n"),
      resolveDir: ui, loader: "jsx",
    },
    nodePaths: [path.join(deps, "node_modules")], format: "iife",
    loader: { ".css": "text" }, bundle: true, minify: true, write: false, target: "es2020",
  }).outputFiles[0].text;
  const css = fs.readFileSync(path.join(ui, "style.css"), "utf8");
  process.stdout.write(JSON.stringify({ js, css, files: { good, review, truncated, failure, e100 } }));
}

async function classic(read) {
  const sample = [
    "ECLIPSE | generated | QA | 2022.2 |",
    " @--WARNING AT TIME 0.0 DAYS ( 1-JAN-2024):",
    " @ THE NUMBER OF WELLS HAS BEEN DEFAULTED TO ZERO",
    " BALANCE AT 0.00 DAYS *'PRIVATE_CASE' * ECLIPSE VERSION 2022.2",
    " REPORT 0 1 JAN 2024 * RUN *",
    " STEP 1 TIME= 1.00 DAYS ( +1.0 DAYS INIT 1 ITS) (2-JAN-2024)",
    " STEP 2 TIME= 3.00 DAYS ( +2.0 DAYS REPT 1 ITS) (4-JAN-2024)",
    " BALANCE AT 3.00 DAYS *'PRIVATE_CASE' * ECLIPSE VERSION 2022.2",
    " REPORT 1 4 JAN 2024 * RUN *",
    " END AT 3.00 DAYS *'PRIVATE_CASE' * ECLIPSE VERSION 2022.2",
    " REPORT 1 4 JAN 2024 * RUN *",
    ...footer.slice(1),
  ].join("\n").replace("Warnings  0","Warnings  1");
  const ok=await read(fake(sample));
  assert.equal(ok.family,"E100");
  assert.equal(ok.status,"review");
  assert.equal(ok.reports.length,1);
  assert.equal(ok.reports[0].stepLine,7);
  assert.equal(ok.reports[0].steps,2);
  assert.equal(ok.events[0].kind,"noWells");
  assert.equal(ok.events[0].date,"2024-01-01");
  assert(!JSON.stringify(ok).includes("PRIVATE_CASE"));
  const frame="@ ****************************************";
  const stamp="@--MESSAGE AT TIME 0.0 DAYS ( 1-JAN-2024):";
  const opening=[stamp, "@ OPENING WELL QA_INJ AT TIME 0.00 DAYS", "@ CONTROLLED BY WATER RATE"];
  const quick=[stamp, "@ SHUTTING WELL QA-PRD AT TIME 0.00 DAYS"];
  const closing=[stamp, frame,"@ * WELL QA_INJ IS SHUT AT TIME 0.00 DAYS *",frame];
  const change=[stamp,frame,"@ * WELL QA-PRD HAS CHANGED TO *",
    "@ * CONTROL BY BOTTOM HOLE PRESSURE *","@ * FROM TIME 0.00 DAYS . *",frame];
  const eventCase=lines=>sample.replace(" @--WARNING AT TIME 0.0 DAYS ( 1-JAN-2024):\n @ THE NUMBER OF WELLS HAS BEEN DEFAULTED TO ZERO",lines.join("\n")).replace("Warnings  1","Warnings  0");
  const events=await read(fake(eventCase([...opening,...closing,...change,...quick])));
  assert.equal(events.status,"terminated");
  assert.deepEqual(events.wellEvents.map(e=>[e.well,e.kind,e.mode,e.following]),[
    ["QA_INJ","open","WAT",1],["QA_INJ","shut",undefined,1],["QA-PRD","change","BHP",1],["QA-PRD","shut",undefined,1],
  ]);
  assert.ok(events.wellEvents.every(e=>e.day===0&&e.date==="2024-01-01"&&!e.from));
  assert.equal(events.events.length,0);
  const corrupt=[
    ...opening.slice(0,2),
    ...quick.map(x=>x.replace("QA-PRD","SECRET.LIC")),
    ...quick.map(x=>x.replace("0.00 DAYS","0.40 DAYS")),
    ...opening.map(x=>x.replace("QA_INJ","bad.lic")),
    ...opening.map(x=>x.replace("QA_INJ","user/private")),
    ...opening.map(x=>x.replace("WATER RATE","LOG DATA")),
    ...closing.map(x=>x.replace("0.00 DAYS","3.00 DAYS")),
    ...closing.slice(0,-1),
    ...change.map(x=>x.replace("1-JAN-2024","32-JAN-2024")),
    ...change.map(x=>x.replace("BOTTOM HOLE PRESSURE","UNKNOWN")),
    ...change.map(x=>x.replace("0.00 DAYS","9.00 DAYS")),
    ...change.slice(0,-1),
  ];
  const ignored=await read(fake(eventCase(corrupt)));
  assert.deepEqual(ignored.wellEvents,[]);
  assert.equal(ignored.status,"terminated");
  assert(!JSON.stringify(ignored).includes("QA_INJ"));
  assert.equal((await read(fake(eventCase(opening).replaceAll("2022.2","2022.1")))).wellEvents.length,0);
  const mixed=sample.replace(" STEP 1", " @--  ERROR AT TIME 0.0 DAYS ( 1-JAN-2024):\n @ KEYWORD RVCONSTT CAN ONLY BE USED IF THE\n STEP 1").replace("Errors    0","Errors    1");
  const rejected=await read(fake(mixed));
  assert.equal(rejected.status,"failed");
  assert.equal(rejected.events[1].kind,"rvconst");
  assert.match(rejected.reasons.join(" "),/RVCONSTT/);
  for(const malformed of [
    sample.replace("STEP 2","STEP 3"),sample.replace("END AT","RUN AT"),
    sample.replace("STEP 2 TIME= 3.00","STEP 2 TIME= 4.00"),
    sample.replace("END AT 3.00","END AT 4.00"),
    sample.replace("END AT 3.00 DAYS *'PRIVATE_CASE' * ECLIPSE VERSION 2022.2\n REPORT 1 4","END AT 3.00 DAYS *'PRIVATE_CASE' * ECLIPSE VERSION 2022.2\n REPORT 1 5"),
    sample.replace(/ STEP [^\n]+\n/g,""),sample.replace("Warnings  1","Warnings  0"),
    sample.slice(0,sample.indexOf("Final cpu")),
  ]) assert.equal((await read(fake(malformed))).status,"incomplete");
  assert.equal((await read(fake(sample.replace("2022.2","2019.1")))).status,"unknown");
  console.log("E100 PRT: complete report, mixed phase error, false END, missing steps and privacy passed");
}

async function synthetic(read) {
  const ok = await read(fake(good));
  assert.equal(ok.status, "terminated");
  assert.equal(ok.lines, 14);
  assert.equal(ok.events.length, 0);
  assert.equal(ok.reports[0].date, "2026-09-07");
  assert.equal(ok.reports[0].steps, 17);
  assert.equal(ok.reports[0].nonlinear, 226);
  assert.equal(ok.reports[0].linear, 697);
  const r = await read(fake(review));
  assert.equal(r.status, "review");
  assert.deepEqual([r.stats.peak.factor, r.stats.peak.line, r.stats.peak.day, r.stats.peak.following], [32.1, 6, 0.62345, 1]);
  assert.deepEqual(r.stats.residuals, [0, 0, 0, 1, 0]);
  assert.equal(r.tally.message, 1);
  assert.equal(r.stats.throughput, 1);
  assert.equal(r.events[2].reducedDays, 0.00012);
  assert.doesNotMatch(JSON.stringify(r), /AliceSensitive|ABC123|private-dir|LICENSE|INCLUDE/i);
  for (const [log, status] of [
    [e100, "unknown"], [good.replace("2022.2", "2020.1"), "unknown"],
    ["OTHER\n" + footer.join("\n"), "unknown"], [good + "\n" + good, "unknown"],
    [failure, "failed"], [good.replace("Bugs      0", "Bugs      2"), "failed"],
    [header.join("\n") + "\n @--Error: Failed ABC123", "failed"],
    [header.join("\n") + "\n FATAL ERROR", "failed"],
    [truncated, "incomplete"], [good.split("\r\n").slice(0, -1).join("\n"), "incomplete"],
    [good.replace("Final cpu", "Partial line"), "incomplete"],
    [good.replace("Warnings  0", "Warnings  2"), "incomplete"],
    [good.replace("7 Sep 2026", "31 Sep 2026"), "incomplete"],
    [good.replace("Total report steps: 1", "Total report steps: 2"), "incomplete"],
    [good.replace(/0$/, "1"), "review"],
  ]) assert.equal((await read(fake(log))).status, status);
  await assert.rejects(read(fake("bad", "hidden.msg")), /PRT/);
  await assert.rejects(read(fake("\0\0")), /二进制/);
  await assert.rejects(read(fake("")), /为空/);
  await assert.rejects(read(fake("a".repeat(65537))), /单行/);
  await assert.rejects(read({ name: "PRIVATE.PRT", size: 200, slice() { throw Error("PRIVATE"); } }), /重新选择/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(read(fake(good), { signal: controller.signal }), { name: "AbortError" });
  const padded = [...header, ...Array(1024).fill("-".repeat(1022)), ...report, ...footer].join("\r\n");
  const steps = [];
  const split = await read(fake(padded), { onProgress: (n) => steps.push(n) });
  assert.equal(split.status, "terminated");
  assert.equal(split.lines, 1038);
  assert.equal(steps.length, 2);
  assert.equal(steps.at(-1), 100);
  console.log("E300 PRT: synthetic terminal, partial, failed, unknown, redaction and boundary cases passed");
}

const checks = [
  [37308, 3, 3, 25, 317, 831, 7, 0, 4, 7.5, 34185, 14, 18, [1, 2, 1, 0, 0], "2026-09-09"],
  [2192568, 2017, 2017, 2872, 10561, 68509, 77, 5, 79, 36.3, 1374771, 225, 139, [44, 22, 8, 5, 0], "2032-03-15"],
  [416084, 364, 11724, 4968, 29484, 81302, 342, 44, 378, 503.7, 28370, 2032, 1059, [177, 101, 56, 43, 1], "2026-09-06"],
];
async function controls(read) {
  const messages = [
    "0: @--Message at 0.1 Days 6 Sep 2026:Shutting well ABC123",
    "@--Message at 0.12 Days 6 Sep 2026:Shutting well A-1",
    "@--Message at 0.13 Days 6 Sep 2026",
    "@ Control mode GAS      set for well A-1",
    "@--Message at 0.14 Days 6 Sep 2026",
    "@ Control mode change in well A-1 from GAS to BHP",
    "@--Message at 0.15 Days 6 Sep 2026",
    "@ Shutting well A-1 - Unable to flow",
    "@ Injector cannot flow at limiting bhp",
    "@--Message at 0.16 Days 6 Sep 2026:Well B2 shut in WCONINJH",
    "@--Message at 0.17 Days 6 Sep 2026",
    "@ Opening connection 6 in well B2",
    "@--Message at 0.18 Days 6 Sep 2026",
    "@ Closing connection 6 in well B2",
    "@--Message at 0.19 Days 6 Sep 2026",
    "@ Shutting well C:\\private-dir\\ABC123",
    "@--Message at 0.19 Days 6 Sep 2026:Shutting well A.lic",
    "@--Message at 0.19 Days 6 Sep 2026:Shutting well ./secret",
    "@--Message at 0.19 Days 6 Sep 2026:Shutting well <secret>",
    "@--Message at 0.19 Days 6 Sep 2026:Shutting well ABC123 and notes",
    "@--Message at 0.20 Days 6 Sep 2026",
    "@ Control mode change in well ABC123 from GAS to PRIVATE",
    "@--Message at 0.24 Days 31 Sep 2026",
    "@ Shutting well INVALID_DATE",
    "@--Message:Shutting well ABC123",
    "@ Shutting well ABC123",
  ];
  const parsed = await read(fake([...header, ...messages, ...report, ...footer].join("\r\n")));
  assert.equal(parsed.status, "review");
  assert.equal(parsed.counts.errors, 0);
  assert.equal(parsed.events.length, 0);
  assert.equal(parsed.tally.message, 0);
  assert.deepEqual(parsed.wellEvents.map(e=>e.kind),
    ["shut", "set", "change", "blocked", "history", "openConnection", "closeConnection"]);
  assert.ok(parsed.wellEvents.every(e=>e.following===1 && e.level==="well"));
  assert.deepEqual(parsed.wellEvents[2],
    {well:"A-1",kind:"change",level:"well",from:"GAS",mode:"BHP",date:"2026-09-06",
      day:.14,line:8,detailLine:9,following:1});
  assert.equal(parsed.wellEvents[3].bhpRole,"injector");
  assert.equal(parsed.wellEvents[4].keyword,"WCONINJH");
  assert.equal(parsed.wellEvents[5].connection,6);
  assert.doesNotMatch(JSON.stringify(parsed), /AliceSensitive|ABC123|private-dir|LICENSE|INCLUDE|INVALID_DATE|A\.lic|<secret>/i);
  const stopped = await read(fake([...header, "@--Message at 0.2 Days 6 Sep 2026",
    "@ Shutting well A-1 - Unable to flow", "@--Message at 0.3 Days 6 Sep 2026",
    "@ Producer cannot flow at limiting bhp",...report,...footer].join("\n")));
  assert.equal(stopped.wellEvents.length,1);
  assert.equal(stopped.wellEvents[0].bhpRole,undefined);
  const scheduled = await read(fake([...header,messages[1],...report,...footer].join("\n")));
  assert.equal(scheduled.status,"terminated");
  assert.equal(scheduled.wellEvents.length,1);
}

async function main() {
  const files = process.argv.slice(2);
  if (files[0] === "--fixture") return fixture();
  const { readSimulationLog: read } = await import(pathToFileURL(path.join(ui, "simulationLog.js")));
  await synthetic(read);
  await classic(read);
  await controls(read);
  if (!files.length) return;
  assert.equal(files.length, checks.length);
  for (const [i, name] of files.entries()) {
    const blob = await fs.openAsBlob(name);
    const log = await read({ name: path.basename(name), size: blob.size, slice: blob.slice.bind(blob) });
    const last = log.reports.at(-1);
    const { stats, counts } = log;
    const facts = [log.lines, log.reports.length, last.day, last.steps, last.nonlinear, last.linear,
      counts.warnings, counts.problems, stats.cpr, stats.peak.factor, stats.peak.line,
      stats.throughput, stats.newton, stats.residuals, last.date];
    assert.deepEqual(facts, checks[i]);
    assert.equal(log.wellEvents.length,[0,231,463][i]);
    if (i===1) {
      const blocked=log.wellEvents.filter(e=>e.kind==="blocked");
      assert.deepEqual(blocked,[{kind:"blocked",level:"well",well:"HK6",bhpRole:"injector",
          day:334,date:"2027-08-06",line:398796,detailLine:398797,following:335}]);
      const switched=log.wellEvents.filter(e=>e.kind==="change");
      assert.equal(switched.length,23);
      assert.ok(switched.some(e=>e.well==="HK6"&&e.from==="GAS"&&e.mode==="BHP"&&e.day===327));
      assert.equal(log.tally.message,364);
    }
    if (i===2) {
      assert.equal(log.wellEvents.filter(e=>e.kind==="history").length,224);
      assert.equal(log.wellEvents.filter(e=>e.connection).length,16);
      assert.equal(log.wellEvents.filter(e=>e.kind==="blocked").length,0);
      assert.equal(log.tally.message,3091);
    }
    assert.deepEqual([log.status, log.forced, counts.errors, counts.bugs], ["review", 0, 0, 0]);
    assert.deepEqual(log.unconverged.stability.values, i === 2 ? [17, 0] : [0, 0]);
    assert.equal(log.tally.warning, counts.warnings);
    assert.equal(log.tally.problem, counts.problems);
    console.log("E300 2022.2 PRT", i + 1, facts);
  }
}
main().catch((err) => { console.error(err); process.exitCode = 1; });
