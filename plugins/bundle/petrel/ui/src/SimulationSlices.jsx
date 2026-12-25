import { readEcl, scanEcl } from "./eclRecords.js";
import css from "./SimulationSlices.css";

const React = window.QwenPaw.host.React;
const { useState, useEffect, useMemo, useRef } = React;
const fields = {
  PRESSURE: "压力",
  SGAS: "气相饱和度",
  SWAT: "水相饱和度",
  SOIL: "油相饱和度",
};
const units = { 1: ["METRIC", "bar"], 2: ["FIELD", "psi"], 3: ["LAB", "atm"] };
const axes = ["I", "J", "K"];
const corners = [[1, 2], [0, 2], [0, 1]];
const headerKeys = ["INTEHEAD", "LGR", "ENDLGR", "LGRHEADI"];
const real = ["REAL", "DOUB"];
const reportName = (frame) => "X" + String(frame.report).padStart(4, "0");
const clip = (n, min, max) => Math.max(min, Math.min(max, n));
const number = (n) => n.toLocaleString("zh-CN");
const format = (n) => Number.isFinite(n) ? String(+n.toPrecision(7)) : "无有效值";

function fail(file, message) {
  throw new Error(file.name + " · " + message);
}

function one(file, records, key, types, length) {
  const matches = records.filter((r) => r.keyword === key);
  if (matches.length !== 1) fail(file, key + " 缺失或重复，仅支持单主网格");
  const record = matches[0];
  if (!types.includes(record.type) || (length != null && record.count !== length)) {
    fail(file, key + " 类型或长度不符，读到 " + record.type + " × " + record.count);
  }
  return record;
}

async function header(file, records, signal, key = "INTEHEAD") {
  if (records.some((r) => headerKeys.slice(1).includes(r.keyword))) {
    fail(file, "暂不支持局部加密网格");
  }
  const record = one(file, records, key, ["INTE"]);
  if (record.count > 4096 || record.count < (key === "INTEHEAD" ? 67 : 4)) {
    fail(file, key + " 长度异常");
  }
  return readEcl(file, record, { signal });
}

function dateOf(file, head) {
  const [day, month, year] = head.subarray(64, 67);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1000 || year > 9999 || date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day || date.getUTCFullYear() !== year) fail(file, "INTEHEAD 报告日期无效");
  return date.toISOString().slice(0, 10);
}

function matchHeader(grid, file, head) {
  if (grid.dims.some((n, i) => n !== head[i + 8]) || head[11] !== grid.active) {
    fail(file, "维度或活动格数与 INIT 不一致");
  }
  if (head[2] !== grid.unit) fail(file, "单位制与 INIT 不一致");
  return dateOf(file, head);
}

function groupFiles(list) {
  const files = Array.from(list);
  if (!files.length || files.length > 514) throw new Error("请选择一组文件，最多 512 个 X 报告");
  const init = files.find((f) => /\.INIT$/i.test(f.name));
  if (!init) throw new Error("缺少 .INIT，请连同报告一起选择");
  const stem = init.name.slice(0, -5);
  const frames = [];
  const seen = new Set();
  let egrid, size = 0;
  for (const file of files) {
    const match = /^(.+)\.(INIT|EGRID|X\d{4})$/i.exec(file.name);
    if (!match) fail(file, "仅支持 .INIT、.EGRID 与 .X 四位报告，例如 .X0001");
    if (match[1].toUpperCase() !== stem.toUpperCase()) {
      fail(file, "与 " + init.name + " 主文件名不同，请重选同名文件，勿混用其他网格");
    }
    const ext = match[2].toUpperCase();
    if (seen.has(ext)) fail(file, "文件或报告号重复");
    seen.add(ext);
    if (ext === "EGRID") egrid = file;
    else if (ext !== "INIT") frames.push({ file, report: Number(ext.slice(1)) });
    size += file.size;
  }
  if (!frames.length || frames.length > 512 || size > 32 * 1024 ** 3) {
    throw new Error("请同时选择 1–512 个同名 .Xnnnn 报告，整组不超过 32 GiB");
  }
  frames.sort((a, b) => a.report - b.report);
  return { init, egrid, frames, stem };
}

