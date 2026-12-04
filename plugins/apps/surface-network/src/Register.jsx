import { Icon } from "./Icon.jsx";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { equipment, groups } from "./equipment.js";
import { iconSchemeTemplate, validateIconScheme } from "./iconSchemes.js";
import { kitAssetId } from "./networkKit.js";
import {
  disposeGeometryAndMaterials,
  equipmentInstance,
  loadKitAssets,
} from "./networkKitModels.js";
import { SymbolMark } from "./SymbolMark.jsx";
const React = window.QwenPaw.host.React;
function EquipmentView({ type, scheme }) {
  const ref = React.useRef(null),
    [error, setError] = React.useState(""),
    [loading, setLoading] = React.useState(false),
    [shown, setShown] = React.useState(null);
  const assetId = kitAssetId(type, scheme);
  React.useEffect(() => {
    const mount = ref.current;
    const controller = new AbortController();
    let dispose;
    setError("");
    setShown(null);
    setLoading(Boolean(assetId));
    function display(models) {
      if (controller.signal.aborted) {
        disposeGeometryAndMaterials(...models.values());
        return;
      }
      setLoading(false);
      if (assetId && !models.has(assetId) && !equipment[type].path) {
        setError("设备模型暂不可用，可查看二维图例。");
        return;
      }
      const { part } = equipmentInstance(type, scheme, models);
      dispose = mountEquipment(mount, part, setError);
      if (dispose && models.has(assetId)) setShown(assetId);
      if (dispose && assetId && !models.has(assetId))
        setError("设备模型暂不可用，正在显示原三维示意。");
    }
    if (assetId) {
      loadKitAssets([assetId], controller.signal).then(({ models }) =>
        display(models),
      );
    } else {
      display(new Map());
    }
    return () => {
      controller.abort();
      dispose?.();
    };
  }, [type, scheme, assetId]);
  return (
    <div
      className="sn-part-webgl"
      aria-label={equipment[type].name + "三维模型"}
      data-model-asset={shown ?? undefined}
    >
      <div className="sn-part-model" ref={ref} />
      {loading && (
        <span className="sn-part-status" role="status">
          正在载入设备模型…
        </span>
      )}
      {error && (
        <span className="sn-part-status" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

function mountEquipment(mount, model, setError) {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    disposeGeometryAndMaterials(model);
    setError("三维视图需要 WebGL 2");
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  mount.appendChild(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(32, 1, 0.05, 100);
  scene.add(model);
  const box = new T.Box3().setFromObject(model),
    center = box.getCenter(new T.Vector3()),
    size = box.getSize(new T.Vector3()).length();
  const grid = new T.GridHelper(12, 24, 0x728392, 0x8d98a1);
  grid.material.transparent = true;
  grid.material.opacity = 0.33;
  grid.position.y = box.min.y - 0.04;
  scene.add(grid);
  scene.add(new T.HemisphereLight(0xffffff, 0x99a3a9, 2.15));
  const sun = new T.DirectionalLight(0xffffff, 2.6);
  sun.position.set(-4, 7, 5);
  scene.add(sun);
  const ctl = new OrbitControls(camera, renderer.domElement);
  ctl.target.copy(center);
  ctl.maxPolarAngle = Math.PI * 0.85;
  ctl.minDistance = size * 0.54;
  ctl.maxDistance = size * 4.8;
  function resize() {
    const { clientWidth: w, clientHeight: h } = mount;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    draw();
  }
  function draw() {
    renderer.render(scene, camera);
  }
  camera.position
    .copy(center)
    .addScaledVector(new T.Vector3(1.2, 0.83, 1.75).normalize(), size * 1.85);
  ctl.update();
  ctl.addEventListener("change", draw);
  const observer = new ResizeObserver(resize);
  observer.observe(mount);
  resize();
  const lost = (e) => {
    e.preventDefault();
    setError("三维上下文中断，请重新选择设备");
  };
  renderer.domElement.addEventListener("webglcontextlost", lost);
  return () => {
    observer.disconnect();
    ctl.dispose();
    disposeGeometryAndMaterials(scene);
    renderer.domElement.removeEventListener("webglcontextlost", lost);
    renderer.dispose();
    renderer.forceContextLoss();
    mount.replaceChildren();
  };
}
export function Register({ initial = "well", schemes, download }) {
  const [type, choose] = React.useState(initial),
    [query, search] = React.useState(""),
    [schemeMessage, setSchemeMessage] = React.useState(null);
  const indexList = React.useRef(null);
  const schemeFile = React.useRef(null),
    importSequence = React.useRef(0);
  React.useEffect(
    () => () => {
      importSequence.current++;
    },
    [],
  );

  async function importScheme(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    const seq = ++importSequence.current;
    try {
      if (file.size > 256 * 1024) throw Error("方案文件超过 256 KB。");
      const text = await file.text();
      if (seq !== importSequence.current) return;
      const next = validateIconScheme(JSON.parse(text.replace(/^\uFEFF/, "")));
      schemes.add(next);
      setSchemeMessage({ text: "已应用「" + next.name + "」。" });
    } catch (err) {
      if (seq === importSequence.current) {
        const detail =
          err instanceof SyntaxError ? "请选择有效的 JSON 文件。" : err.message;
        setSchemeMessage({ error: true, text: "导入失败 · " + detail });
      }
    }
  }
  React.useLayoutEffect(() => {
    const list = indexList.current,
      active = list.querySelector('[aria-pressed="true"]');
    if (!active) return;
    const row = active.getBoundingClientRect(),
      pane = list.getBoundingClientRect();
    if (row.top < pane.top || row.bottom > pane.bottom)
      list.scrollTop += row.top - pane.top - list.clientHeight * 0.35;
  }, [type, query]);
  const item = equipment[type],
    matches = Object.values(equipment).filter((e) =>
      (e.name + e.tag + e.group)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );
  return (
    <section className="sn-library" aria-label="设备图册">
      <header className="sn-page-head">
        <div>
          <div className="sn-context">
            <Icon name="register" />
            工程资料
          </div>
          <h2>设备图册</h2>
        </div>
        <span className="sn-library-count">
          {groups.length} 个分类 · {Object.keys(equipment).length} 类设备
        </span>
      </header>
      <div className="sn-icon-scheme">
        <div className="sn-icon-scheme-controls">
          <label>
            图标方案
            <select
              value={schemes.current.id}
              onChange={(e) => {
                setSchemeMessage(null);
                schemes.select(e.target.value);
              }}
            >
              {schemes.options.map((scheme) => (
                <option key={scheme.id} value={scheme.id}>
                  {scheme.name}
                </option>
              ))}
            </select>
          </label>
          <div className="sn-icon-scheme-actions">
            <button onClick={() => schemeFile.current.click()}>
              <Icon name="upload" />
              导入图标方案
            </button>
            <button
              onClick={() =>
                download(
                  "设备图标方案模板.json",
                  JSON.stringify(iconSchemeTemplate(), null, 2),
                  "application/json",
                )
              }
            >
              <Icon name="download" />
              下载方案模板
            </button>
          </div>
          <input
            ref={schemeFile}
            type="file"
            hidden
            accept=".json,application/json"
            aria-label="图标方案文件"
            onChange={importScheme}
          />
        </div>
        {schemeMessage && (
          <p role={schemeMessage.error ? "alert" : "status"}>
            {schemeMessage.text}
          </p>
        )}
        {!schemes.saved && (
          <p role="alert">浏览器无法保存当前方案，本次打开期间仍可使用。</p>
        )}
      </div>
      <div className="sn-register">
        <nav aria-label="设备分类">
          <div className="sn-index-head">
            <h3>设备索引</h3>
            <label className="sn-search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="查找设备"
                placeholder="名称或代号"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          <div className="sn-index-scroll" ref={indexList}>
            {groups.map((group) => {
              const rows = matches.filter((e) => e.group === group);
              return (
                rows.length > 0 && (
                  <div key={group}>
                    <h3>{group}</h3>
                    {rows.map((e) => (
                      <button
                        key={e.type}
                        aria-pressed={type === e.type}
                        onClick={() => choose(e.type)}
                      >
                        <svg viewBox="-18 -16 36 32" aria-hidden="true">
                          <SymbolMark type={e.type} scheme={schemes.current} />
                        </svg>
                        {e.name}
                        <code>{e.tag}</code>
                      </button>
                    ))}
                  </div>
                )
              );
            })}
            {!matches.length && <p className="sn-empty">无匹配设备</p>}
          </div>
        </nav>
        <article>
          <header>
            <div>
              <small>{item.group}</small>
              <h3>{item.name}</h3>
            </div>
            <code>{item.tag}</code>
          </header>
          <div className="sn-plates">
            <figure>
              <figcaption>
                <Icon name="diagram" />
                二维图例
              </figcaption>
              <svg
                className="sn-drawing"
                viewBox="-38 -32 76 64"
                aria-label={item.name + "二维符号"}
              >
                <path
                  d="M-35 0H35M0 -29V29"
                  fill="none"
                  stroke="#b6bdbf"
                  strokeDasharray="3 1 .5 1"
                  strokeWidth=".28"
                />
                <SymbolMark type={type} scheme={schemes.current} />
              </svg>
            </figure>
            <figure>
              <figcaption>
                <Icon name="cube" />
                三维外形
              </figcaption>
              <EquipmentView type={type} scheme={schemes.current} />
            </figure>
          </div>
          <dl className="sn-spec">
            <dt>结构特征</dt>
            <dd>{item.detail}</dd>
            <dt>尺寸说明</dt>
            <dd>示意外形，非比例绘制</dd>
          </dl>
        </article>
      </div>
    </section>
  );
}
