// Separate nearby equipment on the drawing plane before building the 3D scene.
function separate(points, spacing) {
  for (let pass = 0; pass < 32; pass++) {
    const grid = new Map();
    let moved = false;
    for (const [i, point] of points.entries()) {
      const col = Math.floor(point[0] / spacing);
      const row = Math.floor(point[1] / spacing);
      for (let x = col - 1; x <= col + 1; x++) {
        for (let y = row - 1; y <= row + 1; y++) {
          for (const j of grid.get(`${x},${y}`) ?? []) {
            const other = points[j];
            const dx = point[0] - other[0];
            const dy = point[1] - other[1];
            const distance = Math.hypot(dx, dy);
            if (distance >= spacing - 0.01) continue;
            const angle = distance ? Math.atan2(dy, dx) : (i - j) * 2.4;
            const shift = (spacing - distance) / 2;
            point[0] += shift * Math.cos(angle);
            point[1] += shift * Math.sin(angle);
            other[0] -= shift * Math.cos(angle);
            other[1] -= shift * Math.sin(angle);
            moved = true;
          }
        }
      }
      const key = `${col},${row}`;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(i);
    }
    if (!moved) break;
  }
}

export function expandedSpatialDrawing(model) {
  if (!model.nodes.length) return model;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const {
    diagram: [x, y],
  } of model.nodes) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const width = right - left;
  const height = bottom - top;
  const span = Math.max(width, height, 1);
  const map = ([x, y]) => [
    ((x - left) * 100) / Math.max(width, span * 0.55),
    ((top - y) * 100) / Math.max(height, span * 0.55),
    0,
  ];
  const initial = model.nodes.map((node) => map(node.diagram));
  const points = initial.map((point) => [...point]);
  separate(points, Math.min(6, 56 / Math.sqrt(points.length)));
  const indices = new Map(model.nodes.map((node, i) => [node.id, i]));

  return {
    ...model,
    nodes: model.nodes.map((node, i) => ({ ...node, enuM: points[i] })),
    pipes: model.pipes.map((pipe) => {
      const a = indices.get(pipe.from);
      const b = indices.get(pipe.to);
      const [x, y] = initial[a];
      const dx = initial[b][0] - x;
      const dy = initial[b][1] - y;
      const squared = dx * dx + dy * dy;
      const viaM = pipe.diagramVia?.map((bend) => {
        const point = map(bend);
        const fraction = squared
          ? Math.max(
              0,
              Math.min(
                1,
                ((point[0] - x) * dx + (point[1] - y) * dy) / squared,
              ),
            )
          : 0.5;
        return point.map(
          (value, axis) =>
            value +
            (1 - fraction) * (points[a][axis] - initial[a][axis]) +
            fraction * (points[b][axis] - initial[b][axis]),
        );
      });
      return { ...pipe, viaM };
    }),
    sensors: (model.sensors ?? []).map((sensor) => ({
      ...sensor,
      enuM: sensor.diagram ? map(sensor.diagram) : undefined,
    })),
  };
}
