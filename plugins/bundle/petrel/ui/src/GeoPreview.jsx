import { GeoVolume } from "./GeoVolume.jsx";
const React = window.QwenPaw.host.React;
const { useState, useEffect, useMemo, useRef } = React;

const css = `
.gp-view{border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);padding:14px;min-width:0;font-size:13px;container-type:inline-size}
.gp-view .gp-line{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;justify-content:space-between}
.gp-view .gp-head{font-size:15px;font-weight:600}
.gp-view .gp-muted,.gp-view small{font-size:12px;color:var(--muted)}
.gp-view button,.gp-view select{padding:4px 8px;font-size:12px}
.gp-view .gp-tabs,.gp-view .gp-overlays,.gp-view .gp-legend{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.gp-tabs{padding:3px;background:var(--bg);border-radius:8px;margin:9px 0}
.gp-tabs button{flex:1}
.gp-tabs button{min-width:70px}
.gp-tabs button[aria-pressed=true]{background:var(--card);color:var(--accent);box-shadow:0 1px 4px #23313212;font-weight:600}
.gp-view .gp-overlays button{color:var(--muted)}
.gp-view .gp-overlays button[aria-pressed=true]{color:var(--ink);background:var(--bg)}
.gp-overlays i,.gp-legend i{display:inline-block;height:9px;width:9px;border-radius:2px;vertical-align:middle}
.gp-overlays button:not([aria-pressed=true]) i{background:transparent!important;border:1px solid var(--muted)}
.gp-view .gp-canvas{display:block;width:100%;height:auto;background:#f4f8fa;border:1px solid #dbe6e9;border-radius:9px;margin:9px 0;cursor:crosshair}
.gp-view .gp-canvas:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.gp-legend{font-size:12px;color:var(--muted);justify-content:center}
.gp-legend span{display:inline-flex;gap:4px;align-items:center}
.gp-legend .gp-gradient{width:36%;height:9px;border-radius:6px;margin:0 4px}
.gp-view .gp-index{display:flex;gap:6px;align-items:center;font-variant-numeric:tabular-nums;font-size:12px;white-space:nowrap}
.gp-view .gp-index button{padding:2px 7px;color:var(--accent);border:1px solid var(--line)}
.gp-view .gp-index b{min-width:50px;text-align:center}
.gp-view .gp-index input{width:clamp(65px,16cqw,115px);padding:0;accent-color:var(--accent);cursor:pointer}
.gp-view .gp-readout{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;padding:9px 10px;background:var(--bg);border-radius:9px;margin:10px 0}
.gp-readout div{min-width:0;overflow-wrap:anywhere}
.gp-readout div:first-child{grid-column:1/-1;font-size:12px;font-weight:600;color:var(--accent)}
.gp-readout span{display:block;color:var(--muted);font-size:11px}
.gp-readout b{font-size:14px;font-variant-numeric:tabular-nums}
.gp-view .gp-help{margin:7px 0 0;font-size:12px;color:var(--muted)}
.gp-view .gp-sect-head{padding-top:8px;border-top:1px solid var(--line);margin-top:12px}
@container(max-width:420px){.gp-view .gp-readout{grid-template-columns:repeat(2,minmax(0,1fr))}.gp-view .gp-tabs button{padding:4px}.gp-view .gp-line{gap:5px}}
`;

const palettes = {
  top: ["#f9e793", "#72c5b0", "#2786a4", "#31558b", "#35285e"],
  thickness: ["#fff2bc", "#efbc66", "#df773d", "#ae4048", "#61264e"],
  poro: ["#34265e", "#385f95", "#27968d", "#80c86b", "#f5e86e"],
  lith: [
    "#297c91",
    "#e9bd5a",
    "#b56351",
    "#9c7bb6",
    "#5c986c",
    "#df8751",
    "#5571b2",
    "#B14576",
    "#91abaa",
    "#69513e",
  ],
};
const labels = {
  top: "顶面深度",
  thickness: "总厚度",
  poro: "孔隙度",
  lith: "岩性代码",
  poroWells: "孔隙度井数",
  lithWells: "岩性井数",
};
const wellColor = ["#b33e43", "#e18c40", "#d5c481", "#137d73"];
const countField = (key) => key === "poroWells" || key === "lithWells";
const layers = {
  wells: ["井口", "#142a40"],
  faults: ["断层", "#c32d42"],
  boundary: ["边界", "#0a564a"],
};
const number = (v, p = 2) => (Number.isFinite(v) ? String(+v.toFixed(p)) : "—");
const clamp = (v, n) => Math.min(n - 1, Math.max(0, v));
const W = 660,
  H = 352,
  S = 190;
