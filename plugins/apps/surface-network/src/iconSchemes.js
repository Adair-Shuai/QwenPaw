import { equipment } from "./equipment.js";
import { networkKit } from "./networkKit.js";

const React = window.QwenPaw.host.React;
const storageKey = "surface-network.icon-schemes.v1";
const builtInSchemes = [
  { id: "engineering", name: "工艺线稿" },
  { id: "tags", name: "代号简图" },
  networkKit,
];
const defaultState = { selectedId: builtInSchemes[0].id, custom: [] };

export function iconSchemeTemplate() {
  return {
    version: 1,
    id: "my-icons",
    name: "我的图标方案",
    symbols: Object.fromEntries(
      Object.values(equipment)
        .filter((item) => item.path)
        .map((item) => [item.type, item.path]),
    ),
  };
}

export function validateIconScheme(value) {
  const { version, id, name, symbols } = value ?? {};
  if (
    version !== 1 ||
    typeof id !== "string" ||
    !/^[a-z][a-z0-9-]{0,39}$/.test(id) ||
    builtInSchemes.some((scheme) => scheme.id === id) ||
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 40
  ) {
    throw Error("请填写有效的方案版本、编号和名称。");
  }
  if (!symbols || typeof symbols !== "object" || Array.isArray(symbols)) {
    throw Error("请在 symbols 中填写设备类型和 SVG 路径。");
  }
  const paths = Object.entries(symbols);
  if (!paths.length) throw Error("方案至少需要一个设备图标。");
  for (const [type, path] of paths) {
    if (!Object.hasOwn(equipment, type)) throw Error("未知设备类型 " + type);
    if (
      typeof path !== "string" ||
      path.length > 8000 ||
      !/^[Mm]\s*[-+.\d][MmZzLlHhVvCcSsQqTtAaEe\s\d+.,-]*$/.test(path.trim())
    ) {
      throw Error(type + " 的 SVG 路径有误。");
    }
  }
  return { version, id, name: name.trim(), symbols: Object.fromEntries(paths) };
}

function loadSchemes() {
  try {
    const value = JSON.parse(window.localStorage.getItem(storageKey));
    if (!Array.isArray(value?.custom)) return defaultState;
    const custom = new Map();
    for (const saved of value.custom) {
      try {
        const scheme = validateIconScheme(saved);
        custom.set(scheme.id, scheme);
      } catch {
        // Keep the other schemes available if one stored entry is invalid.
      }
    }
    return { selectedId: value.selectedId, custom: [...custom.values()] };
  } catch {
    return defaultState;
  }
}

export function useIconSchemes() {
  const [state, setState] = React.useState(loadSchemes);
  const [saved, setSaved] = React.useState(true);
  const initial = React.useRef(state);
  React.useEffect(() => {
    if (state === initial.current) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [state]);
  const options = [...builtInSchemes, ...state.custom];
  return {
    options,
    current:
      options.find((scheme) => scheme.id === state.selectedId) ?? options[0],
    saved,
    select: (selectedId) =>
      setState((previous) => ({ ...previous, selectedId })),
    add: (scheme) =>
      setState((previous) => {
        const index = previous.custom.findIndex(
          (item) => item.id === scheme.id,
        );
        const custom = [...previous.custom];
        custom[index === -1 ? custom.length : index] = scheme;
        return { selectedId: scheme.id, custom };
      }),
  };
}
