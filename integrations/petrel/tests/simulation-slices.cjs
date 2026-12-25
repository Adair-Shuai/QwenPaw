// node integrations/petrel/tests/simulation-slices.cjs
// Optional: --snapshot <isolated .sim directory> <independent ljh_result_audit.py output>
// The default run is synthetic, offline, and writes nothing. Requires console's esbuild/React.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const root = path.resolve(__dirname, "../../..");
const ui = path.join(root, "plugins/bundle/petrel/ui/src");
const deps = path.join(root, "console");
const hostModule = (name) => require(require.resolve(name, { paths: [deps] }));
const esbuild = hostModule("esbuild");

function bundle(source, browser = false) {
  return esbuild.buildSync({
    stdin: { contents: source, resolveDir: ui, loader: "jsx" },
    write: false, bundle: true, format: browser ? "iife" : "esm", minify: browser,
    loader: { ".css": "text" }, target: "es2020", nodePaths: [path.join(deps, "node_modules")],
    define: { "process.env.NODE_ENV": '"production"' },
  }).outputFiles[0].contents;
}

function int(n) {
  const b = Buffer.alloc(4);
  b.writeInt32BE(n);
  return b;
}
const block = (data) => Buffer.concat([int(data.length), data, int(data.length)]);
function record(key, type, data, size = 3) {
  const parts = [block(Buffer.concat([Buffer.from(key.padEnd(8)), int(data.length), Buffer.from(type)]))];
  const width = { CHAR: 8, DOUB: 8, C012: 12 }[type] || 4;
  for (let start = 0; start < data.length; start += size) {
    const values = data.slice(start, start + size);
    const body = Buffer.alloc(width * values.length);
    values.forEach((v, i) => {
      if (type === "REAL") body.writeFloatBE(v, width * i);
      else if (type === "DOUB") body.writeDoubleBE(v, width * i);
      else if (type === "CHAR" || type === "C012") body.write(v.padEnd(width), width * i);
      else body.writeInt32BE(v, width * i);
    });
    parts.push(block(body));
  }
  return Buffer.concat(parts);
}
function file(name, ...parts) {
  const data = Buffer.concat(parts);
  const blob = new Blob([data]);
  return { name, size: blob.size, reads: 0, data,
    slice(start, end) { this.reads++; return blob.slice(start, end); } };
}
const mask = [1, 0, 1, 1, 1, 0, 0, 0, 1, 0, 1, 0];
const pressure = [100, 102, 103, 104, 108, 110];
const head = ({ day = 1, month = 2, unit = 1, nx = 3, active = 6 } = {}) => {
  const a = Array(67).fill(0);
  a[2] = unit;
  a.splice(8, 4, nx, 2, 2, active);
  a.splice(64, 3, day, month, 2024);
  return record("INTEHEAD", "INTE", a);
};
const init = (pv = mask, depth = pressure) => file("A.INIT", head(), record("PORV", "REAL", pv),
  record("DEPTH", "REAL", depth));
const egrid = (m = mask, name = "A.EGRID") => file(name, record("GRIDHEAD", "INTE", [1, 3, 2, 2]),
  record("ACTNUM", "INTE", m));
const report = (no = 1, a = pressure, opts = {}) => file("A.X" + String(no).padStart(4, "0"),
  record("SEQNUM", "INTE", [opts.seq ?? no]), head({ day: no + 1, ...opts }),
  record("STARTSOL", "MESS", []), record("PRESSURE", "REAL", a),
  record("SGAS", "REAL", [0, 0.25, 0.5, 0.75, 1, 0]),
  record("SWAT", "DOUB", [1, 0.75, 0.5, 0.25, 0, 1]),
  record("SOIL", "REAL", [0, 0, 0, 0, 0, 0]), record("ENDSOL", "MESS", []));

function browserFixture() {
  const source = [
    "const React = require('react');",
    "window.QwenPaw = {host:{React}};",
    "const root = require('react-dom/client').createRoot(document.getElementById('root'));",
    "const {SimulationSlices} = require('./SimulationSlices.jsx');",
    "window.renderSlices = active => root.render(<section className='pt-root'><SimulationSlices active={active}/></section>);",
    "window.renderSlices(true);",
  ].join("\n");
  const files = [init(), egrid(), report(1), report(2, pressure.map((n) => n + 100)),
    egrid(mask, "FOREIGN.EGRID"), report(3, pressure.slice(1))];
  process.stdout.write(JSON.stringify({
    script: Buffer.from(bundle(source, true)).toString("utf8"),
    style: fs.readFileSync(path.join(ui, "style.css"), "utf8"),
    files: Object.fromEntries(files.map((f) => [f.name, f.data.toString("base64")])),
  }));
}

