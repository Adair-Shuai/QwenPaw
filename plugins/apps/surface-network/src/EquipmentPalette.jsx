import { equipment, groups } from "./equipment.js";
import { Icon } from "./Icon.jsx";
import { SymbolMark } from "./SymbolMark.jsx";
const React = window.QwenPaw.host.React;

const common = {
  field: [
    "production-wellhead",
    "injection-wellhead",
    "manifold",
    "junction",
    "gathering-center",
    "network-outlet",
    "valve",
    "flowmeter",
  ],
  station: [
    "separator",
    "dehydrator",
    "compressor",
    "pump",
    "regulator",
    "exchanger",
    "filter",
    "meter",
  ],
};
export const equipmentDragType = "application/x-ugsci-equipment";

export function EquipmentPalette({
  family,
  scheme,
  active,
  choose,
  model,
  selected,
  locate,
}) {
  const [query, setQuery] = React.useState(""),
    [group, setGroup] = React.useState("常用"),
    [tree, setTree] = React.useState(false),
    [objectQuery, setObjectQuery] = React.useState("");
  const term = query.trim().toLowerCase();
  const items =
    group === "常用" && !term
      ? (common[family] ?? common.field).map((type) => equipment[type])
      : Object.values(equipment).filter(
          (item) =>
            (["常用", "全部"].includes(group) || item.group === group) &&
            [item.name, item.tag, item.type, item.group].some((v) =>
              v.toLowerCase().includes(term),
            ),
        );
  return (
    <section className="sn-library" aria-label="建模设备库">
      <header className="sn-library-tabs" role="group" aria-label="建模导航">
        <button aria-pressed={!tree} onClick={() => setTree(false)}>
          元件
        </button>
        <button aria-pressed={tree} onClick={() => setTree(true)}>
          模型树
        </button>
      </header>
      {tree ? (
        <>
          <div className="sn-library-filter">
            <label className="sn-search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="查找模型对象"
                placeholder="名称或编号"
                value={objectQuery}
                onChange={(e) => setObjectQuery(e.target.value)}
              />
            </label>
          </div>
          <div className="sn-library-scroll sn-object-tree">
            {[
              ["设备", model.nodes],
              ["管段", model.pipes],
            ].map(([title, objects]) => (
              <details key={title} open>
                <summary>
                  {title} · {objects.length}
                </summary>
                {objects
                  .filter((o) =>
                    [o.name, o.id, o.from, o.to].some((v) =>
                      v
                        ?.toLowerCase()
                        .includes(objectQuery.trim().toLowerCase()),
                    ),
                  )
                  .map((o) => (
                    <button
                      key={o.id}
                      aria-label={"查找 " + o.id}
                      aria-pressed={o.id === selected}
                      onClick={() => locate(o.id)}
                    >
                      <code>{o.id}</code>
                      <span>{o.name ?? o.from + " → " + o.to}</span>
                    </button>
                  ))}
              </details>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="sn-library-filter">
            <label className="sn-search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="搜索建模设备"
                placeholder="搜索设备或代号"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              aria-label="设备库分类"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            >
              {["常用", "全部", ...groups].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </div>
          <div className="sn-library-scroll">
            <div className="sn-library-items">
              {items.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  draggable
                  aria-label={"放置" + item.name}
                  aria-pressed={active === item.type}
                  title={item.name + " · " + item.tag + "（拖入或点击放置）"}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "copy";
                    e.dataTransfer.setData(equipmentDragType, item.type);
                  }}
                  onClick={() => choose(item.type)}
                >
                  <svg viewBox="-23 -21 46 42" aria-hidden="true">
                    <SymbolMark type={item.type} scheme={scheme} />
                  </svg>
                  <span>{item.name}</span>
                </button>
              ))}
            </div>
            {!items.length && <p className="sn-empty">未找到设备</p>}
          </div>
          <small className="sn-library-foot">拖入图面或点选放置</small>
        </>
      )}
    </section>
  );
}