const center = (axis, i) => (axis[i - 1] + axis[i]) / 2;
const pick = (n, axis) =>
  axis.reduce(
    (best, x, i) => (Math.abs(x - n) < Math.abs(axis[best] - n) ? i : best),
    0,
  );
const edges = (values, a, b) => [
  a,
  ...values.slice(1).map((v, k) => (v + values[k]) / 2),
  b,
];
const interval = (d, k) => d.k_offsets.findIndex((offset) => offset > k) - 1;

function colorScale(values, field) {
  if (countField(field)) {
    return {
      field,
      codes: [0, 1, 2, 3],
      color: (v) => Number.isFinite(v) ? wellColor[Math.min(v, 3)] : null,
    };
  }
  const palette = palettes[field];
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return { field, empty: true, color: () => null };
  if (field === "lith") {
    const codes = Array.from(new Set(finite)).sort((a, b) => a - b);
    const colors = new Map(
      codes.map((v, i) => [
        v,
        palette[i] || "hsl(" + ((i * 137.5) % 360) + " 44% 50%)",
      ]),
    );
    return { field, codes, color: (v) => colors.get(v) };
  }
  const min = Math.min(...finite),
    max = Math.max(...finite);
  const rgb = palette.map((hex) =>
    hex
      .slice(1)
      .match(/../g)
      .map((n) => parseInt(n, 16)),
  );
  const color = (v) => {
    if (!Number.isFinite(v)) return null;
    const u =
      (min === max ? 0.5 : (v - min) / (max - min)) * (palette.length - 1);
    const i = Math.min(Math.floor(u), palette.length - 2);
    const mix = rgb[i].map((a, k) =>
      Math.round(a + (u - i) * (rgb[i + 1][k] - a)),
    );
    return "rgb(" + mix.join(",") + ")";
  };
  return { field, min, max, color };
}

function model(d, coverage) {
  const nx = d.i.length,
    ny = d.j.length,
    n = nx * ny;
  const x = d.i.map((i) => center(d.x, i)),
    y = d.j.map((j) => center(d.y, j));
  const x0 = d.x[0],
    y0 = d.y[0],
    x1 = d.x[d.nx],
    y1 = d.y[d.ny];
  const scale = Math.min((W - 102) / (x1 - x0), (H - 46) / (y1 - y0));
  const X = (v) => W / 2 + 28 + (v - (x0 + x1) / 2) * scale;
  const Y = (v) => (H - 18) / 2 - (v - (y0 + y1) / 2) * scale;
  const px = x.map(X),
    py = y.map(Y);
  const xs = edges(px, X(x0), X(x1)),
    ys = edges(py, Y(y0), Y(y1));
  const values = {
    top: d.depth_m.slice(0, n),
    poro: d.porosity_pct,
    lith: d.lithology,
    thickness: d.depth_m
      .slice(0, n)
      .map((v, p) => (v == null ? null : d.depth_m[d.nz * n + p] - v)),
  };
  const support = coverage?.map;
  if (support && coverage.active_cells === d.active_count &&
      [d.i, d.j].every((axis, idx) => {
        const other = idx ? support.j : support.i;
        return axis.length === other?.length && axis.every((v, i) => v === other[i]);
      }) &&
      [support.poro, support.lith].every((counts) =>
        counts?.length === n * d.nz && counts.every((v, i) =>
          d.porosity_pct[i] == null ? v === null : Number.isInteger(v) && v >= 0
        ))) {
    values.poroWells = support.poro;
    values.lithWells = support.lith;
  }
  const scales = Object.fromEntries(
    Object.entries(values).map(([key, vs]) => [key, colorScale(vs, key)]),
  );
  const wells = d.wells.map(([a, b, name]) => [X(a), Y(b), name]);
  const midX = (x0 + x1) / 2,
    midY = (y0 + y1) / 2;
  let distance = Infinity,
    initial;
  d.porosity_pct.forEach((v, p) => {
    if (v == null) return;
    const i = p % nx,
      j = Math.floor(p / nx) % ny;
    const dist = Math.hypot(x[i] - midX, y[j] - midY);
    if (dist < distance) {
      distance = dist;
      initial = { i, j, k: Math.floor(p / n) };
    }
  });
  const sx = x.map((v) => 74 + ((v - x0) / (x1 - x0)) * (W - 94));
  return {
    d,
    nx,
    ny,
    n,
    x,
    y,
    x0,
    y0,
    x1,
    y1,
    px,
    py,
    xs,
    ys,
    X,
    Y,
    sx,
    se: edges(sx, 74, W - 20),
    values,
    scales,
    wells,
    initial,
  };
}

