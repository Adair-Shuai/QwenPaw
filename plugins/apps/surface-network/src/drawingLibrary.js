import { demo, validate } from "./model.js";
import { stationPlan } from "./stationPlan.js";

export const drawingFamilies = {
  field: "井场集输",
  station: "站内工艺",
  imported: "导入图纸",
};

export function blankModel(name, standard) {
  return {
    version: 1,
    name,
    standard,
    source: "自建模型",
    nodes: [],
    pipes: [],
    sensors: [],
    cases: [{ name: "设计工况", pressureMPa: {}, flow10kSm3d: {} }],
  };
}

export function readDrawings(prefix) {
  const docs = new Map([
    ["field", { id: "field", family: "field", initial: demo }],
    ["station", { id: "station", family: "station", initial: stationPlan }],
  ]);
  let warning = "";
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const raw = localStorage.getItem(key);
        const { family, model } = JSON.parse(raw);
        const id = key.slice(prefix.length);
        if (
          !Object.hasOwn(drawingFamilies, family) ||
          (["field", "station"].includes(id) && id !== family)
        )
          throw Error();
        docs.set(id, { id, family, initial: validate(model), saved: raw });
      } catch {
        warning = "有本机模型未能读取，请从 JSON 备份导入。";
      }
    }
  } catch {
    warning = "无法读取本机存储，请使用 JSON 文件保存模型。";
  }
  return { docs: [...docs.values()], warning };
}

export function persistDrawing(prefix, doc, model) {
  const key = prefix + doc.id;
  if (localStorage.getItem(key) !== (doc.saved ?? null))
    throw Error("本机副本已经变化，请导出当前 JSON，再重新打开模型。");
  const raw = JSON.stringify({ family: doc.family, model });
  localStorage.setItem(key, raw);
  doc.saved = raw;
}
