import { DrawingViewport } from "./DrawingViewport.jsx";
import { bounds, kinds, pipeDiagramCenter } from "./model.js";
import { kitAssetId, modelPorts, occupiedPort } from "./networkKit.js";
import { SymbolMark } from "./SymbolMark.jsx";
import { Icon } from "./Icon.jsx";
import { EquipmentPalette } from "./EquipmentPalette.jsx";
import { useDrawingTools } from "./useDrawingTools.js";
const React = window.QwenPaw.host.React;
export function Diagram({
  model,
  c,
  colors,
  selected,
  onPick,
  showSensors,
  sensorTag,
  onSensor,
  apply,
  undo,
  redo,
  iconScheme,
  family,
  locate,
  onLocate,
}) {
  const tools = useDrawingTools({ model, selected, onPick, apply, undo, redo });
  const [libraryOpen, setLibraryOpen] = React.useState(true);
  const nodes = model.nodes.map((n) =>
    n.id === tools.preview?.node ? { ...n, diagram: tools.preview.xy } : n,
  );
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const neighbors = new Map();
  for (const p of model.pipes) {
    if (!neighbors.has(p.from)) neighbors.set(p.from, p.to);
    if (!neighbors.has(p.to)) neighbors.set(p.to, p.from);
  }
  const placements = new Map();
  for (const n of nodes) {
    const asset =
      kitAssetId(n.type, iconScheme) &&
      iconScheme.id !== "tags" &&
      !iconScheme.symbols?.[n.type];
    const ports = modelPorts(n.type);
    const neighbor = byId.get(neighbors.get(n.id));
    const mirrored =
      asset &&
      ports.length === 1 &&
      ports[0].diagram &&
      neighbor &&
      (ports[0].diagram[0] - 32) * (neighbor.diagram[0] - n.diagram[0]) < 0;
    placements.set(n.id, { ports, mirrored, asset });
  }
  function portOffset(port, mirrored) {
    return [
      (port.diagram[0] - 32) * (mirrored ? -0.53125 : 0.53125),
      (port.diagram[1] - 32) * 0.53125,
    ];
  }
  function anchor(node, towards, index) {
    const placement = placements.get(node.id);
    if (!placement.asset && index == null) return null;
    const [x, y] = node.diagram;
    const candidates =
      index == null ? placement.ports : [placement.ports[index]];
    const points = candidates
      .filter((p) => p?.diagram)
      .map((port) => {
        const [dx, dy] = portOffset(port, placement.mirrored);
        return [x + dx, y + dy];
      });
    if (!points.length) return null;
    const distance = ([a, b]) => Math.hypot(a - towards[0], b - towards[1]);
    return points.reduce((a, b) => (distance(a) <= distance(b) ? a : b));
  }
  const [[x0, x1], [y0, y1]] = bounds(
    model.nodes.length
      ? [
          ...model.nodes.map((n) => n.diagram),
          ...model.pipes.flatMap((p) => p.diagramVia ?? []),
          ...(showSensors
            ? (model.sensors ?? []).map((s) => s.diagram).filter(Boolean)
            : []),
        ]
      : [
          [0, 0],
          [720, 370],
        ],
  );
  const pipes = new Map(model.pipes.map((p) => [p.id, p])),
    counts = new Map();
  const badges = (showSensors ? model.sensors ?? [] : []).map((s) => {
    const p = pipes.get(s.target);
    const xy =
      s.diagram ??
      byId.get(s.target)?.diagram ??
      pipeDiagramCenter(p, byId.get(p.from).diagram, byId.get(p.to).diagram);
    const offset = counts.get(s.target) ?? 0;
    counts.set(s.target, offset + 1);
    return {
      s,
      xy,
      y: -36 - offset * 21,
      w: Math.max(46, s.tag.length * 7.2 + 10),
    };
  });
  const right = badges.reduce(
    (max, b) => Math.max(max, b.xy[0] + b.w + 28),
    x1 + 72,
  );
  const top = badges.reduce(
    (min, b) => Math.min(min, b.xy[1] + b.y - 10),
    y0 - 57,
  );
  const activate = (e, id) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onPick(id);
    }
  };
  const source = byId.get(tools.source);
  return (
    <div
      className="sn-editor"
      data-gesture={tools.active}
      onKeyDown={tools.keydown}
      onPointerDownCapture={tools.pointerStart}
    >
      <div className="sn-editor-tools" role="group" aria-label="画布工具">
        <button
          className="sn-library-switch"
          aria-expanded={libraryOpen}
          onClick={() => setLibraryOpen(!libraryOpen)}
        >
          <Icon name="properties" />
          设备库
        </button>
        <div className="sn-tabs" role="group" aria-label="编辑模式">
          {[
            ["select", "选择", "点选对象，拖动元件"],
            ["pan", "平移", "拖动图面"],
            ["connect", "连接", "依次点击两个元件，或从起点拖到终点"],
            ["add", "添加元件", "选择类型，再点击画布放置"],
          ].map(([mode, label, title]) => (
            <button
              key={mode}
              aria-pressed={tools.mode === mode}
              title={title}
              onClick={() => tools.tool(mode)}
            >
              <Icon name={mode} />
              {label}
            </button>
          ))}
        </div>
        <div className="sn-editor-actions">
          <label className="sn-meas-toggle">
            <input
              type="checkbox"
              checked={tools.snap}
              onChange={(e) => tools.setSnap(e.target.checked)}
            />
            网格吸附
          </label>
          <button
            disabled={!undo}
            onClick={() => tools.history(undo)}
            title="撤销（Ctrl+Z）"
          >
            撤销
          </button>
          <button
            disabled={!redo}
            onClick={() => tools.history(redo)}
            title="重做（Ctrl+Shift+Z）"
          >
            重做
          </button>
          <button
            disabled={!tools.canDelete}
            onClick={tools.requestDelete}
            title="删除所选对象（Delete）"
          >
            删除
          </button>
        </div>
      </div>
      <div className="sn-model-body" data-library={libraryOpen}>
        {libraryOpen && (
          <EquipmentPalette
            family={family}
            scheme={iconScheme}
            model={model}
            selected={selected}
            locate={(id) => {
              tools.tool("select");
              onLocate(id);
            }}
            active={tools.mode === "add" && tools.type}
            choose={(type) => {
              tools.tool("add");
              tools.setType(type);
              tools.setName("");
            }}
          />
        )}
        <div className="sn-drafting-area">
          <div className="sn-editor-options">
            {tools.mode === "connect" && (
              <>
                <label>
                  公称直径 DN{" "}
                  <input
                    type="number"
                    min="1"
                    value={tools.dn}
                    onChange={(e) => tools.setDn(e.target.value)}
                  />
                </label>
                <span role="status">
                  {tools.message ||
                    (source
                      ? "起点 " +
                        source.name +
                        " · 点击空白添加折点，点击终点完成"
                      : "选择起点、终点或指定设备接口")}
                </span>
              </>
            )}
            {tools.mode === "add" && (
              <>
                <label>
                  元件类型{" "}
                  <select
                    value={tools.type}
                    onChange={(e) => tools.setType(e.target.value)}
                  >
                    {Object.entries(kinds).map(([type, name]) => (
                      <option key={type} value={type}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  名称{" "}
                  <input
                    maxLength="64"
                    placeholder={kinds[tools.type]}
                    value={tools.name}
                    onChange={(e) => tools.setName(e.target.value)}
                  />
                </label>
                <span role="status">
                  点击画布放置，或聚焦画布后按 Enter 放在视图中心。
                </span>
              </>
            )}
            {tools.pending && (
              <>
                <span role="status">
                  删除 {selected}
                  {tools.pending.pipes.some((p) => p.id !== selected)
                    ? " 及其相连管段"
                    : ""}
                  {tools.pending.tags.size ? "，同时移除关联测点和记录" : ""}？
                </span>
                <button onClick={tools.remove}>确认删除</button>
                <button onClick={tools.cancel}>取消</button>
              </>
            )}
            {tools.message && tools.mode !== "connect" && (
              <span role="status">{tools.message}</span>
            )}
            {!tools.pending && !tools.message && tools.mode === "select" && (
              <span>拖动元件调整位置，拖动空白处平移，滚轮缩放。</span>
            )}
            {tools.mode === "pan" && <span>拖动图面平移，滚轮缩放。</span>}
          </div>
          <DrawingViewport
            extent={[x0 - 72, top, right - x0 + 72, y1 + 70 - top]}
            mode={tools.mode}
            onBackground={tools.background}
            onCanvasMove={tools.canvasMove}
            onCancel={tools.cancel}
            onDropEquipment={tools.place}
            locate={locate}
          >
            {!nodes.length && (
              <text
                className="sn-empty-diagram"
                x="360"
                y="185"
                textAnchor="middle"
              >
                从设备库放置第一个元件
              </text>
            )}
            {model.pipes.map((p) => {
              const from = byId.get(p.from),
                to = byId.get(p.to);
              const via = p.diagramVia ?? [];
              const end = anchor(to, via.at(-1) ?? from.diagram, p.toPort);
              const [x, y] =
                  anchor(from, via[0] ?? to.diagram, p.fromPort) ??
                  from.diagram,
                [a, b] = end ?? to.diagram;
              const dx = a - x,
                dy = b - y,
                portY = end || via.length ? b : b - Math.sign(dy) * 7;
              const points = [[x, y], ...via, [a, portY]];
              let start = [x + dx * 0.31, y],
                finish = [x + dx * 0.69, portY];
              if (via.length) {
                let longest = -1;
                for (let i = 1; i < points.length; i++) {
                  const length = Math.hypot(
                    points[i][0] - points[i - 1][0],
                    points[i][1] - points[i - 1][1],
                  );
                  if (length > longest) {
                    longest = length;
                    start = points[i - 1];
                    finish = points[i];
                  }
                }
              }
              const mx = (start[0] + finish[0]) / 2,
                my = (start[1] + finish[1]) / 2;
              const flow = c.flow10kSm3d[p.id];
              const path = via.length
                ? "M " + points.map((xy) => xy.join(" ")).join(" L ")
                : `M ${x} ${y} L ${x + dx * 0.31} ${y} L ${
                    x + dx * 0.69
                  } ${portY} L ${a} ${portY}`;
              const angle =
                (Math.atan2(finish[1] - start[1], finish[0] - start[0]) * 180) /
                  Math.PI +
                (flow < 0 ? 180 : 0);
              return (
                <g
                  key={p.id}
                  role="button"
                  tabIndex="0"
                  aria-label={p.id}
                  aria-pressed={selected === p.id}
                  onKeyDown={(e) =>
                    tools.mode === "select" && activate(e, p.id)
                  }
                  onClick={() => tools.mode === "select" && onPick(p.id)}
                  className="sn-hit"
                >
                  {selected === p.id && (
                    <path
                      d={path}
                      fill="none"
                      className="sn-pipe-halo"
                      strokeWidth="15"
                    />
                  )}
                  <path
                    d={path}
                    fill="none"
                    stroke={colors.color(p)}
                    strokeWidth={1.5 + p.dn / 220}
                    strokeDasharray={
                      flow === null ? "2 4" : flow === 0 ? "5 3" : undefined
                    }
                    strokeLinejoin="round"
                  />
                  <path
                    d={path}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="18"
                  />
                  {Boolean(flow) && (
                    <path
                      d="M-5 -5L5 0L-5 5"
                      transform={`translate(${mx} ${my}) rotate(${angle})`}
                      fill={colors.color(p)}
                      stroke="var(--sn-sheet)"
                      strokeWidth="1"
                    />
                  )}
                  <text
                    x={mx}
                    y={my - 12}
                    textAnchor="middle"
                    className="sn-pipe-id"
                  >
                    {p.id}
                  </text>
                </g>
              );
            })}
            {source && tools.preview?.xy && (
              <path
                className="sn-connection-preview"
                d={
                  "M " +
                  [
                    anchor(source, tools.preview.xy, tools.sourcePort) ??
                      source.diagram,
                    ...tools.bends,
                    tools.preview.xy,
                  ]
                    .map((xy) => xy.join(" "))
                    .join(" L ")
                }
              />
            )}
            {nodes.map((n) => (
              <g
                key={n.id}
                className="sn-hit sn-node"
                data-sn-node={n.id}
                data-source={source?.id === n.id}
                transform={`translate(${n.diagram.join(" ")})`}
                role="button"
                tabIndex="0"
                aria-label={n.name}
                aria-pressed={n.id === selected}
                {...tools.nodeEvents(n)}
              >
                <title>
                  {n.name} · {kinds[n.type]} ·{" "}
                  {c.pressureMPa[n.id] === null
                    ? "待录入绝压"
                    : c.pressureMPa[n.id] + " MPa(a)"}
                </title>
                <rect
                  x="-20"
                  y="-19"
                  width="40"
                  height="38"
                  rx="3"
                  className={
                    placements.get(n.id)?.asset
                      ? "sn-node-back sn-kit-node-back"
                      : "sn-node-back"
                  }
                  strokeWidth="1"
                />
                <SymbolMark
                  type={n.type}
                  scheme={iconScheme}
                  mirrored={placements.get(n.id)?.mirrored}
                />
                {tools.mode === "connect" &&
                  placements.get(n.id).ports.map((port, i) => {
                    if (!port.diagram) return null;
                    const [cx, cy] = portOffset(
                      port,
                      placements.get(n.id).mirrored,
                    );
                    return (
                      <circle
                        key={i}
                        className="sn-connector"
                        r="3.6"
                        {...{ cx, cy }}
                        data-occupied={occupiedPort(model.pipes, n.id, i)}
                        role="button"
                        tabIndex="0"
                        aria-label={n.id + " 接口 " + (i + 1)}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          tools.portClick(n.id, i);
                        }}
                        onKeyDown={(e) => {
                          if ([" ", "Enter"].includes(e.key)) {
                            e.stopPropagation();
                            e.preventDefault();
                            tools.portClick(n.id, i);
                          }
                        }}
                      >
                        <title>
                          {n.id} · 接口 {i + 1} · {port.role}
                        </title>
                      </circle>
                    );
                  })}
                <text textAnchor="middle" y="37" className="sn-node-name">
                  {n.name}
                </text>
                <text textAnchor="middle" y="52" className="sn-pipe-id">
                  {n.id}
                </text>
              </g>
            ))}
            {badges.map(({ s, xy, y, w }) => {
              return (
                <g
                  key={s.tag}
                  transform={`translate(${xy.join(" ")})`}
                  role="button"
                  tabIndex="0"
                  aria-label={"测点 " + s.tag}
                  aria-pressed={sensorTag === s.tag}
                  className="sn-instrument-tag"
                  onClick={() => tools.mode === "select" && onSensor(s)}
                  onKeyDown={(e) => {
                    if (
                      tools.mode === "select" &&
                      (e.key === "Enter" || e.key === " ")
                    ) {
                      e.preventDefault();
                      onSensor(s);
                    }
                  }}
                >
                  <circle r="2" />
                  <path
                    d={`M0 0 l10 ${y + 8} h11`}
                    fill="none"
                    strokeWidth=".8"
                  />
                  <rect x="21" y={y - 4} width={w} height="18" rx="2" />
                  <text x="25" y={y + 9}>
                    {s.tag}
                  </text>
                </g>
              );
            })}
          </DrawingViewport>
        </div>
      </div>
    </div>
  );
}