function paint(canvas, height) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, W, height);
  ctx.lineJoin = "round";
  ctx.font = "13px Segoe UI, sans-serif";
  ctx.fillStyle = "#385266";
  return ctx;
}
function line(ctx, points, color, width) {
  if (points.length < 2) return;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function marker(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "white";
  ctx.lineWidth = 1.3;
  ctx.stroke();
}
function drawMap(canvas, m, field, cell, visible) {
  const { d, px, py, xs, ys, nx, ny, n, X, Y, x0, x1, y0, y1, values, scales } =
    m;
  const ctx = paint(canvas, H);
  const start = field === "top" || field === "thickness" ? 0 : n * cell.k;
  ctx.fillStyle = "#e1e9ed";
  ctx.fillRect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1));
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const color = scales[field].color(values[field][start + j * nx + i]);
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(
          xs[i],
          ys[j + 1],
          xs[i + 1] - xs[i] + 0.25,
          ys[j] - ys[j + 1] + 0.25,
        );
      }
    }
  ctx.save();
  ctx.beginPath();
  ctx.rect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1));
  ctx.clip();
  function trace(points, color, width) {
    const screen = points.map(([x, y]) => [X(x), Y(y)]);
    line(ctx, screen, "#ffffffc9", width + 1.8);
    line(ctx, screen, color, width);
  }
  if (visible.boundary) trace(d.boundary, layers.boundary[1], 2);
  if (visible.faults) {
    const band = interval(d, cell.k);
    d.faults
      .slice(d.fault_offsets[band], d.fault_offsets[band + 1])
      .forEach((segment) => trace(segment, layers.faults[1], 1.9));
  }
  if (visible.wells)
    m.wells.forEach(([x, y]) => marker(ctx, x, y, 2.5, layers.wells[1]));
  const cy = py[cell.j],
    cx = px[cell.i];
  line(
    ctx,
    [
      [xs[0], cy],
      [xs[nx], cy],
    ],
    "#fff",
    3,
  );
  ctx.setLineDash([7, 4]);
  line(
    ctx,
    [
      [xs[0], cy],
      [xs[nx], cy],
    ],
    "#162a45",
    1.6,
  );
  ctx.setLineDash([]);
  marker(ctx, cx, cy, 5, "#0c1f38");
  ctx.restore();
  const compact = canvas.clientWidth < 470;
  if (compact) ctx.font = "21px Segoe UI, sans-serif";
  ctx.fillStyle = "#445c69";
  ctx.textAlign = "right";
  ctx.fillText(number(y1, 0), xs[0] - 6, ys[ny] + 11, xs[0] - 8);
  ctx.fillText(number(y0, 0), xs[0] - 6, ys[0], xs[0] - 8);
  ctx.fillText("Y ↑", xs[0] - 6, (ys[0] + ys[ny]) / 2);
  ctx.textAlign = "left";
  ctx.fillText(number(x0, 0), xs[0], ys[0] + 19);
  ctx.textAlign = "right";
  ctx.fillText(number(x1, 0), xs[nx], ys[0] + 19);
  if (xs[nx] - xs[0] > 215) {
    ctx.textAlign = "center";
    ctx.fillText("X →  (m)", (xs[0] + xs[nx]) / 2, ys[0] + 19);
  }
}

