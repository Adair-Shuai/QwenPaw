import {
  drawVolume,
  exterior,
  volumeColors,
  volumeGeometry,
} from "./geoVolume.js";
import css from "./GeoVolume.css";

const React = window.QwenPaw.host.React;
const { useEffect, useMemo, useRef, useState } = React;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const format = (value, digits = 2) =>
  Number.isFinite(value) ? String(+value.toFixed(digits)) : "无值";
const fields = {
  poro: "孔隙度 (%)",
  lith: "岩性代码",
  top: "柱顶面深度 (m)",
  thickness: "柱总厚度 (m)",
  poroWells: "孔隙度井数 (口)",
  lithWells: "岩性井数 (口)",
};
const axisLabels = {
  none: "完整块体",
  i: "沿 X 剖切 · I",
  j: "沿 Y 剖切 · J",
  k: "按深度剖切 · K",
};

function Slider({ name, min, max, value, step = 1, onChange, display }) {
  return (
    <label className="g3-slider">
      {name}
      <input
        type="range"
        aria-label={name}
        value={value}
        step={step}
        min={min}
        max={max}
        aria-valuetext={display}
        onChange={(e) => onChange(+e.target.value)}
      />
      <b>{display}</b>
    </label>
  );
}

function Block({ model, cell, onSelect, Legend, radius }) {
  const { d, n, nx, ny } = model;
  const geometry = useMemo(() => volumeGeometry(model), [model]);
  const defaults = useMemo(() => {
    const [x, y, z] = geometry.span;
    return {
      yaw: -33,
      pitch: 33,
      zoom: 1,
      panX: 0,
      panY: 0,
      vertical: clamp(Math.round((Math.max(x, y) / z) * 0.3), 1, 30),
    };
  }, [geometry]);
  const [camera, setCamera] = useState(defaults);
  const [selectedField, setField] = useState("poro"),
    [edges, setEdges] = useState(true);
  const field = model.values[selectedField] ? selectedField : "poro";
  const [clip, slice] = useState({ axis: "none", index: 0, keep: "lower" });
  const [hover, setHover] = useState(null),
    [visible, setVisible] = useState(false);
  const [dragging, drag] = useState(false);
  const [viewport, setViewport] = useState(0);
  const canvas = useRef(null),
    gesture = useRef(null),
    frame = useRef(null);
  const active = cell.k * n + cell.j * nx + cell.i;
  const mesh = useMemo(
    () => exterior(model, geometry, clip),
    [model, geometry, clip],
  );
  const colors = useMemo(() => volumeColors(model, field), [model, field]);
  const change = (patch) => setCamera((old) => ({ ...old, ...patch }));
  const zoom = (amount) =>
    setCamera((old) => ({ ...old, zoom: clamp(old.zoom * amount, 0.4, 4) }));
  useEffect(() => {
    const resize = new ResizeObserver(([entry]) =>
      setViewport(Math.round(entry.contentRect.width)),
    );
    resize.observe(canvas.current);
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    frame.current = null;
    setHover(null);
    const request = requestAnimationFrame(() => {
      frame.current = drawVolume(
        canvas.current,
        geometry,
        mesh,
        camera,
        colors,
        active,
        edges,
      );
      setVisible(frame.current.visible);
    });
    return () => cancelAnimationFrame(request);
  }, [geometry, mesh, camera, colors, active, edges, viewport]);
  useEffect(() => {
    const target = canvas.current;
    const wheel = (e) => {
      if (e.ctrlKey || e.metaKey || document.activeElement !== target) return;
      e.preventDefault();
      zoom(e.deltaY > 0 ? 0.9 : 1 / 0.9);
    };
    target.addEventListener("wheel", wheel, { passive: false });
    return () => target.removeEventListener("wheel", wheel);
  }, []);
  function hit(e) {
    const el = canvas.current;
    const rect = el.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) * el.width) / rect.width);
    const y = Math.floor(((e.clientY - rect.top) * el.height) / rect.height);
    if (x < 0 || y < 0 || x >= el.width || y >= el.height) return null;
    const id = frame.current?.pick[y * el.width + x];
    return id >= 0 ? id : null;
  }
  function down(e) {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = {
      x: e.clientX,
      y: e.clientY,
      camera,
      pan: e.shiftKey,
      moved: false,
    };
    setHover(null);
  }
  function move(e) {
    if (!e.isPrimary) return;
    const start = gesture.current;
    if (!start) {
      setHover(hit(e));
      return;
    }
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 3) return;
    start.moved = true;
    drag(true);
    const cam = start.camera;
    if (start.pan) {
      change({
        panX: cam.panX + dx / canvas.current.clientWidth,
        panY: cam.panY + dy / canvas.current.clientHeight,
      });
    } else {
      change({
        yaw: cam.yaw + dx * 0.5,
        pitch: clamp(cam.pitch + dy * 0.4, -85, 90),
      });
    }
  }
  function cancel() {
    gesture.current = null;
    drag(false);
  }
  function up(e) {
    if (!e.isPrimary || !gesture.current) return;
    const pt = hit(e);
    if (!gesture.current.moved && pt != null) {
      onSelect({
        i: pt % nx,
        j: Math.floor(pt / nx) % ny,
        k: Math.floor(pt / n),
      });
    }
    cancel();
  }
  function keyboard(e) {
    const commands = {
      ArrowRight: () => change({ yaw: camera.yaw + 10 }),
      ArrowLeft: () => change({ yaw: camera.yaw - 10 }),
      ArrowUp: () => change({ pitch: clamp(camera.pitch + 5, -85, 90) }),
      ArrowDown: () => change({ pitch: clamp(camera.pitch - 5, -85, 90) }),
      "+": () => zoom(1.15),
      "-": () => zoom(1 / 1.15),
      Home: () => setCamera(defaults),
    };
    if (!e.ctrlKey && !e.metaKey && Object.hasOwn(commands, e.key)) {
      e.preventDefault();
      commands[e.key]();
    }
  }
  const p = hover ?? active,
    i = p % nx,
    j = Math.floor(p / nx) % ny,
    k = Math.floor(p / n);
  const column = p % n;
  const ids =
    clip.axis === "k"
      ? Array.from({ length: d.nz }, (_, k) => k + 1)
      : d[clip.axis];
  const sampled = nx < d.nx || ny < d.ny;
  const yaw = ((Math.round(camera.yaw) % 360) + 360) % 360;
  return (
    <div className="g3-block">
      <div className="g3-tools">
        <select
          aria-label="三维着色属性"
          value={field}
          onChange={(e) => setField(e.target.value)}
        >
          {Object.entries(fields).filter(([k]) => model.values[k]).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        <button aria-pressed={edges} onClick={() => setEdges(!edges)}>
          网格线
        </button>
        <button
          onClick={() =>
            change({ yaw: 0, pitch: 90, panX: 0, panY: 0, zoom: 1 })
          }
        >
          俯视
        </button>
        <button
          onClick={() =>
            change({ yaw: 0, pitch: 0, panX: 0, panY: 0, zoom: 1 })
          }
        >
          正视
        </button>
        <button
          onClick={() => {
            setCamera(defaults);
            slice({ axis: "none", index: 0, keep: "lower" });
          }}
        >
          重置视图
        </button>
      </div>
      <div className="g3-stage">
        <canvas
          width={1064}
          height={630}
          ref={canvas}
          tabIndex={0}
          role="img"
          aria-label="三维网格，方向键旋转，加减键缩放，Home 复位"
          className={dragging ? "moving" : ""}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerLeave={() => setHover(null)}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onKeyDown={keyboard}
        />
        <span className="g3-direction">
          水平旋转 {yaw}° · 仰角 {Math.round(camera.pitch)}°
        </span>
        {!mesh.count && <span className="g3-empty">此切片没有活动单元</span>}
      </div>
      <Legend scale={model.scales[field]} />
      <div className="g3-tools">
        <Slider
          name="深度夸张"
          min={1}
          max={40}
          value={camera.vertical}
          display={camera.vertical + "×"}
          onChange={(vertical) => change({ vertical })}
        />
        <Slider
          name="视图缩放"
          min={0.4}
          max={4}
          step={0.05}
          value={camera.zoom}
          display={Math.round(camera.zoom * 100) + "%"}
          onChange={(zoom) => change({ zoom })}
        />
      </div>
      <div className="g3-tools">
        <select
          aria-label="剖切方向"
          value={clip.axis}
          onChange={(e) => {
            const axis = e.target.value;
            slice({
              axis,
              keep: axis === "i" ? "lower" : "upper",
              index: cell[axis] ?? 0,
            });
          }}
        >
          {Object.entries(axisLabels).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
        {clip.axis !== "none" && (
          <>
            <select
              aria-label="保留范围"
              value={clip.keep}
              onChange={(e) => slice({ ...clip, keep: e.target.value })}
            >
              <option value="lower">保留 ≤ 编号</option>
              <option value="upper">保留 ≥ 编号</option>
              <option value="one">仅此切片</option>
            </select>
            <Slider
              name="剖切位置"
              value={clip.index}
              min={0}
              max={ids.length - 1}
              display={clip.axis.toUpperCase() + " " + ids[clip.index]}
              onChange={(index) => slice({ ...clip, index })}
            />
          </>
        )}
        <small>保留 {mesh.count.toLocaleString("zh-CN")} 个活动单元</small>
      </div>
      <div className="g3-reading">
        <b>
          {hover !== null ? "指向" : "选中"}　I {d.i[i]} · J {d.j[j]} · K{" "}
          {k + 1}
        </b>
        {hover === null && !visible && (
          <span>
            {!geometry.active[p]
              ? "单元停用"
              : mesh.live[p]
              ? "未露出或在画面外"
              : "已被剖切"}
          </span>
        )}
        <span>
          深度 {format(d.depth_m[p])} – {format(d.depth_m[p + n])} m
        </span>
        {d.k_offsets.length > 2 && (
          <span>
            砂组区间 {d.k_offsets.findIndex((offset) => offset > k)} /{" "}
            {d.k_offsets.length - 1}
          </span>
        )}
        <span>
          孔隙度 {format(d.porosity_pct[p], 3)}
          {d.porosity_pct[p] != null ? "%" : ""}
        </span>
        <span>岩性 {d.lithology[p] ?? "无值"}</span>
        {(field === "poroWells" || field === "lithWells") && (
          <span>{radius} 米内 · {fields[field]} {model.values[field][p] ?? "—"}</span>
        )}
        {field === "top" || field === "thickness" ? (
          <span>
            {fields[field]} {format(model.values[field][column])}
          </span>
        ) : null}
      </div>
      <p className="gp-help">
        拖动旋转，按住 Shift
        拖动平移，点击后滚轮缩放。点选露出的单元联动平面与剖面。 X、Y
        为模型坐标，D
        为向下增加的深度，单位为米。比例尺表示屏幕水平方向，深度读数取柱中心。侧面加深以区分方向。
      </p>
      <p className="gp-help">
        {sampled
          ? "平面已抽样，仅绘制保留单元的真实角点，水平空隙可能是未抽取区域。"
          : "按实际网格角点绘制活动单元，不显示停用单元。"}
        仅用于目视检查，不显示井轨迹和断层面。
      </p>
    </div>
  );
}

export function GeoVolume(props) {
  const [expanded, toggle] = useState(false);
  if (!props.model.d.corner_grid) return null;
  return (
    <section className="g3-inspector">
      <style>{css}</style>
      <button
        className="g3-toggle"
        aria-expanded={expanded}
        onClick={() => toggle(!expanded)}
      >
        <svg
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M12 2 22 7 12 12 2 7Z M2 7v10l10 5 10-5V7 M12 12v10" />
        </svg>
        三维块体检查
        <span>{expanded ? "收起" : "旋转 · 缩放 · 剖切"}</span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d={expanded ? "M5 15l7-7 7 7" : "M5 9l7 7 7-7"} />
        </svg>
      </button>
      {expanded && <Block {...props} />}
    </section>
  );
}