async function verifyEgrid(file, grid, signal) {
  const records = await scanEcl(file, {
    signal, keywords: [...headerKeys, "GRIDHEAD", "ACTNUM", "COORD", "ZCORN"],
  });
  const head = await header(file, records, signal, "GRIDHEAD");
  if (grid.dims.some((d, i) => head[i + 1] !== d)) fail(file, "GRIDHEAD 维度与 INIT 不一致");
  const [nx, ny] = grid.dims;
  const lengths = { COORD: 6 * (nx + 1) * (ny + 1), ZCORN: 8 * grid.total };
  for (const key of Object.keys(lengths)) {
    if (records.some((r) => r.keyword === key)) one(file, records, key, real, lengths[key]);
  }
  const mask = await readEcl(file, one(file, records, "ACTNUM", ["INTE"], grid.total), { signal });
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== Number(grid.rank[i] !== 0)) {
      fail(file, "ACTNUM 与 INIT 的 PORV 正值分布不符，逻辑格序号 " + (i + 1));
    }
  }
}

// Only rank the global I-fastest cell order. No world-coordinate interpretation,
// interpolation, phase synthesis or fallback across mismatched files.
export async function openSliceGrid(files, { signal, progress = () => {} } = {}) {
  const { init, egrid, frames, stem } = groupFiles(files);
  progress("校验 INIT 与活动格顺序");
  const records = await scanEcl(init, { signal, keywords: [...headerKeys, "PORV", "DEPTH"] });
  const head = await header(init, records, signal);
  const dims = Array.from(head.slice(8, 11));
  const total = dims[0] * dims[1] * dims[2], active = head[11], unit = head[2];
  if (dims.some((d) => d < 1 || d > 8192 || total / d > 4000000) ||
      total > 12000000 || active < 1 || active > total) {
    fail(init, "网格尺寸或活动格异常，仅支持单轴 ≤ 8192、单面 ≤ 400 万格、全网 ≤ 1200 万格");
  }
  if (!units[unit]) fail(init, "无法核实单位制代码 " + unit);
  const rank = new Int32Array(total);
  const porv = await readEcl(init, one(init, records, "PORV", real, total), { signal });
  let count = 0;
  for (let i = 0; i < total; i++) {
    const v = porv[i];
    if (!Number.isFinite(v) || v < 0) fail(init, "PORV 含非有限数或负值，无法建立活动格顺序");
    if (v > 0) rank[i] = ++count;
  }
  if (count !== active) fail(init, "PORV 正值数 " + count + " 与 INTEHEAD 活动格数 " + active + " 不符");
  const depth = await readEcl(init, one(init, records, "DEPTH", real, active), { signal });
  if (!depth.every(Number.isFinite)) fail(init, "DEPTH 有无效深度，无法核实活动格");
  const grid = { stem, dims, active, total, unit, rank, frames, verifiedMask: !!egrid };
  if (egrid) {
    progress("逐格比对 EGRID 的 ACTNUM 与 INIT 的 PORV");
    await verifyEgrid(egrid, grid, signal);
  }
  let previous = dateOf(init, head);
  for (const [i, frame] of frames.entries()) {
    if (i % 8 === 0) progress("核对报告头 " + (i + 1) + " / " + frames.length);
    const headers = await scanEcl(frame.file, { signal, keywords: headerKeys, stopAfter: "INTEHEAD" });
    frame.date = matchHeader(grid, frame.file, await header(frame.file, headers, signal));
    if (frame.date < previous) fail(frame.file, "报告日期早于 INIT 或前一报告");
    previous = frame.date;
  }
  return grid;
}

