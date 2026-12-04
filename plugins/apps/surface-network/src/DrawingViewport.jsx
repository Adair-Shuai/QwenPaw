import { Icon } from "./Icon.jsx";
import { equipmentDragType } from "./EquipmentPalette.jsx";
const React = window.QwenPaw.host.React;
const scales = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 3, 4, 6];
const fitLevel = scales.indexOf(1);

export function diagramPoint(svg, event) {
  const inverse = svg.getScreenCTM?.()?.inverse();
  if (!inverse) return null;
  const { clientX: x, clientY: y } = event;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return [
    inverse.a * x + inverse.c * y + inverse.e,
    inverse.b * x + inverse.d * y + inverse.f,
  ];
}

function fitted([x, y, width, height]) {
  return {
    level: fitLevel,
    width,
    height,
    center: [x + width / 2, y + height / 2],
  };
}

export function DrawingViewport({
  extent,
  mode,
  onBackground,
  onCanvasMove,
  onCancel,
  onDropEquipment,
  locate,
  children,
}) {
  const [camera, setCamera] = React.useState(() => fitted(extent)),
    [panning, setPanning] = React.useState(false);
  const svg = React.useRef(null),
    drag = React.useRef(null),
    suppressClick = React.useRef(false);
  const gridId = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  React.useEffect(() => {
    if (!locate) return;
    setCamera((current) => {
      const zoom = scales[current.level];
      const visible =
        Math.abs(locate[0] - current.center[0]) <
          (current.width * 0.48) / zoom &&
        Math.abs(locate[1] - current.center[1]) <
          (current.height * 0.48) / zoom;
      return visible ? current : { ...current, center: locate };
    });
  }, [locate]);
  const { level, width, height, center } = camera;
  const scale = scales[level];
  const viewBox = [
    center[0] - width / (2 * scale),
    center[1] - height / (2 * scale),
    width / scale,
    height / scale,
  ];
  const zoom = React.useCallback((step, point) => {
    setCamera((current) => {
      const next = Math.max(
        0,
        Math.min(scales.length - 1, current.level + step),
      );
      if (next === current.level) return current;
      const ratio = scales[current.level] / scales[next];
      return {
        ...current,
        level: next,
        center: point
          ? current.center.map((v, k) => point[k] + (v - point[k]) * ratio)
          : current.center,
      };
    });
  }, []);
  React.useEffect(() => {
    const surface = svg.current;
    let last = -Infinity;
    function wheel(event) {
      event.preventDefault();
      if (event.timeStamp - last < 45 || !event.deltaY || drag.current) return;
      last = event.timeStamp;
      zoom(event.deltaY < 0 ? 1 : -1, diagramPoint(surface, event));
    }
    surface.addEventListener("wheel", wheel, { passive: false });
    return () => surface.removeEventListener("wheel", wheel);
  }, [zoom]);

  function start(e) {
    if (
      e.isPrimary === false ||
      drag.current ||
      (e.button !== 1 &&
        (e.button !== 0 ||
          (mode !== "pan" &&
            (mode !== "select" || e.target !== e.currentTarget))))
    )
      return;
    const inverse = e.currentTarget.getScreenCTM?.()?.inverse();
    if (!inverse) return;
    if (e.button === 1) e.preventDefault();
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      inverse,
      center,
    };
  }
  function move(e) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) {
      onCanvasMove(e);
      return;
    }
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!suppressClick.current && Math.hypot(dx, dy) < 4) return;
    if (!suppressClick.current) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setPanning(true);
    }
    suppressClick.current = true;
    const { a, b, c, d: vertical } = d.inverse;
    setCamera((current) => ({
      ...current,
      center: [
        d.center[0] - a * dx - c * dy,
        d.center[1] - b * dx - vertical * dy,
      ],
    }));
  }
  function end(e) {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    setPanning(false);
  }
  function keydown(e) {
    if (e.target !== e.currentTarget) return;
    const offset = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (offset)
      setCamera({
        ...camera,
        center: [
          center[0] + (offset[0] * viewBox[2]) / 6,
          center[1] + (offset[1] * viewBox[3]) / 6,
        ],
      });
    else if (e.key === "+" || e.key === "=") zoom(1);
    else if (e.key === "-") zoom(-1);
    else if (e.key === "Home") setCamera(fitted(extent));
    else if (e.key === "Enter" && mode === "add") onBackground(center);
    else return;
    e.preventDefault();
  }
  return (
    <div className="sn-editor-viewport">
      <svg
        ref={svg}
        className="sn-diagram"
        role="group"
        aria-label="二维管网工艺图"
        tabIndex="0"
        viewBox={viewBox.join(" ")}
        data-tool={mode}
        data-panning={panning}
        onPointerDownCapture={() => {
          suppressClick.current = false;
        }}
        onKeyDown={keydown}
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer.types).includes(equipmentDragType))
            return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }}
        onDrop={(e) => {
          const type = e.dataTransfer.getData(equipmentDragType);
          if (!type) return;
          e.preventDefault();
          onDropEquipment(type, diagramPoint(e.currentTarget, e));
        }}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={(e) => {
          end(e);
          onCancel();
        }}
        onLostPointerCapture={end}
        onPointerLeave={(e) => {
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) end(e);
        }}
        onClickCapture={(e) => {
          if (suppressClick.current && e.detail !== 0) {
            suppressClick.current = false;
            e.stopPropagation();
          }
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget)
            onBackground(diagramPoint(e.currentTarget, e));
        }}
      >
        <defs>
          <pattern
            id={"sn-grid-" + gridId}
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M20 0 H0 V20"
              fill="none"
              stroke="var(--sn-gridline)"
              strokeWidth="0.8"
            />
          </pattern>
        </defs>
        <rect
          x={center[0] - viewBox[2] * 10}
          y={center[1] - viewBox[3] * 10}
          width={viewBox[2] * 20}
          height={viewBox[3] * 20}
          style={{ pointerEvents: "none" }}
          fill={"url(#sn-grid-" + gridId + ")"}
        />
        {children}
      </svg>
      <div className="sn-zoom" role="group" aria-label="图面缩放">
        <button
          disabled={level === 0}
          onClick={() => zoom(-1)}
          aria-label="缩小一级"
          title="缩小一级"
        >
          <Icon name="minus" />
        </button>
        <button
          onClick={() => setCamera(fitted(extent))}
          aria-label="适合图面"
          title="适合图面"
        >
          {Math.round(scale * 100)}%
        </button>
        <button
          disabled={level === scales.length - 1}
          onClick={() => zoom(1)}
          aria-label="放大一级"
          title="放大一级"
        >
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}
