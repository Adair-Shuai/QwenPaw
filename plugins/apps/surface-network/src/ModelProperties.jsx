import { validate } from "./model.js";
import { modelPorts, occupiedPort } from "./networkKit.js";
const React = window.QwenPaw.host.React;

function Numeric({ label, name, value, required }) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        name={name}
        defaultValue={value ?? ""}
        required={required}
        placeholder={required ? undefined : "待录入"}
      />
    </label>
  );
}

function PortField({ label, node, index, model, pipe, name }) {
  return (
    <label>
      {label} · {node.id}
      <select name={name} defaultValue={index ?? ""}>
        <option value="">自动选择</option>
        {modelPorts(node.type).map((port, i) => (
          <option
            key={i}
            value={i}
            disabled={occupiedPort(model.pipes, node.id, i, pipe.id)}
          >
            {i + 1} · {port.role}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ModelProperties({ model, c, node, pipe, apply, close }) {
  const [error, setError] = React.useState("");
  function save(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const num = (name) =>
      data.get(name) === "" ? null : Number(data.get(name));
    try {
      const next = { ...model };
      const values = { ...c };
      if (node) {
        const coords = ["east", "north", "up"].map(num);
        if (coords.some((v) => v !== null) && !coords.every(Number.isFinite))
          throw Error("请填写完整的东、北、高坐标，或同时留空。");
        const updated = {
          ...node,
          name: data.get("name").trim(),
          enuM: coords[0] === null ? null : coords,
        };
        next.nodes = model.nodes.map((n) => (n.id === node.id ? updated : n));
        values.pressureMPa = { ...c.pressureMPa, [node.id]: num("pressure") };
        if (num("pressure") !== null && num("pressure") <= 0)
          throw Error("节点绝压须大于零。");
        values.temperatureC = { ...c.temperatureC };
        const temperature = num("temperature");
        if (temperature === null) {
          delete values.temperatureC[node.id];
          if (!Object.keys(values.temperatureC).length) delete values.temperatureC;
        } else values.temperatureC[node.id] = temperature;
      } else {
        const updated = { ...pipe, dn: num("dn") };
        for (const key of ["lengthM", "roughnessMm", "fromPort", "toPort"]) {
          if (num(key) === null) delete updated[key];
          else updated[key] = num(key);
        }
        next.pipes = model.pipes.map((p) => (p.id === pipe.id ? updated : p));
        values.flow10kSm3d = { ...c.flow10kSm3d, [pipe.id]: num("flow") };
      }
      next.cases = model.cases.map((current) =>
        current === c ? values : current,
      );
      apply(validate(next));
      close();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <form className="sn-property-form" onSubmit={save}>
      {node ? (
        <>
          <label>
            设备名称
            <input
              name="name"
              defaultValue={node.name}
              required
              maxLength={96}
            />
          </label>
          <fieldset>
            <legend>空间坐标 · m</legend>
            {["东向 E", "北向 N", "高程 U"].map((label, i) => (
              <Numeric
                key={label}
                label={label}
                name={["east", "north", "up"][i]}
                value={node.enuM?.[i]}
              />
            ))}
          </fieldset>
        </>
      ) : (
        <>
          <Numeric label="公称直径 DN" name="dn" value={pipe.dn} required />
          <Numeric label="管长 (m)" name="lengthM" value={pipe.lengthM} />
          <Numeric
            label="绝对粗糙度 (mm)"
            name="roughnessMm"
            value={pipe.roughnessMm}
          />
          {["from", "to"].map((end, i) => (
            <PortField
              key={end}
              label={i ? "终点接口" : "起点接口"}
              name={end + "Port"}
              node={model.nodes.find((n) => n.id === pipe[end])}
              index={pipe[end + "Port"]}
              model={model}
              pipe={pipe}
            />
          ))}
        </>
      )}
      <fieldset>
        <legend>{c.name}</legend>
        {node ? (
          <>
            <Numeric
              label="节点绝压 (MPa(a))"
              name="pressure"
              value={c.pressureMPa[node.id]}
            />
            <Numeric
              label="节点温度 (°C)"
              name="temperature"
              value={c.temperatureC?.[node.id]}
            />
          </>
        ) : (
          <Numeric
            label="有符号流量 (万标方/日)"
            name="flow"
            value={c.flow10kSm3d[pipe.id]}
          />
        )}
      </fieldset>
      {error && (
        <p className="sn-form-error" role="alert">
          {error}
        </p>
      )}
      <div className="sn-form-actions">
        <button className="sn-primary">应用参数</button>
        <button type="button" onClick={close}>
          取消编辑
        </button>
      </div>
    </form>
  );
}

function topology(model) {
  const adjacent = new Map(model.nodes.map((n) => [n.id, []]));
  for (const p of model.pipes) {
    adjacent.get(p.from).push(p.to);
    adjacent.get(p.to).push(p.from);
  }
  const seen = new Set(),
    components = [];
  for (const n of model.nodes) {
    if (seen.has(n.id)) continue;
    const queue = [n.id];
    seen.add(n.id);
    for (let i = 0; i < queue.length; i++) {
      for (const other of adjacent.get(queue[i])) {
        if (!seen.has(other)) {
          seen.add(other);
          queue.push(other);
        }
      }
    }
    components.push(queue);
  }
  return components;
}

export function ModelCheck({ model, c, select }) {
  const components = React.useMemo(
    () => topology(model),
    [model.nodes, model.pipes],
  );
  const groups = [
    ["孤立设备", components.filter((g) => g.length === 1).map((g) => g[0])],
    [
      "节点缺少绝压",
      model.nodes.filter((n) => c.pressureMPa[n.id] == null).map((n) => n.id),
    ],
    [
      "管段缺少流量",
      model.pipes.filter((p) => c.flow10kSm3d[p.id] == null).map((p) => p.id),
    ],
    ["设备缺少三维坐标", model.nodes.filter((n) => !n.enuM).map((n) => n.id)],
  ];
  const networks = components.filter((g) => g.length > 1);
  if (networks.length > 1)
    groups.unshift(["独立连接的子网", networks.map((g) => g[0])]);
  const count = groups.reduce((n, [, ids]) => n + ids.length, 0);
  return (
    <section className="sn-check-body" aria-label="模型检查结果">
      <h3>
        {model.nodes.length
          ? count
            ? count + " 项待检查"
            : "模型检查通过"
          : "模型为空"}
      </h3>
      <p>
        {model.nodes.length} 个设备 · {model.pipes.length} 条管段 ·{" "}
        {components.length} 个连通分量
      </p>
      {model.nodes.length === 0 ? (
        <p>放置设备后即可检查管网。</p>
      ) : (
        groups
          .filter(([, ids]) => ids.length)
          .map(([label, ids]) => (
            <details key={label} open>
              <summary>
                {label} <b>{ids.length}</b>
              </summary>
              <div className="sn-chips">
                {ids.map((id) => (
                  <button key={id} onClick={() => select(id)}>
                    {id}
                  </button>
                ))}
              </div>
            </details>
          ))
      )}
    </section>
  );
}