async function synthetic(api) {
  const { openSliceGrid, indexSliceReport, slicePlane, readEcl, readEclRecords, scanEcl } = api;
  const spec = file("A.SMSPEC", record("KEYWORDS", "CHAR", ["TIME", "FPR", "WOPR"]),
    record("WGNAMES", "C012", ["", "", "AB-1"]), record("LOGIHEAD", "LOGI", [0, -1, 1]),
    record("TIME", "DOUB", [0.125, 1.5, 2.5]));
  const rows = await readEclRecords(spec);
  assert.equal(spec.reads, 1);
  assert.deepEqual(rows.map((r) => [...r.values]), [["TIME", "FPR", "WOPR"], ["", "", "AB-1"], [0, 1, 1], [0.125, 1.5, 2.5]]);
  const split = file("A.S0001", record("MINISTEP", "INTE", [1]), record("PARAMS", "REAL", [0, 1, 2]),
    record("MINISTEP", "INTE", [2]), record("PARAMS", "REAL", [1, 2, 3]));
  assert.deepEqual((await readEclRecords(split, ["PARAMS"])).map((r) => [...r.values]), [[0, 1, 2], [1, 2, 3]]);
  const broken = Buffer.from(spec.data);
  broken[broken.length - 1] ^= 1;
  await assert.rejects(scanEcl(file("A.INIT", broken)), /前后记录长度/);
  await assert.rejects(scanEcl(file("A.INIT", spec.data.subarray(0, -2))), /截断/);
  const big = file("A.X0040", record("PRESSURE", "REAL", new Float32Array(1100000).fill(1.5), 1000));
  const bigIndex = await scanEcl(big);
  assert.equal((await readEcl(big, bigIndex[0]))[1099999], 1.5);
  const unified = file("A.UNSMRY", ...Array(1050).fill(record("PARAMS", "REAL", new Float32Array(1000).fill(2.75), 1000)));
  const summary = await readEclRecords(unified, ["PARAMS"]);
  assert.equal(summary.length, 1050);
  assert.equal(summary[1049].values[999], 2.75);
  assert.ok(unified.reads <= 5, "large UNSMRY should reuse I/O windows");
  const shutdown = new AbortController();
  shutdown.abort();
  await assert.rejects(scanEcl(spec, { signal: shutdown.signal }), { name: "AbortError" });
  const grid = await openSliceGrid([report(2), egrid(), init(), report()]);
  assert.equal(grid.verifiedMask, true);
  assert.equal((await openSliceGrid([report(), init()])).verifiedMask, false);
  assert.deepEqual(grid.frames.map((f) => [f.report, f.date]), [[1, "2024-02-02"], [2, "2024-02-03"]]);
  const frame = grid.frames[0], index = await indexSliceReport(grid, frame);
  const values = await readEcl(frame.file, index.PRESSURE);
  const plane = (axis, layer) => slicePlane(grid, values, axis, layer, "PRESSURE");
  assert.deepEqual([...plane(2, 1).data], [100, NaN, 102, 103, 104, NaN]);
  assert.deepEqual([...plane(1, 2).data], [103, 104, NaN, NaN, 110, NaN]);
  assert.deepEqual([...plane(0, 3).data], [102, NaN, 108, NaN]);
  assert.equal(plane(2, 2).active, 2);
  assert.throws(() => plane(2, 0), /范围/);
  assert.throws(() => plane(1, 3), /范围/);
  const gas = slicePlane(grid, await readEcl(frame.file, index.SGAS), 2, 1, "SGAS");
  assert.deepEqual([...gas.data], [0, NaN, 0.25, 0.5, 0.75, NaN]);
  assert.equal(gas.min, 0);
  assert.equal(gas.max, 0.75);
  const bad = slicePlane(grid, [NaN, 0, 0, 1.1, 1, 1], 2, 1, "SWAT");
  assert.deepEqual([bad.active, bad.invalid, bad.unusual], [4, 1, 1]);
  for (const [files, pattern] of [
    [[init(), report(), egrid(mask, "FOREIGN.EGRID")], /主文件名不同/],
    [[init(), report(), egrid([0, 1, ...mask.slice(2)])], /ACTNUM/],
    [[init(), report(), report()], /重复/],
    [[init(), report(), file("A.UNRST")], /仅支持/],
    [[report()], /缺少/],
    [[init()], /同时选择/],
    [[init([0, ...mask.slice(1)]), report()], /PORV 正值数/],
    [[init(mask, [1, 2, Infinity, 4, 5, 6]), report()], /DEPTH/],
    [[init(), report(1, pressure, { nx: 5 })], /维度或活动/],
    [[init(), report(1, pressure, { unit: 2 })], /单位制/],
    [[init(), report(1, pressure, { day: 31 })], /日期无效/],
    [[init(), report(), report(2, pressure, { day: 1 })], /早于/],
  ]) await assert.rejects(openSliceGrid(files), pattern);
  for (const [x, pattern] of [[report(1, [1]), /PRESSURE/], [report(1, pressure, { seq: 2 }), /SEQNUM/]]) {
    const test = await openSliceGrid([init(), x]);
    await assert.rejects(indexSliceReport(test, test.frames[0]), pattern);
  }
  console.log("ECL and logical slices: synthetic cases passed");
}

