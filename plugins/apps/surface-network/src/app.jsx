import { EzWorkspace } from "./EzWorkspace.jsx";
import { DataTables } from "./MeasurementPanel.jsx";
import { Inspector } from "./Inspector.jsx";
import { Register } from "./Register.jsx";
import { Icon } from "./Icon.jsx";
import { useIconSchemes } from "./iconSchemes.js";
import {
  blankModel,
  drawingFamilies,
  persistDrawing,
  readDrawings,
} from "./drawingLibrary.js";
import { validate, scale, palette, csv, pipeDiagramCenter } from "./model.js";
import { Diagram } from "./Diagram.jsx";
import { Spatial } from "./Spatial.jsx";
import css from "./style.css";
import drawingStyles from "./drawing.css";
import workspaceStyles from "./modeling.css";
const Q = window.QwenPaw,
  React = Q.host.React;
function download(name, body, type) {
  const url = URL.createObjectURL(new Blob([body], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function App() {
  const agentId = Q.host.useSelectedAgent?.()?.id ?? "default";
  const iconSchemes = useIconSchemes();
  return (
    <Workbench key={agentId} agentId={agentId} iconSchemes={iconSchemes} />
  );
}
function Workbench({ agentId, iconSchemes }) {
  const prefix =
    "surface-network.drawings.v1." + encodeURIComponent(agentId) + "/";
  const [library] = React.useState(() => readDrawings(prefix)),
    [documents, setDocuments] = React.useState(library.docs),
    [drawingId, setDrawingId] = React.useState("field"),
    [model, setModel] = React.useState(library.docs[0].initial),
    [view, setView] = React.useState("2D"),
    [ci, setCi] = React.useState(0);
  const drawing = documents.find((doc) => doc.id === drawingId);
  const [newName, setNewName] = React.useState(null),
    [unsaved, setUnsaved] = React.useState({});
  const hasUnsaved = Object.keys(unsaved).length > 0;
  React.useEffect(() => {
    if (!hasUnsaved) return;
    function warnBeforeLeaving(event) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnsaved]);
  const [expandedSpatial, setExpandedSpatial] = React.useState(false);
  const lastOpened = React.useRef({});
  const [metric, setMetric] = React.useState("pressure"),
    [selected, setSelected] = React.useState(
      () =>
        model.pipes.find((p) => p.id === "P-05")?.id ??
        model.pipes[0]?.id ??
        model.nodes[0]?.id ??
        null,
    ),
    [error, setError] = React.useState("");
  const [sensorTag, setSensorTag] = React.useState(null),
    [locate, setLocate] = React.useState(null),
    [showSensors, setShowSensors] = React.useState(true);
  const [section, setSection] = React.useState(
      Q.host.fetch ? "opening" : "plan",
    ),
    [project, setProject] = React.useState(undefined),
    [registerType, setRegisterType] = React.useState("well");
  const [ezFiles, setEzFiles] = React.useState([]),
    [focused, setFocused] = React.useState(false);
  const revisions = React.useRef(new Map()),
    file = React.useRef(null),
    importSequence = React.useRef(0),
    focusButton = React.useRef(null),
    content = React.useRef(null);
  React.useEffect(() => {
    if (!Q.host.fetch) return;
    let active = true;
    async function restoreProject() {
      try {
        const r = await Q.host.fetch(
          "/surface-network/ezwalker?agent_id=" + encodeURIComponent(agentId),
        );
        if (!r.ok) throw Error("无法读取本机工区");
        const saved = await r.json();
        if (!active) return;
        setProject((current) => (current === undefined ? saved : current));
        setSection((current) =>
          current === "opening" ? (saved ? "overview" : "plan") : current,
        );
      } catch {
        if (active)
          setSection((current) =>
            current === "opening" ? "overview" : current,
          );
      }
    }
    restoreProject();
    return () => {
      active = false;
    };
  }, [agentId]);
  const pick = React.useCallback((id) => {
    setSelected(id);
    setSensorTag(null);
  }, []);
  const pickSensor = React.useCallback((s) => {
    setSelected(s.target);
    setSensorTag(s.tag);
    setShowSensors(true);
  }, []);
  function locateObject(id) {
    pick(id);
    const node = model.nodes.find((n) => n.id === id);
    if (node) setLocate([...node.diagram]);
    else {
      const pipe = model.pipes.find((p) => p.id === id);
      if (!pipe) return;
      setLocate(
        pipeDiagramCenter(
          pipe,
          model.nodes.find((n) => n.id === pipe.from).diagram,
          model.nodes.find((n) => n.id === pipe.to).diagram,
        ),
      );
    }
  }
  function save(doc, next) {
    try {
      persistDrawing(prefix, doc, next);
      setUnsaved((current) => {
        if (!current[doc.id]) return current;
        const remaining = { ...current };
        delete remaining[doc.id];
        return remaining;
      });
    } catch (err) {
      setUnsaved((current) => ({
        ...current,
        [doc.id]: err.name === "Error" ? err.message : "本机存储写入失败。",
      }));
    }
  }
  function applyReadings(next, nextSelection = selected) {
    const revision = revisions.current.get(drawingId) ?? {
      past: [],
      future: [],
    };
    revision.past = [...revision.past.slice(-49), { model, selected }];
    revision.future = [];
    revision.model = next;
    revisions.current.set(drawingId, revision);
    save(drawing, next);
    setModel(next);
    if (nextSelection !== selected) pick(nextSelection);
  }
  const revision = revisions.current.get(drawingId);
  function travel(from, to) {
    const entry = revision?.[from].pop();
    if (!entry) return;
    revision[to].push({ model, selected });
    revision.model = entry.model;
    save(drawing, entry.model);
    setModel(entry.model);
    pick(entry.selected);
  }
  const navigate = React.useCallback((next) => {
    setSection(next);
    setFocused(false);
    setError("");
    setNewName(null);
    if (content.current) content.current.scrollTop = 0;
  }, []);
  const changeProjectPage = React.useCallback(
    (page) => {
      navigate(page === "objects" ? "ez" : "overview");
    },
    [navigate],
  );
  function changeDrawing(next) {
    if (!next) return;
    navigate("plan");
    if (drawingId === next.id) return;
    lastOpened.current[next.family] = next.id;
    setDrawingId(next.id);
    setLocate(null);
    const current = revisions.current.get(next.id)?.model ?? next.initial;
    setModel(current);
    setCi(0);
    pick(
      (next.id === "field" && current.pipes.find((p) => p.id === "P-05")?.id) ||
        current.pipes[0]?.id ||
        current.nodes[0]?.id ||
        null,
    );
  }
  function addDocument(next, family) {
    const doc = { id: crypto.randomUUID(), family, initial: next };
    save(doc, next);
    setDocuments((items) => [...items, doc]);
    setView("2D");
    changeDrawing(doc);
  }
  React.useEffect(() => {
    if (!focused) return;
    function escape(e) {
      if (
        e.key !== "Escape" ||
        e.target.closest?.(".sn-editor[data-gesture='true']") ||
        (e.target !== window &&
          e.target !== document.body &&
          !content.current?.contains(e.target))
      )
        return;
      // Consume Escape inside the expanded drawing before the app center closes the app.
      e.preventDefault();
      e.stopImmediatePropagation();
      setFocused(false);
      focusButton.current?.focus();
    }
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [focused]);
  async function open(e) {
    const files = Array.from(e.target.files),
      f = files[0];
    e.target.value = "";
    if (!f) return;
    const seq = ++importSequence.current;
    if (files.some((v) => /\.(wlkx|wlp|db|package)$/i.test(v.name))) {
      setEzFiles(files);
      navigate("ez");
      return;
    }
    try {
      if (files.length !== 1) throw Error("请选择一个 JSON 模型");
      if (f.size > 5 * 1024 * 1024) throw Error("文件超过 5 MB");
      const next = validate(JSON.parse(await f.text()));
      if (seq !== importSequence.current) return;
      addDocument(next, "imported");
    } catch (err) {
      if (seq === importSequence.current) setError("导入失败 · " + err.message);
    }
  }
  const drawingKey = drawingId;
  const c = model.cases[ci],
    colors = scale(model, c, metric),
    View = view === "2D" ? Diagram : Spatial;
  const plotActions = (
    <button
      ref={focusButton}
      className="sn-icon-button"
      title={focused ? "还原工作台（Esc）" : "放大图面"}
      aria-label={focused ? "还原工作台" : "放大图面"}
      aria-pressed={focused}
      onClick={() => {
        setFocused((v) => !v);
        if (content.current) content.current.scrollTop = 0;
      }}
    >
      <Icon name={focused ? "collapse" : "expand"} />
    </button>
  );
  const plan = section === "plan";
  const projectPage = section === "overview" || section === "ez";
  return (
    <main className="sn-app" aria-label="地面管网">
      <style>{css + drawingStyles + workspaceStyles}</style>
      <div className="sn-layout" data-focus={focused} data-modeling={plan}>
        <div className="sn-rail">
          <div className="sn-brand">
            <span className="sn-brand-mark">
              <Icon name="network" />
            </span>
            <h1>地面管网</h1>
          </div>
          <nav className="sn-nav" aria-label="工程导航">
            <div className="sn-nav-group">
              <h2>工程图纸</h2>
              {project && (
                <button
                  aria-pressed={section === "overview"}
                  onClick={() => navigate("overview")}
                >
                  <Icon name="network" />
                  工区总图
                </button>
              )}
              {Object.entries(drawingFamilies)
                .filter(([family]) =>
                  documents.some((doc) => doc.family === family),
                )
                .map(([family, title]) => (
                  <button
                    key={title}
                    aria-pressed={plan && drawing.family === family}
                    onClick={() =>
                      changeDrawing(
                        documents.find(
                          (doc) => doc.id === lastOpened.current[family],
                        ) ?? documents.find((doc) => doc.family === family),
                      )
                    }
                  >
                    <Icon name={family === "imported" ? "file" : family} />
                    {title}
                  </button>
                ))}
            </div>
            <div className="sn-nav-group">
              <h2>工程资料</h2>
              <button
                aria-pressed={section === "ez"}
                onClick={() => navigate("ez")}
              >
                <Icon name="folder" />
                eZWalker 工区
              </button>
              <button
                aria-pressed={section === "register"}
                onClick={() => navigate("register")}
              >
                <Icon name="register" />
                设备图册
              </button>
            </div>
          </nav>
          <div className="sn-files">
            <h2>模型文件</h2>
            <input
              type="file"
              multiple
              hidden
              accept=".json,.wlkx,.wlp,.db,.package"
              aria-label="管网模型文件"
              ref={file}
              onChange={open}
            />
            <button onClick={() => file.current.click()}>
              <Icon name="upload" />
              导入模型
            </button>
            <button
              disabled={projectPage || section === "opening"}
              onClick={() =>
                download(
                  model.name + "-管网模型.json",
                  JSON.stringify(model, null, 2),
                  "application/json",
                )
              }
            >
              <Icon name="download" />
              导出模型
            </button>
            <button
              disabled={projectPage || section === "opening"}
              onClick={() =>
                download(
                  c.name + "-管段.csv",
                  csv(model, c),
                  "text/csv;charset=utf-8",
                )
              }
            >
              <Icon name="table" />
              导出工况 CSV
            </button>
          </div>
        </div>
        <div className="sn-content" ref={content}>
          {error && (
            <p className="sn-notice sn-error" role="alert">
              {error}
            </p>
          )}
          {library.warning && <p role="alert">{library.warning}</p>}
          {Object.entries(unsaved).map(([id, reason]) => {
            const doc = documents.find((item) => item.id === id);
            if (!doc) return null;
            const draft = revisions.current.get(id)?.model ?? doc.initial;
            return (
              <div className="sn-notice sn-error" role="alert" key={id}>
                {draft.name} 尚未保存。{reason}
                <button onClick={() => save(doc, draft)}>重试保存</button>
                <button onClick={() => download(draft.name + ".json", JSON.stringify(draft, null, 2), "application/json")}>导出草稿</button>
              </div>
            );
          })}
          {(projectPage || project) && (
            <EzWorkspace
              visible={projectPage}
              plotActions={plotActions}
              initialInfo={project}
              page={section === "ez" ? "objects" : "overview"}
              onPageChange={changeProjectPage}
              onProjectChange={setProject}
              files={ezFiles}
              onFiles={setEzFiles}
              agentId={agentId}
              model={model}
              apply={applyReadings}
            />
          )}
          {section === "opening" ? (
            <p className="sn-empty" role="status">
              正在打开本机工区…
            </p>
          ) : projectPage ? null : section === "register" ? (
            <Register
              initial={registerType}
              schemes={iconSchemes}
              download={download}
            />
          ) : (
            <>
              <header className="sn-page-head sn-summary">
                <div>
                  <div className="sn-context">
                    <Icon name="folder" />
                    <select
                      aria-label="当前模型"
                      value={drawingId}
                      onChange={(e) =>
                        changeDrawing(
                          documents.find((doc) => doc.id === e.target.value),
                        )
                      }
                    >
                      {documents
                        .filter((doc) => doc.family === drawing.family)
                        .map((doc) => (
                          <option key={doc.id} value={doc.id}>
                            {doc.initial.name}
                          </option>
                        ))}
                    </select>
                    <span className="sn-source">{model.source}</span>
                  </div>
                  <h2>{drawingFamilies[drawing.family]}</h2>
                </div>
                <div className="sn-project-actions">
                  <button
                    type="button"
                    className="sn-new-model"
                    aria-expanded={newName !== null}
                    onClick={() => setNewName(newName === null ? "" : null)}
                  >
                    <Icon name="plus" />
                    新建模型
                  </button>
                  <label className="sn-case">
                    运行工况
                    <select value={ci} onChange={(e) => setCi(+e.target.value)}>
                      {model.cases.map((s, i) => (
                        <option value={i} key={i}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </header>
              {newName !== null && (
                <form
                  className="sn-new-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newName.trim())
                      addDocument(
                        blankModel(newName.trim(), model.standard),
                        drawing.family === "imported"
                          ? "field"
                          : drawing.family,
                      );
                  }}
                >
                  <label>
                    模型名称{" "}
                    <input
                      autoFocus
                      required
                      maxLength={96}
                      value={newName}
                      placeholder="输入新模型名称"
                      onChange={(e) => setNewName(e.target.value)}
                    />
                  </label>
                  <button className="sn-primary" disabled={!newName.trim()}>
                    创建空白模型
                  </button>
                  <button type="button" onClick={() => setNewName(null)}>
                    取消
                  </button>
                </form>
              )}
              <div className="sn-grid">
                <section className="sn-panel sn-plot" aria-label="管网视图">
                  <header className="sn-plot-head">
                    <div className="sn-tabs" role="group" aria-label="图纸视图">
                      {[
                        ["2D", "二维工艺图", "diagram"],
                        ["3D", "三维空间图", "cube"],
                      ].map(([v, t, icon]) => (
                        <button
                          key={v}
                          aria-pressed={v === view}
                          onClick={() => setView(v)}
                        >
                          <Icon name={icon} />
                          {t}
                        </button>
                      ))}
                    </div>
                    <div className="sn-plot-tools">
                      {view === "3D" && (
                        <div
                          className="sn-tabs"
                          role="group"
                          aria-label="三维布置"
                        >
                          <button
                            aria-pressed={!expandedSpatial}
                            onClick={() => setExpandedSpatial(false)}
                          >
                            ENU 坐标
                          </button>
                          <button
                            aria-pressed={expandedSpatial}
                            onClick={() => setExpandedSpatial(true)}
                          >
                            展开排布
                          </button>
                        </div>
                      )}
                      <label className="sn-meas-toggle">
                        <input
                          type="checkbox"
                          checked={showSensors}
                          onChange={(e) => setShowSensors(e.target.checked)}
                        />
                        测点位号
                      </label>
                      <select
                        aria-label="管段着色"
                        value={metric}
                        onChange={(e) => setMetric(e.target.value)}
                      >
                        <option value="pressure">平均端压</option>
                        <option value="flow">流量绝对值</option>
                      </select>
                      {plotActions}
                    </div>
                  </header>
                  <div className="sn-canvas">
                    <View
                      key={drawingKey}
                      {...{
                        model,
                        c,
                        colors,
                        selected,
                        onPick: pick,
                        showSensors,
                        sensorTag,
                        onSensor: pickSensor,
                        iconScheme: iconSchemes.current,
                        expanded: expandedSpatial,
                        family: drawing.family,
                        locate,
                        onLocate: locateObject,
                        apply: applyReadings,
                        undo: revision?.past.length
                          ? () => travel("past", "future")
                          : undefined,
                        redo: revision?.future.length
                          ? () => travel("future", "past")
                          : undefined,
                      }}
                    />
                  </div>
                  <div className="sn-legend">
                    <div>
                      <span>
                        {metric === "pressure"
                          ? "平均端压 / MPa(a)"
                          : "流量 / 万标方·日⁻¹"}
                      </span>
                      <b>{colors.lo?.toFixed(2) ?? "—"}</b>
                      {colors.lo !== null && (
                        <i>
                          {palette.map((v) => (
                            <u key={v} style={{ background: v }} />
                          ))}
                        </i>
                      )}
                      {colors.hi !== null && <b>{colors.hi.toFixed(2)}</b>}
                    </div>
                    <span>
                      {view === "2D"
                        ? "箭头示流向 · 虚线示停流 · 点线示待录入流量"
                        : `${
                            expandedSpatial ? "示意位置" : "局部 ENU（m）"
                          } · 拖动旋转 / 滚轮缩放`}
                    </span>
                  </div>
                </section>
                <Inspector
                  key={drawingKey}
                  {...{
                    model,
                    c,
                    selected,
                    sensorTag,
                    pick: locateObject,
                    apply: applyReadings,
                  }}
                  openRegister={(type) => {
                    setRegisterType(type);
                    navigate("register");
                  }}
                />
              </div>
              <DataTables
                key={drawingKey}
                {...{
                  model,
                  c,
                  selected,
                  onPick: locateObject,
                  sensorTag,
                  onSensor: (s) => {
                    locateObject(s.target);
                    if (s.diagram) setLocate([...s.diagram]);
                    pickSensor(s);
                  },
                  apply: applyReadings,
                  download,
                }}
              />
              <footer className="sn-sheet-footer">
                <span>
                  {model.nodes.length} 个节点 · {model.pipes.length} 条管段
                </span>
                <span>气量标况　{model.standard}</span>
              </footer>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
Q.registerRoutes("surface-network", [
  {
    path: "/apps/surface-network",
    component: App,
    label: "地面管网",
    icon: "◇",
  },
]);
