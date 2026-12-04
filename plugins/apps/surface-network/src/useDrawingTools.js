import { diagramPoint } from "./DrawingViewport.jsx";
import {
  addNode,
  addPipe,
  moveNode,
  removal,
  removeObject,
} from "./drawingEdits.js";
import { kinds } from "./model.js";
import { occupiedPort } from "./networkKit.js";
const React = window.QwenPaw.host.React;

export function useDrawingTools({
  model,
  selected,
  onPick,
  apply,
  undo,
  redo,
}) {
  const [mode, setMode] = React.useState("select"),
    [source, setSource] = React.useState(null),
    [preview, setPreview] = React.useState(null),
    [message, setMessage] = React.useState(""),
    [type, setType] = React.useState("well"),
    [name, setName] = React.useState(""),
    [dn, setDn] = React.useState("150"),
    [confirm, setConfirm] = React.useState(null);
  const pointer = React.useRef(null),
    suppressClick = React.useRef(false);
  const [sourcePort, setSourcePort] = React.useState(null),
    [bends, setBends] = React.useState([]),
    [snap, setSnap] = React.useState(false);
  const align = (v) => (snap ? Math.round(v / 20) * 20 : v);
  const canDelete = Boolean(selected);
  const pending =
    confirm === selected && canDelete ? removal(model, selected) : null;
  const active = Boolean(preview?.node || pending || mode !== "select");

  function cancel() {
    pointer.current = null;
    setSource(null);
    setSourcePort(null);
    setBends([]);
    setPreview(null);
    setConfirm(null);
    setMessage("");
  }
  function tool(next) {
    cancel();
    setMode(next);
  }
  function connect(from, to, fromPort, toPort, via) {
    if (from === to) {
      setMessage("请选择另一元件作为终点。");
      return;
    }
    if (
      model.pipes.some(
        (p) =>
          (p.from === from && p.to === to) || (p.from === to && p.to === from),
      )
    ) {
      setMessage("两元件已有连接，请选择其他终点。");
      return;
    }
    const diameter = Number(dn);
    if (!Number.isFinite(diameter) || diameter <= 0) {
      setMessage("请输入有效的公称直径。");
      return;
    }
    if (
      (fromPort != null && occupiedPort(model.pipes, from, fromPort)) ||
      (toPort != null && occupiedPort(model.pipes, to, toPort))
    ) {
      setMessage("这个接口已占用，请选择其他接口。");
      return;
    }
    const next = addPipe(model, from, to, diameter, {
      ...(fromPort != null && { fromPort }),
      ...(toPort != null && { toPort }),
      ...(via?.length && { diagramVia: via }),
    });
    cancel();
    apply(next.model, next.id);
    setMessage("已新增管段 " + next.id);
  }
  function nodeClick(id, port) {
    if (mode === "select") {
      setConfirm(null);
      onPick(id);
    } else if (mode === "connect") {
      if (port != null && occupiedPort(model.pipes, id, port)) {
        setMessage("这个接口已占用，请选择其他接口。");
        return;
      }
      if (source) connect(source, id, sourcePort, port, bends);
      else {
        setSource(id);
        setSourcePort(port ?? null);
        setMessage("");
      }
    }
  }
  function place(nodeType, xy, label) {
    if (!Object.hasOwn(kinds, nodeType) || !xy) return;
    cancel();
    const next = addNode(
      model,
      nodeType,
      label || kinds[nodeType],
      xy.map((v) => Math.round(align(v))),
    );
    apply(next.model, next.id);
    setMode("select");
    setName("");
    setMessage("已放置元件 " + next.id);
  }
  function background(xy) {
    if (mode === "connect" && source && xy) {
      setBends([...bends, xy.map((v) => Math.round(align(v)))]);
      setMessage("");
      return;
    }
    cancel();
    if (mode === "select") onPick(null);
    if (mode === "add" && xy) {
      place(type, xy, name.trim());
    }
  }
  function point(e) {
    return diagramPoint(e.currentTarget.ownerSVGElement, e);
  }
  function start(e, n) {
    if (
      e.button !== 0 ||
      e.isPrimary === false ||
      pointer.current ||
      (mode !== "select" && mode !== "connect")
    )
      return;
    const xy = point(e);
    if (!xy) return;
    e.stopPropagation();
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = {
      id: e.pointerId,
      node: n,
      xy,
      client: [e.clientX, e.clientY],
      moved: false,
    };
  }
  function move(e) {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    if (
      !p.moved &&
      Math.hypot(e.clientX - p.client[0], e.clientY - p.client[1]) < 4
    )
      return;
    const xy = point(e);
    if (!xy) return;
    e.stopPropagation();
    if (!p.moved) {
      p.moved = true;
      setConfirm(null);
      setMessage("");
      if (mode === "connect") {
        setSource(p.node.id);
        setSourcePort(null);
        setBends([]);
      }
    }
    if (mode === "connect") setPreview({ xy });
    else
      setPreview({
        node: p.node.id,
        xy: p.node.diagram.map((v, k) => align(v + xy[k] - p.xy[k])),
      });
  }
  function end(e) {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    pointer.current = null;
    if (!p.moved) return;
    suppressClick.current = true;
    const xy = point(e);
    setPreview(null);
    if (mode === "connect") {
      const id = document
        .elementFromPoint?.(e.clientX, e.clientY)
        ?.closest("[data-sn-node]")
        ?.getAttribute("data-sn-node");
      if (id) connect(p.node.id, id, null, null, []);
    } else if (xy) {
      const position = p.node.diagram.map(
        (v, k) => Math.round(align(v + xy[k] - p.xy[k]) * 100) / 100,
      );
      if (position.some((v, k) => v !== p.node.diagram[k]))
        apply(moveNode(model, p.node.id, position), p.node.id);
      else onPick(p.node.id);
    }
  }
  function cancelPointer(e) {
    if (pointer.current?.id !== e.pointerId) return;
    cancel();
  }
  function history(action) {
    if (!action) return;
    cancel();
    action();
  }
  function keydown(e) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape" && active) {
      e.stopPropagation();
      tool("select");
    } else if (e.target.matches?.("input, select, textarea")) return;
    else if (e.key === "Delete" && canDelete) {
      tool("select");
      setConfirm(selected);
    } else if (
      (e.ctrlKey || e.metaKey) &&
      ["z", "y"].includes(e.key.toLowerCase())
    ) {
      history(e.shiftKey || e.key.toLowerCase() === "y" ? redo : undo);
      e.stopPropagation();
    } else return;
    e.preventDefault();
  }
  function nodeKey(e, node) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      nodeClick(node.id);
      return;
    }
    const delta = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (mode !== "select" || !delta) return;
    e.preventDefault();
    apply(
      moveNode(
        model,
        node.id,
        node.diagram.map((v, k) =>
          delta[k] ? align(v + delta[k] * (snap || e.shiftKey ? 20 : 5)) : v,
        ),
      ),
      node.id,
    );
  }
  function remove() {
    if (!pending) return;
    cancel();
    apply(removeObject(model, pending), null);
    setMessage("已删除，可撤销。");
  }

  return {
    mode,
    tool,
    source,
    sourcePort,
    bends,
    snap,
    setSnap,
    place,
    portClick: nodeClick,
    preview,
    message,
    type,
    setType,
    name,
    setName,
    dn,
    setDn,
    active,
    canDelete,
    pending,
    cancel,
    background,
    keydown,
    history,
    remove,
    requestDelete: () => {
      tool("select");
      setConfirm(selected);
    },
    pointerStart: () => {
      suppressClick.current = false;
    },
    canvasMove: (e) => {
      if (mode === "connect" && source && !pointer.current) {
        const xy = diagramPoint(e.currentTarget, e);
        if (xy) setPreview({ xy });
      }
    },
    nodeEvents: (node) => ({
      onPointerDown: (e) => start(e, node),
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: cancelPointer,
      onLostPointerCapture: cancelPointer,
      onPointerLeave: (e) => {
        if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) cancelPointer(e);
      },
      onClick: (e) => {
        if (suppressClick.current && e.detail !== 0) return;
        nodeClick(node.id);
      },
      onKeyDown: (e) => nodeKey(e, node),
    }),
  };
}
