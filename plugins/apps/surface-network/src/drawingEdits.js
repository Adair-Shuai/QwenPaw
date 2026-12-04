function nextId(model, prefix) {
  const ids = new Set([...model.nodes, ...model.pipes].map((item) => item.id));
  let number = 1;
  while (ids.has(prefix + String(number).padStart(2, "0"))) number++;
  return prefix + String(number).padStart(2, "0");
}

export function addNode(model, type, name, diagram) {
  const id = nextId(model, "N-");
  return {
    id,
    model: {
      ...model,
      nodes: [...model.nodes, { id, type, name, diagram, enuM: null }],
      cases: model.cases.map((c) => ({
        ...c,
        pressureMPa: { ...c.pressureMPa, [id]: null },
      })),
    },
  };
}

export function addPipe(model, from, to, dn, routing = {}) {
  const id = nextId(model, "P-");
  return {
    id,
    model: {
      ...model,
      pipes: [...model.pipes, { id, from, to, dn, ...routing }],
      cases: model.cases.map((c) => ({
        ...c,
        flow10kSm3d: { ...c.flow10kSm3d, [id]: null },
      })),
    },
  };
}

export function moveNode(model, id, diagram) {
  return {
    ...model,
    nodes: model.nodes.map((n) => (n.id === id ? { ...n, diagram } : n)),
  };
}

export function removal(model, id) {
  const pipes = model.pipes.filter(
    (p) => p.id === id || p.from === id || p.to === id,
  );
  const ids = new Set([id, ...pipes.map((p) => p.id)]);
  const tags = new Set(
    (model.sensors ?? []).filter((s) => ids.has(s.target)).map((s) => s.tag),
  );
  return { ids, pipes, tags };
}

export function removeObject(model, { ids, tags }) {
  function omit(entries, keys) {
    return Object.fromEntries(
      Object.entries(entries).filter(([key]) => !keys.has(key)),
    );
  }
  return {
    ...model,
    nodes: model.nodes.filter((n) => !ids.has(n.id)),
    pipes: model.pipes.filter((p) => !ids.has(p.id)),
    ...(model.sensors && {
      sensors: model.sensors.filter((s) => !tags.has(s.tag)),
    }),
    cases: model.cases.map((c) => ({
      ...c,
      pressureMPa: omit(c.pressureMPa, ids),
      flow10kSm3d: omit(c.flow10kSm3d, ids),
      ...(c.temperatureC && { temperatureC: omit(c.temperatureC, ids) }),
      ...(c.observations && { observations: omit(c.observations, tags) }),
    })),
  };
}