function section(m, j) {
  const { n, nx, d } = m;
  const levels = Array.from({ length: d.nz + 1 }, (_, k) =>
    d.depth_m.slice(k * n + j * nx, k * n + j * nx + nx),
  );
  const finite = levels.flat().filter(Number.isFinite);
  if (!finite.length) return null;
  const min = Math.min(...finite),
    max = Math.max(...finite);
  const Y = (z) => 12 + ((z - min) / (max - min)) * (S - 44);
  return { min, max, Y, levels };
}
function drawSection(canvas, m, section, field, cell) {
  const ctx = paint(canvas, S);
  if (!section) {
    ctx.fillText("这一行没有有效网格柱", 80, 90);
    return;
  }
  const { d, nx, n, se, values, scales } = m;
  const { min, max, Y, levels } = section;
  const compact = canvas.clientWidth < 470;
  if (compact) ctx.font = "21px Segoe UI, sans-serif";
  for (let f = 0; f <= 4; f++) {
    const z = min + ((max - min) * f) / 4;
    ctx.textAlign = "right";
    ctx.fillText(number(z, compact ? 0 : 1), 68, Y(z) + 6, 65);
    line(
      ctx,
      [
        [74, Y(z)],
        [W - 20, Y(z)],
      ],
      "#cad8df",
      0.7,
    );
  }
  for (let i = 0; i < nx; i++) {
    if (levels[0][i] == null) continue;
    for (let k = 0; k < d.nz; k++) {
      const y = Y(levels[k][i]),
        height = Y(levels[k + 1][i]) - y,
        w = se[i + 1] - se[i];
      const v = values[field][k * n + cell.j * nx + i];
      ctx.fillStyle = scales[field].color(v) || "#d9e2e7";
      ctx.fillRect(se[i], y, w + 0.15, height + 0.1);
      if (k > 0 && d.k_offsets.includes(k))
        line(
          ctx,
          [
            [se[i], y],
            [se[i + 1], y],
          ],
          "#233144",
          1.3,
        );
      if (k === cell.k) {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 0.9;
        ctx.strokeRect(se[i], y, w, height);
      }
    }
  }
  const i = cell.i,
    k = cell.k;
  if (levels[k][i] != null) {
    ctx.strokeStyle = "#102d45";
    ctx.lineWidth = 2;
    ctx.strokeRect(
      se[i],
      Y(levels[k][i]),
      se[i + 1] - se[i],
      Y(levels[k + 1][i]) - Y(levels[k][i]),
    );
  }
  ctx.fillStyle = "#445c69";
  ctx.textAlign = "left";
  ctx.fillText(number(m.x0, 0), 74, S - 10);
  ctx.textAlign = "right";
  ctx.fillText(number(m.x1, 0), W - 20, S - 10);
  ctx.textAlign = "center";
  ctx.fillText("X →  (m)", W / 2, S - 10);
}
function Legend({ scale }) {
  const { field, codes, min, max } = scale;
  const unit = field === "poro" ? "%" : " m";
  if (scale.empty) return <div className="gp-legend">当前属性没有有效数值</div>;
  return (
    <div className="gp-legend">
      {codes ? (
        <>
          {codes.slice(0, 16).map((c) => (
            <span key={c}>
              <i style={{ background: scale.color(c) }} />
              {countField(field) ? (c === 3 ? "≥ 3 口" : c + " 口") : c}
            </span>
          ))}
          {codes.length > 16 && (
            <span>共 {codes.length} 类，指向单元查看代码</span>
          )}
        </>
      ) : (
        <>
          <span>
            {number(min)}
            {unit}
          </span>
          <span
            className="gp-gradient"
            style={{
              background:
                min === max
                  ? scale.color(min)
                  : "linear-gradient(90deg," + palettes[field].join(",") + ")",
            }}
          />
          <span>
            {number(max)}
            {unit}
          </span>
        </>
      )}
      <span>
        <i style={{ background: "#e1e9ed" }} />
        停用或无值
      </span>
    </div>
  );
}

