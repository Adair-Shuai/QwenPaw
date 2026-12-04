import { Icon } from "./Icon.jsx";
import { numberText } from "./MeasurementPanel.jsx";
import { comparison, quantities, pressureDifference } from "./measurements.js";
import { kinds, flowEnds } from "./model.js";
import { ModelCheck, ModelProperties } from "./ModelProperties.jsx";
const React = window.QwenPaw.host.React;

function Row({ label, children }) {
  return (
    <div className="sn-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
export function Inspector({
  model,
  c,
  selected,
  sensorTag,
  pick,
  openRegister,
  apply,
}) {
  const [panel, setPanel] = React.useState("properties"),
    [edit, setEdit] = React.useState(null);
  const editKey = JSON.stringify([selected, model.cases.indexOf(c)]);
  const editing = edit === editKey;
  React.useEffect(() => {
    setEdit(null);
  }, [model]);
  React.useEffect(() => {
    setEdit(null);
    setPanel("properties");
  }, [selected, c.name, sensorTag]);
  const pipe = model.pipes.find((p) => p.id === selected);
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const node = byId.get(selected);
  const sensor = model.sensors?.find((s) => s.tag === sensorTag);
  const reading = sensor && comparison(model, c, sensor);
  const q = pipe && c.flow10kSm3d[pipe.id];
  const pressure = node && c.pressureMPa[node.id];
  const difference = pipe ? pressureDifference(pipe, c) : null;
  const links = pipe
    ? [pipe.from, pipe.to]
    : model.pipes
        .filter((p) => p.from === selected || p.to === selected)
        .map((p) => p.id);
  return (
    <aside className="sn-panel sn-inspector" aria-label="对象属性">
      <header className="sn-pane-head">
        <div className="sn-tabs" role="group" aria-label="模型面板">
          <button
            aria-pressed={panel === "properties"}
            onClick={() => setPanel("properties")}
          >
            <Icon name="properties" />
            对象属性
          </button>
          <button
            aria-pressed={panel === "check"}
            onClick={() => setPanel("check")}
          >
            <Icon name="check" />
            模型检查
          </button>
        </div>
      </header>
      {panel === "check" ? (
        <ModelCheck
          model={model}
          c={c}
          select={(id) => {
            pick(id);
            setPanel("properties");
          }}
        />
      ) : !pipe && !node ? (
        <p className="sn-empty">请选择元件、管段或测点。</p>
      ) : (
        <div className="sn-detail" aria-live="polite">
          <div className="sn-object-type">
            <code className="sn-code">{selected}</code>
            <small>{pipe ? "管段" : kinds[node?.type]}</small>
          </div>
          <h3>
            {pipe
              ? byId.get(pipe.from).name + " — " + byId.get(pipe.to).name
              : node.name}
          </h3>
          {editing ? (
            <ModelProperties
              key={editKey}
              {...{ model, c, node, pipe, apply }}
              close={() => setEdit(null)}
            />
          ) : (
            <>
              <button
                className="sn-edit-params"
                onClick={() => setEdit(editKey)}
              >
                <Icon name="adjustments" />
                编辑参数
              </button>
              {sensor && (
                <section className="sn-instrument">
                  <h4>
                    测点校核 <code>{sensor.tag}</code>
                  </h4>
                  <dl>
                    <Row label="测量量">{quantities[sensor.kind].name}</Row>
                    <Row label="实测值">
                      {numberText(reading.measured?.value)}{" "}
                      {quantities[sensor.kind].unit}
                    </Row>
                    <Row label="模型值">
                      {numberText(reading.predicted)}{" "}
                      {quantities[sensor.kind].unit}
                    </Row>
                    <Row label="偏差">
                      {numberText(reading.delta)}{" "}
                      {sensor.kind === "pressure"
                        ? "MPa"
                        : quantities[sensor.kind].unit}
                    </Row>
                    <Row label="状态">{reading.status}</Row>
                    <Row label="实测来源">
                      {reading.measured?.source ?? "—"}
                    </Row>
                  </dl>
                </section>
              )}
              <div className="sn-reading">
                <small>{pipe ? "管段流量" : "节点绝压"}</small>
                <strong>
                  {pipe
                    ? q === null
                      ? "待录入"
                      : Math.abs(q).toFixed(1)
                    : pressure === null
                    ? "待录入"
                    : pressure.toFixed(2)}{" "}
                  <em>{pipe ? "万标方/日" : "MPa(a)"}</em>
                </strong>
              </div>
              <dl>
                {pipe ? (
                  <>
                    <Row label="流动方向">
                      {q === null
                        ? "待录入流量"
                        : q
                        ? flowEnds(pipe, c).join(" → ")
                        : "停流"}
                    </Row>
                    <Row label="公称直径">DN {pipe.dn}</Row>
                    {pipe.lengthM != null && (
                      <Row label="管长">{pipe.lengthM} m</Row>
                    )}
                    {pipe.roughnessMm != null && (
                      <Row label="绝对粗糙度">{pipe.roughnessMm} mm</Row>
                    )}
                    {pipe.fromPort != null && (
                      <Row label="起点接口">
                        {pipe.from} · {pipe.fromPort + 1}
                      </Row>
                    )}
                    {pipe.toPort != null && (
                      <Row label="终点接口">
                        {pipe.to} · {pipe.toPort + 1}
                      </Row>
                    )}
                    <Row label="参考起点绝压">
                      {c.pressureMPa[pipe.from]?.toFixed(2) ?? "—"} MPa(a)
                    </Row>
                    <Row label="参考终点绝压">
                      {c.pressureMPa[pipe.to]?.toFixed(2) ?? "—"} MPa(a)
                    </Row>
                    <Row label="起点减终点">
                      {difference?.toFixed(2) ?? "—"} MPa
                    </Row>
                  </>
                ) : (
                  ["东向坐标", "北向坐标", "高程"].map((label, i) => (
                    <Row key={label} label={label}>
                      {node.enuM ? node.enuM[i] + " m" : "待录入"}
                    </Row>
                  ))
                )}
              </dl>
              <h4 className="sn-link-title">
                {pipe ? "关联节点" : "相连管段"}
              </h4>
              <div className="sn-chips">
                {links.map((id) => (
                  <button
                    key={id}
                    aria-label={id + " ↗"}
                    onClick={() => pick(id)}
                  >
                    <code>{id}</code>
                    <Icon name="arrow" />
                  </button>
                ))}
              </div>
              {node && (
                <button
                  className="sn-manual"
                  onClick={() => openRegister(node.type)}
                >
                  <Icon name="register" />
                  查看设备图例
                </button>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  );
}