export async function indexSliceReport(grid, frame, signal) {
  const file = frame.file;
  const records = await scanEcl(file, {
    signal, keywords: [...headerKeys, "SEQNUM", ...Object.keys(fields)],
  });
  const date = matchHeader(grid, file, await header(file, records, signal));
  if (date !== frame.date) fail(file, "报告日期已变化，请重新选择");
  if (records.some((r) => r.keyword === "SEQNUM")) {
    const seq = await readEcl(file, one(file, records, "SEQNUM", ["INTE"], 1), { signal });
    if (seq[0] !== frame.report) fail(file, "SEQNUM 与文件名报告号不符");
  }
  const index = {};
  for (const key of Object.keys(fields)) {
    if (records.some((r) => r.keyword === key)) index[key] = one(file, records, key, real, grid.active);
  }
  if (!Object.keys(index).length) fail(file, "没有可读取的 PRESSURE、SGAS、SWAT 或 SOIL");
  return index;
}

function cellIndex(dims, axis, layer, col, row) {
  if (axis === 0) return layer - 1 + dims[0] * (col + dims[1] * row);
  if (axis === 1) return col + dims[0] * (layer - 1 + dims[1] * row);
  return col + dims[0] * (row + dims[1] * (layer - 1));
}

export function slicePlane(grid, values, axis, layer, field) {
  if (!Number.isInteger(axis) || !corners[axis] || !Number.isInteger(layer) ||
      layer < 1 || layer > grid.dims[axis] || values.length !== grid.active) {
    throw new Error("切片位置或数据长度超出范围");
  }
  const [x, y] = corners[axis];
  const width = grid.dims[x], height = grid.dims[y];
  const data = new Float64Array(width * height);
  let min = Infinity, max = -Infinity, active = 0, invalid = 0, unusual = 0;
  for (let i = 0; i < data.length; i++) {
    const rank = grid.rank[cellIndex(grid.dims, axis, layer, i % width, Math.floor(i / width))];
    const value = rank ? values[rank - 1] : NaN;
    data[i] = value;
    if (!rank) continue;
    active++;
    if (!Number.isFinite(value)) { invalid++; continue; }
    if (field === "PRESSURE" ? value <= 0 : value < 0 || value > 1) unusual++;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { width, height, data, active, invalid, unusual, min, max };
}

const colors = [[62, 35, 114], [48, 95, 160], [25, 151, 157], [124, 203, 122], [255, 225, 84]];
const gradient = "linear-gradient(90deg," + colors.map((v) => "rgb(" + v.join(",") + ")").join(",") + ")";
const palette = Array.from({ length: 257 }, (_, n) => {
  const segment = Math.min(3, Math.floor(n / 64));
  const t = n / 64 - segment;
  return colors[segment].map((v, i) => Math.round(v + t * (colors[segment + 1][i] - v)));
});

function SliceMap({ grid, plane, axis, layer, unit, field, cursor, setCursor }) {
  const canvas = useRef(null);
  const { pointer, pinned } = cursor;
  const [x, y] = corners[axis];
  const { width, height, min, max, active, invalid, unusual } = plane;
  const hasData = active > invalid;
  useEffect(() => {
    const ctx = canvas.current.getContext("2d");
    const image = ctx.createImageData(width, height);
    for (let i = 0; i < plane.data.length; i++) {
      const value = plane.data[i];
      if (!Number.isFinite(value)) continue;
      const scale = min === max ? 128 : Math.round(256 * (value - min) / (max - min));
      const rgb = palette[clip(scale, 0, 256)];
      image.data[4 * i] = rgb[0];
      image.data[4 * i + 1] = rgb[1];
      image.data[4 * i + 2] = rgb[2];
      image.data[4 * i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, [plane]);

  function locate(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    return [
      clip(Math.floor((event.clientX - rect.left) * width / rect.width), 0, width - 1),
      clip(Math.floor((event.clientY - rect.top) * height / rect.height), 0, height - 1),
    ];
  }
  const selected = pointer || [Math.floor(width / 2), Math.floor(height / 2)];
  const ijk = [];
  ijk[axis] = layer;
  ijk[x] = selected[0] + 1;
  ijk[y] = selected[1] + 1;
  const rank = grid.rank[cellIndex(grid.dims, axis, layer, ...selected)];
  const value = plane.data[selected[1] * width + selected[0]];
  const pointLabel = !rank ? "非活动格" : !Number.isFinite(value) ? "无有效值" : String(value) + " " + unit;
  function keyDown(e) {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (direction) {
      e.preventDefault();
      setCursor({ pinned: true, pointer: [
        clip(selected[0] + direction[0], 0, width - 1), clip(selected[1] + direction[1], 0, height - 1),
      ] });
    } else if (e.key === "Escape") setCursor({ pointer, pinned: false });
  }
  return (
    <div className="pt-slice-results">
      <div className="pt-slice-plot">
        <div className="pt-slice-orient">
          <span>{axes[x]} 1 → {width}</span><span>{axes[y]} 1 ↓ {height}</span>
        </div>
        <div className="pt-slice-raster" style={{ aspectRatio: width + "/" + height,
          maxWidth: "max(110px, " + (54 * width / height) + "vh)" }}>
          <canvas ref={canvas} width={width} height={height} tabIndex={0}
            aria-label={fields[field] + "，" + axes[axis] + " " + layer + "，用方向键检查相邻格"}
            onPointerMove={(e) => {
              if (pinned || e.pointerType === "touch") return;
              const point = locate(e);
              if (point[0] !== pointer?.[0] || point[1] !== pointer?.[1]) setCursor({ pointer: point, pinned: false });
            }}
            onClick={(e) => {
              const point = locate(e);
              setCursor({ pointer: point, pinned: !(pinned && selected[0] === point[0] && selected[1] === point[1]) });
            }}
            onKeyDown={keyDown}
          />
          {pointer && <i className="pt-slice-cross" style={{
            left: (selected[0] + 0.5) * 100 / width + "%",
            top: (selected[1] + 0.5) * 100 / height + "%",
          }} />}
          {!hasData && <div className="pt-slice-empty">{active ? "本层没有有限值" : "本层没有活动格"}，请切换位置</div>}
        </div>
      </div>
      <div className="pt-slice-info">
        <div>
          <div className="pt-slice-caption">本层色标 · {unit}</div>
          {hasData ? <>
            <div className="pt-slice-gradient" style={{ background: max === min ? "rgb(" + palette[128].join(",") + ")" : gradient }} />
            <div className="pt-slice-ticks">
              <span title={String(min)}>{format(min)}</span>
              {max === min ? <span>恒定值</span> : <span title={String(max)}>{format(max)}</span>}
            </div>
          </> : <div>无有效范围</div>}
          <div className="pt-slice-fine">各层独立按实际范围着色，底纹为非活动格或无效值。</div>
        </div>
        <div className="pt-slice-status">
          <span>本层活动格</span><strong>{number(active)} / {number(width * height)}</strong>
          <span>全网活动格</span><strong>{number(grid.active)} / {number(grid.total)}</strong>
        </div>
        <div className="pt-slice-point">
          <div className="pt-slice-caption">{pinned ? "已固定" : "格点读数"} · I {ijk[0]}　J {ijk[1]}　K {ijk[2]}</div>
          <output>{pointLabel}</output>
          <div className="pt-slice-fine">悬停查看，点按固定后可跨报告对比。方向键逐格移动，再点同格或按 Esc 解锁。</div>
        </div>
        {(invalid > 0 || unusual > 0) && <div className="pt-slice-alert" role="status">
          本层 {invalid} 格无有效值，{unusual} 格{field === "PRESSURE" ? "压力非正" : "饱和度超出 0–1"}，保留原读数。
        </div>}
      </div>
    </div>
  );
}

function LayerPicker({ axis, layer, max, onChange }) {
  const [draft, setDraft] = useState(String(layer));
  useEffect(() => setDraft(String(layer)), [layer, axis]);
  return (
    <div className="pt-slice-layer">
      <input type="range" min="1" max={max} step="1" value={layer}
        aria-label="切片位置" onChange={(e) => onChange(Number(e.target.value))} />
      <input type="number" min="1" max={max} step="1" value={draft}
        aria-label={axes[axis] + " 层号"}
        onChange={(e) => {
          const value = e.target.value;
          setDraft(value);
          if (/^\d+$/.test(value) && +value >= 1 && +value <= max) onChange(+value);
        }}
        onBlur={() => setDraft(String(layer))}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      />
      <span>/ {max}</span>
    </div>
  );
}

function SliceViewer({ grid }) {
  const [frameIndex, setFrameIndex] = useState(0);
  const [field, setField] = useState("");
  const [axis, setAxis] = useState(2);
  const [cursors, setCursors] = useState({});
  const [layers, setLayers] = useState(() => grid.dims.map((d) => Math.ceil(d / 2)));
  const [result, setResult] = useState(null);
  const currentIndex = useRef(null);
  const firstField = useRef("");
  const frame = grid.frames[frameIndex], layer = layers[axis];
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    setResult(null);
    async function load() {
      if (currentIndex.current?.frame !== frame) {
        const index = await indexSliceReport(grid, frame, signal);
        if (signal.aborted) return;
        currentIndex.current = { frame, index };
      }
      const index = currentIndex.current.index;
      if (!firstField.current) firstField.current = Object.keys(index)[0];
      const key = field || firstField.current;
      if (!index[key]) fail(frame.file, "未输出 " + key + "，请选择其他动态场或报告");
      const values = await readEcl(frame.file, index[key], { signal });
      if (!signal.aborted) setResult({ frame, field, key, values });
    }
    load().catch((e) => {
      if (!signal.aborted) setResult({ frame, field, error: e.message });
    });
    return () => controller.abort();
  }, [grid, frame, field]);
  const loaded = result?.frame === frame && result.field === field ? result : null;
  const plane = useMemo(() => loaded?.values
    ? slicePlane(grid, loaded.values, axis, layer, loaded.key) : null, [grid, loaded, axis, layer]);
  const available = currentIndex.current?.frame === frame ? currentIndex.current.index : null;
  const selected = loaded?.key || field || firstField.current;
  return (
    <>
      <div className="pt-slice-model">
        <strong>{grid.stem}</strong>
        <span>{grid.dims.join(" × ")} · {units[grid.unit][0]}</span>
        <span>{grid.frames.length} 份报告</span>
      </div>
      <div className={grid.verifiedMask ? "pt-slice-fine" : "pt-slice-caution"}>
        {grid.verifiedMask
          ? "同名 EGRID 的 ACTNUM 已与 INIT 的 PORV 正值逐格核对。"
          : "未选 EGRID。按 INIT 的 PORV > 0 推算活动格，仅核对 INTEHEAD 数量和 DEPTH 长度、有限性，未经 ACTNUM 逐格验证。"}
        仅显示一基逻辑网格，I 最快，不表示真实空间距离或方位。
      </div>
      <div className="pt-slice-controls">
        <label>报告与日期
          <select value={frameIndex} onChange={(e) => setFrameIndex(Number(e.target.value))}>
            {grid.frames.map((item, i) => <option key={item.report} value={i}>{reportName(item)} · {item.date}</option>)}
          </select>
        </label>
        <label>动态场
          <select value={selected} onChange={(e) => setField(e.target.value)}>
            {!selected && <option value="">读取中</option>}
            {Object.entries(fields).map(([key, label]) =>
              <option key={key} value={key} disabled={!!available && !available[key]}>{label} · {key}</option>)}
          </select>
        </label>
        <div className="pt-slice-axis">
          <span>切片方向</span>
          <div role="group" aria-label="切片方向">
            {axes.map((name, i) => <button key={name} type="button" aria-pressed={axis === i}
              onClick={() => setAxis(i)}>{name}</button>)}
          </div>
        </div>
        <div className="pt-slice-position">
          <span>{axes[axis]} 层号</span>
          <LayerPicker layer={layer} max={grid.dims[axis]} axis={axis}
            onChange={(n) => setLayers(layers.map((v, i) => i === axis ? n : v))} />
        </div>
      </div>
      {loaded?.error && <div role="alert" className="pt-slice-alert">{loaded.error}。可切换报告或重新选择文件。</div>}
      {!loaded && <div role="status" className="pt-slice-busy">正在核验并读取 {frame.file.name} …</div>}
      {plane && <SliceMap key={axis} grid={grid} plane={plane} axis={axis} layer={layer}
        cursor={cursors[axis] || {}} setCursor={(cursor) => setCursors({ ...cursors, [axis]: cursor })}
        field={selected} unit={selected === "PRESSURE" ? units[grid.unit][1] : "小数（无量纲）"} />}
    </>
  );
}

export function SimulationSlices({ active }) {
  const input = useRef(null);
  const pending = useRef(null);
  const [grid, setGrid] = useState(null);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  useEffect(() => () => pending.current?.abort(), []);
  function clear() {
    pending.current?.abort();
    setGrid(null);
    setError("");
    setProgress("");
  }
  async function choose(e) {
    const files = Array.from(e.target.files);
    e.target.value = "";
    if (!files.length) return;
    clear();
    pending.current = new AbortController();
    const signal = pending.current.signal;
    try {
      const data = await openSliceGrid(files, { signal, progress: (text) => {
        if (!signal.aborted) setProgress(text);
      } });
      if (!signal.aborted) setGrid(data);
    } catch (err) {
      if (!signal.aborted) setError(err.message);
    } finally {
      if (!signal.aborted) setProgress("");
    }
  }
  return (
    <section className="pt-slice" hidden={!active} aria-label="动态场切片">
      <style>{css}</style>
      <div className="pt-slice-top">
        <div><strong>动态场切片</strong><div className="pt-slice-fine">浏览器本机只读，不上传，不写入 Petrel。</div></div>
        <div className="pt-slice-buttons">
          <input type="file" ref={input} hidden multiple aria-label="选择 ECL 动态场文件" onChange={choose} />
          {(grid || progress) && <button type="button" onClick={clear}>{progress ? "取消读取" : "清空"}</button>}
          <button type="button" className="pt-slice-pick" onClick={() => input.current.click()}>
            {grid || error || progress ? "重新选择文件" : "选择本地文件"}
          </button>
        </div>
      </div>
      {error && <div className="pt-slice-alert" role="alert">{error}。请核对算例名、文件完整性和报告号后重新选择。</div>}
      {progress && <div className="pt-slice-busy" role="status">{progress} …</div>}
      {grid ? <SliceViewer grid={grid} /> : !progress && (
        <div className="pt-slice-guide">
          <strong>一次多选同一算例的文件</strong>
          <dl>
            <dt>.INIT</dt><dd>必选一份，读取网格尺寸、单位制、孔隙体积和深度。</dd>
            <dt>.EGRID</dt><dd>建议同时选择同名网格，逐格核对活动标记。缺少时仅按 PORV 正值推算。</dd>
            <dt>.X0000 …</dt><dd>必选一份或多份四位报告，读取压力及已输出的气、水、油相饱和度。</dd>
          </dl>
          <div className="pt-slice-fine">例如 CASE.INIT、CASE.EGRID、CASE.X0001。仅支持大端非格式化 ECL 主网格，最多 512 份报告、整组 32 GiB。先核对全部报告头，切换报告时再读取对应数据。</div>
        </div>
      )}
    </section>
  );
}