const sha = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
async function diskFile(dir, name) {
  const file = await fs.openAsBlob(path.join(dir, name));
  return { name, size: file.size, slice: file.slice.bind(file) };
}
async function snapshot(api, source, audit) {
  const { openSliceGrid, indexSliceReport, slicePlane, readEcl } = api;
  for (const name of ["XM_FIX67_HIST26", "XM_UGS_WG5"]) {
    const dir = path.join(source, name);
    const initFile = await diskFile(dir, name + ".INIT");
    const names = fs.readdirSync(dir);
    const reports = names.filter((n) => n.startsWith(name + ".X") && /\.X\d{4}$/.test(n));
    const files = [initFile];
    for (const r of reports) files.push(await diskFile(dir, r));
    if (name === "XM_FIX67_HIST26") {
      const other = await diskFile(dir, "2610SHM17_2_GRID.EGRID");
      await assert.rejects(openSliceGrid([...files, other]), /主文件名不同/);
    } else files.push(await diskFile(dir, name + ".EGRID"));
    const grid = await openSliceGrid(files);
    assert.deepEqual(grid.dims, [263, 221, 134]);
    assert.equal(grid.active, 1900597);
    assert.equal(grid.unit, 1);
    assert.equal(grid.verifiedMask, name === "XM_UGS_WG5");
    const refs = JSON.parse(fs.readFileSync(path.join(audit, name + "-states.json"), "utf8")).restart.frames;
    const planes = JSON.parse(fs.readFileSync(path.join(audit, "slices/index.json"), "utf8")).cases
      .find((c) => c.case === name).frames;
    assert.equal(grid.frames.length, name === "XM_FIX67_HIST26" ? 365 : 22);
    assert.equal(grid.frames.length, refs.length);
    let volumeChecks = 0, planeChecks = 0, kChecks = 0;
    for (const ref of refs) {
      const frame = grid.frames.find((r) => r.report === ref.report);
      assert.equal(frame.date, ref.date);
      // First, middle and final reports have complete independent I/J/K references.
      if (!ref.properties.PRESSURE.slices) continue;
      const index = await indexSliceReport(grid, frame);
      for (const field of ["PRESSURE", "SGAS", "SWAT", "SOIL"]) {
        const values = await readEcl(frame.file, index[field]);
        const prop = ref.properties[field];
        assert.equal(sha(new Float64Array(values)), prop.sha256);
        volumeChecks++;
        for (const [where, expected] of Object.entries(prop.slices)) {
          const plane = slicePlane(grid, values, "IJK".indexOf(where[0]), Number(where.slice(1)), field);
          assert.deepEqual([plane.height, plane.width, plane.active], [...expected.shape, expected.active]);
          assert.equal(sha(plane.data), expected.sha256, field + " " + where);
          planeChecks++;
        }
      }
    }
    for (const ref of planes) {
      const frame = grid.frames.find((r) => r.report === ref.report);
      const index = await indexSliceReport(grid, frame);
      for (const field of ["PRESSURE", "SGAS"]) {
        const values = await readEcl(frame.file, index[field]);
        const plane = slicePlane(grid, values, 2, 67, field);
        assert.equal(plane.active, 46750);
        assert.equal(plane.min, ref[field].min);
        assert.equal(plane.max, ref[field].max);
        assert.equal(sha(new Float32Array(plane.data)), ref[field].sha256);
        kChecks++;
      }
    }
    assert.equal(volumeChecks, 12);
    assert.equal(planeChecks, 84);
    assert.equal(kChecks, 10);
    console.log({ name, frames: grid.frames.length, volumeChecks, planeChecks, kChecks });
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--fixture") return browserFixture();
  globalThis.window = { QwenPaw: { host: { React: hostModule("react") } } };
  const source = 'export * from "./eclRecords.js";export * from "./SimulationSlices.jsx";';
  const api = await import("data:text/javascript;base64," + Buffer.from(bundle(source)).toString("base64"));
  await synthetic(api);
  if (args.length) {
    assert.ok(args.length === 3 && args[0] === "--snapshot", "expected --snapshot <dir> <audit>");
    await snapshot(api, args[1], args[2]);
  }
}
main().catch((e) => {
  console.error(e.stack.replace(/data:text\/javascript;base64,[^:)\s]+/g, "slices"));
  process.exitCode = 1;
});