function Inspector({ data, coverage }) {
  const m = useMemo(() => model(data, coverage), [data, coverage]);
  const [cell, select] = useState(m.initial),
    [hover, inspect] = useState(null);
  const [selected, setField] = useState("top"),
    [visible, toggle] = useState({ wells: true, faults: true, boundary: true });
  const field = m.values[selected] ? selected : "top";
  const map = useRef(null),
    profile = useRef(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setCompact(entry.contentRect.width < 470),
    );
    observer.observe(map.current);
    return () => observer.disconnect();
  }, []);
  const cut = useMemo(() => section(m, cell.j), [m, cell.j]);
  const attribute = field === "lith" || countField(field) ? field : "poro";
  useEffect(
    () => drawMap(map.current, m, field, cell, visible),
    [m, field, cell, visible, compact],
  );
  useEffect(
    () => drawSection(profile.current, m, cut, attribute, cell),
    [m, cut, attribute, cell, compact],
  );
  const d = data,
    c = hover || cell,
    p = c.j * m.nx + c.i,
    t = c.k * m.n + p;
  function move(changes) {
    select({ ...cell, well: null, ...changes });
    inspect(null);
  }
  function indexControl(key, name, ids) {
    const value = cell[key],
      max = ids.length - 1;
    const change = (v) => move({ [key]: clamp(v, max + 1) });
    return (
      <div className="gp-index">
        <button
          aria-label={"上一" + name}
          disabled={!value}
          onClick={() => change(value - 1)}
        >
          −
        </button>
        <b>
          {key.toUpperCase()} {ids[value]} / {key === "k" ? d.nz : d.ny}
        </b>
        <input
          type="range"
          aria-label={key === "k" ? "显示层" : "剖面行"}
          min="0"
          max={max}
          value={value}
          aria-valuetext={ids[value] + " " + name}
          onChange={(e) => change(+e.target.value)}
        />
        <button
          aria-label={"下一" + name}
          disabled={value === max}
          onClick={() => change(value + 1)}
        >
          +
        </button>
      </div>
    );
  }
  function interaction(onMap) {
    function hit(event) {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = ((event.clientX - rect.left) * W) / rect.width;
      const y = ((event.clientY - rect.top) * (onMap ? H : S)) / rect.height;
      if (onMap) {
        if (x < m.xs[0] || x > m.xs[m.nx] || y < m.ys[m.ny] || y > m.ys[0])
          return null;
        const well =
          visible.wells &&
          m.wells.find(([a, b]) => Math.hypot(a - x, b - y) < 6);
        return {
          i: pick(x, m.px),
          j: pick(y, m.py),
          k: cell.k,
          well: well?.[2],
        };
      }
      if (!cut || x < 74 || x > W - 20) return null;
      const i = pick(x, m.sx);
      if (cut.levels[0][i] == null) return null;
      const k = cut.levels.findIndex((a) => cut.Y(a[i]) > y) - 1;
      return k < 0 ? null : { i, j: cell.j, k };
    }
    return {
      tabIndex: 0,
      role: "img",
      onPointerMove: (e) => inspect(hit(e)),
      onPointerLeave: () => inspect(null),
      onClick: (e) => {
        const pt = hit(e);
        if (pt) {
          select(pt);
          inspect(null);
        }
      },
      onKeyDown: (e) => {
        if (
          !["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)
        )
          return;
        e.preventDefault();
        const dy = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
        if (dy)
          move(
            onMap
              ? { j: clamp(cell.j + dy, m.ny) }
              : { k: clamp(cell.k - dy, d.nz) },
          );
        else
          move({ i: clamp(cell.i + (e.key === "ArrowLeft" ? -1 : 1), m.nx) });
      },
    };
  }
  const sampled = m.nx !== d.nx || m.ny !== d.ny;
  return (
    <>
      <div className="gp-muted">
        {d.nx} × {d.ny} × {d.nz} · {d.active_count.toLocaleString("zh-CN")}{" "}
        个活动单元
        {sampled
          ? " · 平面抽样 " + m.nx + " × " + m.ny + "，保留全部层和原编号"
          : " · 完整网格"}
        {d.k_offsets.length > 2 &&
          " · 当前砂组区间 " +
            (interval(d, cell.k) + 1) +
            " / " +
            (d.k_offsets.length - 1)}
      </div>
      {coverage && !m.values.poroWells && (
        <p className="pg-warning" role="alert">本批次井控索引与网格图不匹配，已停用井数着色。请刷新预览并重新检查。</p>
      )}
      <div className="gp-tabs">
        {Object.entries(labels).filter(([key]) => m.values[key]).map(([key, title]) => (
          <button
            key={key}
            aria-pressed={key === field}
            onClick={() => setField(key)}
          >
            {title}
          </button>
        ))}
      </div>
      {countField(field) && (
        <p className="gp-help">水平半径 {coverage.radius_m} 米，按同层不同井计数。灰色为停用格，红色为 0 口。井口标记仅表示地面位置。</p>
      )}
      <div className="gp-line">
        <div className="gp-overlays">
          {Object.entries(layers).map(([key, [label, color]]) => (
            <button
              key={key}
              aria-pressed={visible[key]}
              onClick={() => toggle({ ...visible, [key]: !visible[key] })}
            >
              <i style={{ background: color }} />
              {label}
              {key === "wells" ? " " + d.wells.length : ""}
            </button>
          ))}
        </div>
        {indexControl(
          "k",
          "层",
          Array.from({ length: d.nz }, (_, k) => k + 1),
        )}
      </div>
      <canvas
        ref={map}
        className="gp-canvas"
        aria-label={labels[field] + "平面图，方向键选择单元"}
        width={W * 2}
        height={H * 2}
        {...interaction(true)}
      />
      <Legend scale={m.scales[field]} />
      <div className="gp-readout">
        <div>
          {hover ? "指向" : "选中"}　I {d.i[c.i]} · J {d.j[c.j]} · K {c.k + 1}
          　X {number(m.x[c.i])}　Y {number(m.y[c.j])} m
          {c.well && "　井口 " + c.well}
          {m.values.poro[t] == null && "　单元停用"}
        </div>
        {[
          ["顶面深度 (m)", m.values.top[p]],
          ["总厚度 (m)", m.values.thickness[p]],
          ["孔隙度 (%)", m.values.poro[t]],
          ["岩性代码", m.values.lith[t]],
          ...(m.values.poroWells ? [
            ["孔隙度井数 (口)", m.values.poroWells[t]],
            ["岩性井数 (口)", m.values.lithWells[t]],
          ] : []),
        ].map(([key, value]) => (
          <div key={key}>
            <span>{key}</span>
            <b>{number(value, 3)}</b>
          </div>
        ))}
      </div>
      <div className="gp-line gp-sect-head">
        <b>X 向剖面 · {labels[attribute]}</b>
        {indexControl("j", "行", d.j)}
      </div>
      <canvas
        ref={profile}
        className="gp-canvas"
        aria-label="X 向剖面图，方向键选择单元和层"
        width={W * 2}
        height={S * 2}
        {...interaction(false)}
      />
      <Legend scale={m.scales[attribute]} />
      <p className="gp-help">
        点击平面切换剖面，点击剖面切换层位。使用模型坐标，断层为层段中面交线。深度向下为正，剖面纵轴按行缩放，单位为米。
        {sampled && " 抽样间隙按最近样本着色。"}
        {Object.keys(layers)
          .filter((k) => d.counts[k] > d[k].length)
          .map(
            (k) =>
              " " +
              layers[k][0] +
              "显示 " +
              d[k].length +
              " / " +
              d.counts[k] +
              "。",
          )}
      </p>
      <GeoVolume model={m} cell={cell} onSelect={move} Legend={Legend} radius={coverage?.radius_m} />
    </>
  );
}

function Preview({ agent, api, dataset, runId, coverage }) {
  const [data, setData] = useState(null),
    [error, fail] = useState(""),
    [tick, refresh] = useState(0);
  useEffect(() => {
    let mounted = true;
    const path =
      "model/preview?dataset=" +
      encodeURIComponent(dataset) +
      "&run_id=" +
      encodeURIComponent(runId);
    (async () => {
      try {
        const body = await api(path, agent);
        if (!body?.ok || !body.result?.active_count)
          throw Error(
            body?.error?.message || "请先完成属性建模，再检查当前批次。",
          );
        if (mounted) setData(body.result);
      } catch (e) {
        if (mounted) fail(e.message || "网格预览读取失败。");
      }
    })();
    return () => {
      mounted = false;
    };
  }, [agent, dataset, runId, tick]);
  return (
    <section className="gp-view" aria-label="网格检查">
      <style>{css}</style>
      <div className="gp-line">
        <b className="gp-head">网格检查</b>
        <button
          disabled={!data && !error}
          onClick={() => {
            setData(null);
            fail("");
            refresh(tick + 1);
          }}
        >
          {error ? "重试预览" : "刷新预览"}
        </button>
      </div>
      {error ? (
        <div role="alert" className="pt-red">
          {error}
        </div>
      ) : data ? (
        <Inspector data={data} coverage={coverage} />
      ) : (
        <div role="status">读取当前批次的网格与属性…</div>
      )}
    </section>
  );
}

export function GeoPreview(props) {
  const { agent, dataset, runId } = props;
  return dataset && runId ? (
    <Preview key={JSON.stringify([agent, dataset, runId])} {...props} />
  ) : null;
}
