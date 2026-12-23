import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
// @ts-expect-error The installed application's geometry module is plain JavaScript.
import * as sceneLod from "../../../plugins/apps/surface-network/src/ezSceneLod.js";
// @ts-expect-error The installed application's layout module is plain JavaScript.
import { expandedSpatialDrawing } from "../../../plugins/apps/surface-network/src/spatialLayout.js";

afterEach(() => {
  cleanup();
  window.localStorage.removeItem("surface-network.icon-schemes.v1");
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key?.startsWith("surface-network.drawings.v1."))
      localStorage.removeItem(key);
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openInstalledApplication(fetcher?: typeof fetch) {
  let Page: React.ComponentType | undefined;
  vi.stubGlobal("QwenPaw", {
    host: { React, fetch: fetcher },
    registerRoutes: (
      id: string,
      routes: { path: string; component: React.ComponentType }[],
    ) => {
      expect(id).toBe("surface-network");
      expect(routes[0].path).toBe("/apps/surface-network");
      Page = routes[0].component;
    },
  });
  new Function(
    fs.readFileSync(
      path.resolve("../plugins/apps/surface-network/ui/index.js"),
      "utf8",
    ),
  )();
  if (!Page) throw new Error("Missing application page");
  render(React.createElement(Page as React.ComponentType));
}

it("inspects linked pipes and reverses flow with the selected operating case", () => {
  openInstalledApplication();
  const properties = within(screen.getByRole("complementary"));
  expect(properties.getByText("V01 → CS01")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("运行工况"), {
    target: { value: "1" },
  });
  expect(properties.getByText("CS01 → V01")).toBeTruthy();
  fireEvent.click(properties.getByRole("button", { name: "V01 ↗" }));
  expect(properties.getByRole("heading", { name: "北区阀组" })).toBeTruthy();
  fireEvent.click(properties.getByRole("button", { name: "P-01 ↗" }));
  expect(properties.getByText("V01 → W01")).toBeTruthy();
});

it("switches to expanded 3D layout while the drawing keeps its original ENU properties", () => {
  openInstalledApplication();
  fireEvent.click(
    screen.getByLabelText("北一井", { selector: '[role="button"]' }),
  );
  const properties = within(
    screen.getByLabelText("对象属性", { selector: "aside" }),
  );
  expect(properties.getByText("1300 m")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "三维空间图" }));
  const layout = within(screen.getByRole("group", { name: "三维布置" }));
  expect(layout.getByRole("button", { name: "ENU 坐标" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  fireEvent.click(layout.getByRole("button", { name: "展开排布" }));
  expect(screen.getByText(/示意位置 · 拖动旋转/)).toBeTruthy();
  expect(properties.getByText("1300 m")).toBeTruthy();
  fireEvent.click(layout.getByRole("button", { name: "ENU 坐标" }));
  expect(screen.getByText(/局部 ENU（m）/)).toBeTruthy();
});

it("separates coincident equipment and uses schematic bends without altering the model", () => {
  const model = {
    nodes: [
      { id: "A", diagram: [0, 0], enuM: [20, 18, 2] },
      { id: "B", diagram: [0, 0], enuM: [20, 18, 2] },
      { id: "C", diagram: [100, 40], enuM: null },
    ],
    pipes: [
      {
        id: "P-01",
        from: "A",
        to: "C",
        diagramVia: [[40, 10]],
        viaM: [[12, 9, 2]],
      },
      { id: "P-02", from: "A", to: "B" },
    ],
    sensors: [{ tag: "PT-1", target: "C", enuM: [20, 18, 2] }],
  };
  const original = structuredClone(model);
  const draft = expandedSpatialDrawing(model);
  const [a, b] = draft.nodes.map((n: { enuM: number[] }) => n.enuM);
  expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(6);
  expect(draft.nodes).toHaveLength(3);
  expect(draft.pipes[0]).toMatchObject({ id: "P-01", from: "A", to: "C" });
  expect(draft.pipes[0].viaM[0][2]).toBe(0);
  expect(draft.sensors[0].enuM).toBeUndefined();
  expect(model).toEqual(original);
});

function projectNavigationButton(name: string) {
  const navigation = screen.getByLabelText("工程导航", { selector: "nav" });
  return within(navigation).getByRole("button", { name });
}

function drawingTool(name: string) {
  return within(screen.getByLabelText("画布工具")).getByRole("button", {
    name,
  });
}

function editableDiagram() {
  const canvas = screen.getByRole("group", { name: "二维管网工艺图" });
  Object.assign(canvas, {
    getScreenCTM: () => ({
      inverse: () => ({ a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }),
    }),
    setPointerCapture: vi.fn(),
  });
  return canvas;
}

function pointer(target: Element, type: string, x: number, y: number) {
  const event = new MouseEvent(type, {
    bubbles: true,
    clientX: x,
    clientY: y,
    button: 0,
  });
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    isPrimary: { value: true },
  });
  fireEvent(target, event);
}

it("builds a blank station model from the palette with explicit ports and bends and reopens it locally", () => {
  openInstalledApplication();
  fireEvent.click(projectNavigationButton("站内工艺"));
  fireEvent.click(screen.getByRole("button", { name: "新建模型" }));
  fireEvent.change(screen.getByLabelText("模型名称"), {
    target: { value: "站内试验线" },
  });
  fireEvent.click(screen.getByRole("button", { name: "创建空白模型" }));
  const doc = (screen.getByLabelText("当前模型") as HTMLSelectElement).value;
  const canvas = editableDiagram();
  expect(canvas.querySelector("[data-sn-node]")).toBeNull();
  fireEvent.click(screen.getByLabelText("网格吸附"));
  fireEvent.click(
    screen.getByLabelText("放置离心压缩机", { selector: "button" }),
  );
  fireEvent.click(canvas, { clientX: 75, clientY: 50 });
  expect(
    within(canvas).getByRole("button", { name: "离心压缩机" }),
  ).toHaveAttribute("transform", "translate(160 100)");
  fireEvent.click(screen.getByLabelText("网格吸附"));
  fireEvent.change(screen.getByLabelText("搜索建模设备"), {
    target: { value: "manifold" },
  });
  const card = screen.getByLabelText("放置汇管阀组", { selector: "button" });
  const dataTransfer = { setData: vi.fn(), getData: vi.fn(() => "manifold") };
  fireEvent.dragStart(card, { dataTransfer });
  expect(dataTransfer.setData).toHaveBeenCalledWith(
    "application/x-ugsci-equipment",
    "manifold",
  );
  const drop = new MouseEvent("drop", {
    bubbles: true,
    clientX: 210,
    clientY: 150,
  });
  Object.defineProperty(drop, "dataTransfer", { value: dataTransfer });
  fireEvent(canvas, drop);
  expect(
    within(canvas).getByRole("button", { name: "汇管阀组" }),
  ).toHaveAttribute("transform", "translate(420 300)");
  fireEvent.click(drawingTool("连接"));
  fireEvent.click(within(canvas).getByLabelText("N-01 接口 2"));
  fireEvent.click(canvas, { clientX: 130, clientY: 65 });
  fireEvent.click(within(canvas).getByLabelText("N-02 接口 1"));
  const pipe = within(canvas).getByRole("button", { name: "P-01" });
  expect(pipe.querySelector("path")?.getAttribute("d")).toContain(
    "L 260 130 L",
  );
  fireEvent.click(within(canvas).getByLabelText("N-01 接口 2"));
  expect(screen.getByText(/这个接口已占用/)).toBeTruthy();
  fireEvent.click(drawingTool("选择"));
  fireEvent.click(screen.getByRole("button", { name: "编辑参数" }));
  fireEvent.change(screen.getByLabelText("公称直径 DN"), {
    target: { value: "300" },
  });
  fireEvent.change(screen.getByLabelText("管长 (m)"), {
    target: { value: "1200" },
  });
  fireEvent.change(screen.getByLabelText("有符号流量 (万标方/日)"), {
    target: { value: "-4" },
  });
  fireEvent.click(screen.getByRole("button", { name: "应用参数" }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("N-02 → N-01")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "模型树" }));
  fireEvent.click(screen.getByLabelText("查找 N-02", { selector: "button" }));
  expect(screen.getByRole("heading", { name: "汇管阀组" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "模型检查" }));
  const result = within(screen.getByLabelText("模型检查结果"));
  expect(result.getByText(/1 个连通分量/)).toBeTruthy();
  expect(result.queryByText(/管段缺少流量/)).toBeNull();
  cleanup();
  openInstalledApplication();
  fireEvent.click(projectNavigationButton("站内工艺"));
  fireEvent.change(screen.getByLabelText("当前模型"), {
    target: { value: doc },
  });
  expect(screen.getByText("1200 m")).toBeTruthy();
  expect(screen.getByText("DN 300", { selector: "dd" })).toBeTruthy();
  expect(screen.getByText("N-01 · 2")).toBeTruthy();
  expect(screen.getByText("N-02 · 1")).toBeTruthy();
  expect(screen.getByText("N-02 → N-01")).toBeTruthy();
  fireEvent.click(projectNavigationButton("井场集输"));
  expect(
    screen.getByLabelText("北一井", { selector: '[role="button"]' }),
  ).toBeTruthy();
});

it("retains a conflicted drawing as an exportable draft and retries only that drawing", () => {
  openInstalledApplication();
  const key = "surface-network.drawings.v1.default/field";
  localStorage.setItem(key, "external revision");
  fireEvent.click(
    screen.getByLabelText("北一井", { selector: '[role="button"]' }),
  );
  fireEvent.click(screen.getByRole("button", { name: "编辑参数" }));
  fireEvent.change(screen.getByLabelText("节点绝压 (MPa(a))"), {
    target: { value: "7.31" },
  });
  fireEvent.click(screen.getByRole("button", { name: "应用参数" }));
  expect(screen.getByRole("alert")).toHaveTextContent("尚未保存");
  fireEvent.click(projectNavigationButton("站内工艺"));
  expect(screen.getByRole("button", { name: "导出草稿" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "重试保存" }));
  expect(localStorage.getItem(key)).toBe("external revision");
  localStorage.removeItem(key);
  fireEvent.click(screen.getByRole("button", { name: "重试保存" }));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(
    JSON.parse(localStorage.getItem(key)!).model.cases[0].pressureMPa["W01"],
  ).toBe(7.31);
});

it("validates spatial properties and applies pressure to just the active case with undo", () => {
  openInstalledApplication();
  fireEvent.click(
    screen.getByLabelText("北一井", { selector: '[role="button"]' }),
  );
  fireEvent.click(screen.getByRole("button", { name: "编辑参数" }));
  fireEvent.change(screen.getByLabelText("北向 N"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "应用参数" }));
  expect(screen.getByRole("alert")).toHaveTextContent("完整");
  fireEvent.change(screen.getByLabelText("北向 N"), {
    target: { value: "145" },
  });
  fireEvent.change(screen.getByLabelText("节点绝压 (MPa(a))"), {
    target: { value: "7.31" },
  });
  fireEvent.click(screen.getByRole("button", { name: "应用参数" }));
  const inspector = within(
    screen.getByLabelText("对象属性", { selector: "aside" }),
  );
  expect(inspector.getByText("145 m")).toBeTruthy();
  expect(inspector.getByText("7.31")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("运行工况"), {
    target: { value: "1" },
  });
  expect(inspector.getByText("9.05")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("运行工况"), {
    target: { value: "0" },
  });
  fireEvent.click(screen.getByRole("button", { name: "撤销" }));
  expect(inspector.getByText("8.64")).toBeTruthy();
  expect(inspector.getByText("1300 m")).toBeTruthy();
});

it("drags a well with its pipe and measurement, keeps edits per drawing, and undoes the drag in one step", () => {
  openInstalledApplication();
  const canvas = editableDiagram();
  const well = within(canvas).getByRole("button", { name: "北一井" });
  const pipe = within(canvas).getByRole("button", { name: "P-01" });
  const sensor = within(canvas).getByRole("button", { name: "测点 PT-101" });
  const path = pipe.querySelector("path")?.getAttribute("d");
  Object.assign(well, { setPointerCapture: vi.fn() });
  pointer(well, "pointerdown", 50, 40);
  pointer(well, "pointermove", 65, 60);
  expect(well.getAttribute("transform")).toBe("translate(130 120)");
  expect(sensor.getAttribute("transform")).toBe("translate(130 120)");
  expect(pipe.querySelector("path")?.getAttribute("d")).not.toBe(path);
  expect(screen.getByRole("button", { name: "撤销" })).toBeDisabled();
  pointer(well, "pointercancel", 65, 60);
  expect(well.getAttribute("transform")).toBe("translate(100 80)");
  expect(pipe.querySelector("path")?.getAttribute("d")).toBe(path);
  pointer(well, "pointerdown", 50, 40);
  pointer(well, "pointermove", 65, 60);
  pointer(well, "pointerup", 65, 60);
  fireEvent.click(projectNavigationButton("站内工艺"));
  fireEvent.click(projectNavigationButton("井场集输"));
  const position = () =>
    screen
      .getByLabelText("北一井", { selector: '[role="button"]' })
      .getAttribute("transform");
  expect(position()).toBe("translate(130 120)");
  fireEvent.click(screen.getByRole("button", { name: "撤销" }));
  expect(position()).toBe("translate(100 80)");
  fireEvent.click(screen.getByRole("button", { name: "重做" }));
  expect(position()).toBe("translate(130 120)");
});

it("zooms around the pointer, pans at the fitted scale, and restores the drawing extent", () => {
  openInstalledApplication();
  const canvas = editableDiagram();
  const viewBox = () =>
    canvas.getAttribute("viewBox")?.split(" ").map(Number) ?? [];
  const initial = viewBox();
  fireEvent.wheel(canvas, { clientX: 100, clientY: 100, deltaY: -120 });
  const zoomed = viewBox();
  expect(zoomed[2]).toBeCloseTo(initial[2] / 1.25);
  expect((200 - zoomed[0]) / zoomed[2]).toBeCloseTo(
    (200 - initial[0]) / initial[2],
  );
  fireEvent.click(screen.getByRole("button", { name: "适合图面" }));
  expect(viewBox()).toEqual(initial);
  pointer(canvas, "pointerdown", 50, 50);
  pointer(canvas, "pointermove", 70, 60);
  pointer(canvas, "pointerup", 70, 60);
  expect(viewBox()).toEqual([
    initial[0] - 40,
    initial[1] - 20,
    ...initial.slice(2),
  ]);
  fireEvent.click(screen.getByRole("button", { name: "适合图面" }));
  expect(viewBox()).toEqual(initial);
});

it("draws a new pipe by dragging to an endpoint and rejects duplicate and self connections", () => {
  openInstalledApplication();
  const canvas = editableDiagram();
  const first = within(canvas).getByRole("button", { name: "北一井" });
  const second = within(canvas).getByRole("button", { name: "北二井" });
  fireEvent.click(drawingTool("连接"));
  fireEvent.change(screen.getByLabelText("公称直径 DN"), {
    target: { value: "200" },
  });
  Object.assign(first, { setPointerCapture: vi.fn() });
  const hit = vi.fn(() => second);
  const original = Object.getOwnPropertyDescriptor(
    document,
    "elementFromPoint",
  );
  Object.defineProperty(document, "elementFromPoint", {
    configurable: true,
    value: hit,
  });
  try {
    pointer(first, "pointerdown", 50, 40);
    pointer(first, "pointermove", 50, 75);
    expect(canvas.querySelector(".sn-connection-preview")).toBeTruthy();
    pointer(first, "pointerup", 50, 87);
  } finally {
    if (original) Object.defineProperty(document, "elementFromPoint", original);
    else Reflect.deleteProperty(document, "elementFromPoint");
  }
  expect(hit).toHaveBeenCalledWith(50, 87);
  const properties = within(screen.getByRole("complementary"));
  expect(properties.getByText("DN 200")).toBeTruthy();
  expect(properties.getByText("待录入流量")).toBeTruthy();
  expect(
    within(canvas)
      .getByRole("button", { name: "P-08" })
      .querySelector('[stroke-dasharray="2 4"]'),
  ).toBeTruthy();
  fireEvent.click(first);
  fireEvent.click(first);
  expect(screen.getByText("请选择另一元件作为终点。")).toBeTruthy();
  fireEvent.click(second);
  expect(screen.getByText("两元件已有连接，请选择其他终点。")).toBeTruthy();
  expect(within(canvas).queryByRole("button", { name: "P-09" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "撤销" }));
  expect(within(canvas).queryByRole("button", { name: "P-08" })).toBeNull();
});

it("places equipment, deletes linked data with confirmation, and round-trips the edited model", async () => {
  openInstalledApplication();
  const canvas = editableDiagram();
  fireEvent.click(drawingTool("添加元件"));
  fireEvent.change(screen.getByLabelText("名称"), {
    target: { value: "测试井" },
  });
  fireEvent.click(canvas, { clientX: 135, clientY: 140 });
  expect(
    within(canvas)
      .getByRole("button", { name: "测试井" })
      .getAttribute("transform"),
  ).toBe("translate(270 280)");
  fireEvent.click(drawingTool("连接"));
  fireEvent.click(within(canvas).getByRole("button", { name: "测试井" }));
  fireEvent.click(within(canvas).getByRole("button", { name: "南区阀组" }));
  fireEvent.click(drawingTool("选择"));
  fireEvent.click(within(canvas).getByRole("button", { name: "北一井" }));
  fireEvent.keyDown(canvas, { key: "Delete" });
  expect(screen.getByText(/同时移除关联测点和记录/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
  expect(within(canvas).queryByRole("button", { name: "P-01" })).toBeNull();
  expect(
    within(canvas).queryByRole("button", { name: "测点 PT-101" }),
  ).toBeNull();
  fireEvent.keyDown(canvas, { key: "z", ctrlKey: true });
  expect(
    within(canvas).getByRole("button", { name: "测点 PT-101" }),
  ).toBeTruthy();
  fireEvent.keyDown(canvas, { key: "z", ctrlKey: true, shiftKey: true });
  expect(
    within(canvas).queryByRole("button", { name: "测点 PT-101" }),
  ).toBeNull();

  const createObjectURL = vi.fn<(blob: Blob) => string>(
    () => "blob:edited-pipe-network",
  );
  vi.stubGlobal(
    "URL",
    Object.assign(class extends URL {}, {
      createObjectURL,
      revokeObjectURL: vi.fn(),
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  vi.useFakeTimers();
  try {
    fireEvent.click(screen.getByRole("button", { name: "导出模型" }));
    vi.advanceTimersByTime(2000);
  } finally {
    vi.useRealTimers();
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsText(createObjectURL.mock.calls[0][0]);
  });
  const content = JSON.parse(data);
  expect(
    content.nodes.find((n: { id: string }) => n.id === "N-01"),
  ).toMatchObject({ diagram: [270, 280], enuM: null });
  expect(
    content.cases.every(
      (c: { observations: Record<string, unknown> }) =>
        !("PT-101" in c.observations),
    ),
  ).toBe(true);
  expect(content.pipes).toContainEqual({
    id: "P-08",
    from: "N-01",
    to: "V02",
    dn: 150,
  });
  expect(
    content.cases.every(
      (c: { flow10kSm3d: Record<string, number | null> }) =>
        c.flow10kSm3d["P-08"] === null,
    ),
  ).toBe(true);
  fireEvent.change(screen.getByLabelText("管网模型文件"), {
    target: {
      files: [
        { name: "edited.json", size: data.length, text: async () => data },
      ],
    },
  });
  await screen.findByRole("heading", { name: "导入图纸" });
  expect(screen.getByRole("button", { name: "测试井" })).toBeTruthy();
});

it("opens the station compressor in the shared equipment register and filters its symbols", () => {
  openInstalledApplication();
  fireEvent.click(projectNavigationButton("站内工艺"));
  fireEvent.click(
    screen.getByLabelText("注气压缩", { selector: '[role="button"]' }),
  );
  fireEvent.click(screen.getByRole("button", { name: "查看设备图例" }));
  const register = within(screen.getByRole("region", { name: "设备图册" }));
  expect(register.getByRole("heading", { name: "离心压缩机" })).toBeTruthy();
  fireEvent.change(register.getByRole("searchbox"), {
    target: { value: "PSV" },
  });
  fireEvent.click(register.getByRole("button", { name: /安全泄压阀/ }));
  expect(register.getByLabelText("安全泄压阀二维符号")).toBeTruthy();
  expect(register.getByLabelText("安全泄压阀三维模型")).toBeTruthy();
});

it("switches the equipment symbol scheme across the register and schematic and restores it on reopening", () => {
  openInstalledApplication();
  const navigation = () =>
    within(screen.getByRole("navigation", { name: "工程导航" }));
  fireEvent.click(navigation().getByRole("button", { name: "设备图册" }));
  const register = screen.getByRole("region", { name: "设备图册" });
  const scheme = within(register).getByLabelText("图标方案");
  expect(scheme).toHaveValue("engineering");
  fireEvent.change(scheme, { target: { value: "tags" } });
  expect(
    within(register)
      .getByLabelText("井口采气树二维符号")
      .querySelector(".sn-symbol-code"),
  ).toHaveTextContent("WH");
  expect(
    within(register)
      .getByRole("button", { name: /井口采气树/ })
      .querySelector(".sn-symbol-code"),
  ).toHaveTextContent("WH");
  expect(within(register).getByLabelText("井口采气树三维模型")).toBeTruthy();
  fireEvent.click(navigation().getByRole("button", { name: "井场集输" }));
  expect(
    screen
      .getByLabelText("北一井", { selector: '[role="button"]' })
      .querySelector(".sn-symbol-code"),
  ).toHaveTextContent("WH");
  cleanup();
  openInstalledApplication();
  expect(
    screen
      .getByLabelText("北一井", { selector: '[role="button"]' })
      .querySelector(".sn-symbol-code"),
  ).toHaveTextContent("WH");
  fireEvent.click(navigation().getByRole("button", { name: "设备图册" }));
  const reopened = screen.getByLabelText("图标方案");
  expect(reopened).toHaveValue("tags");
  fireEvent.change(reopened, { target: { value: "engineering" } });
  expect(
    screen
      .getByLabelText("井口采气树二维符号")
      .querySelector(".sn-symbol-code"),
  ).toBeNull();
});

it("binds all original network kit symbols and GLB assets to the equipment register and schematic", () => {
  openInstalledApplication();
  const navigation = within(
    screen.getByRole("navigation", { name: "工程导航" }),
  );
  fireEvent.click(navigation.getByRole("button", { name: "设备图册" }));
  const list = screen.getByRole("navigation", { name: "设备分类" });
  fireEvent.change(screen.getByLabelText("图标方案"), {
    target: { value: "ugsci-network-kit" },
  });
  const symbols = new Set(
    [...list.querySelectorAll("[data-kit-asset]")].map((icon) =>
      icon.getAttribute("data-kit-asset"),
    ),
  );
  expect(symbols.size).toBe(58);
  expect(
    [...list.querySelectorAll("button")].every((row) =>
      row.querySelector("[data-kit-asset]"),
    ),
  ).toBe(true);
  for (const id of symbols) {
    expect(id).toMatch(/^[a-z][a-z0-9-]+$/);
    const file = fs.readFileSync(
      path.resolve(
        "../plugins/apps/surface-network/ui/network-kit/models",
        id + ".glb",
      ),
    );
    expect(file.toString("ascii", 0, 4)).toBe("glTF");
    expect(file.readUInt32LE(8)).toBe(file.length);
  }
  fireEvent.click(within(list).getByRole("button", { name: /生产井口/ }));
  const preview = screen.getByLabelText("生产井口二维符号");
  expect(
    preview.querySelector(
      '[data-kit-asset="production-wellhead"] path[stroke="var(--sn-kit-accent)"]',
    ),
  ).toBeTruthy();
  fireEvent.click(navigation.getByRole("button", { name: "井场集输" }));
  const north = screen.getByLabelText("北一井", {
    selector: '[role="button"]',
  });
  expect(
    north.querySelector('[data-kit-asset="bidirectional-wellhead"]'),
  ).toHaveAttribute("transform", "scale(-1 1)");
  const link = screen
    .getByLabelText("P-01", { selector: '[role="button"]' })
    .querySelector("path");
  expect(link?.getAttribute("d")).toMatch(
    /^M 113\.8125 80 .* L 326\.1875 114\.4375$/,
  );
  expect(
    screen
      .getByLabelText("北区阀组", { selector: '[role="button"]' })
      .querySelector(".sn-symbol path"),
  ).toBeTruthy();
  expect(
    screen
      .getByLabelText("北区阀组", { selector: '[role="button"]' })
      .querySelector('[data-kit-asset="manifold"]'),
  ).toBeTruthy();
  fireEvent.click(navigation.getByRole("button", { name: "设备图册" }));
  fireEvent.change(screen.getByLabelText("图标方案"), {
    target: { value: "engineering" },
  });
  fireEvent.click(navigation.getByRole("button", { name: "井场集输" }));
  expect(
    screen
      .getByLabelText("北区阀组", { selector: '[role="button"]' })
      .querySelector("[data-kit-asset]"),
  ).toBeNull();
});

it("imports and switches between custom symbol schemes with per-device fallback and rejects invalid imports", async () => {
  openInstalledApplication();
  const navigation = () =>
    within(screen.getByRole("navigation", { name: "工程导航" }));
  const wellPath = () =>
    screen
      .getByLabelText("北一井", { selector: '[role="button"]' })
      .querySelector(".sn-symbol path")
      ?.getAttribute("d");
  const manifoldPath = () =>
    screen
      .getByLabelText("北区阀组", { selector: '[role="button"]' })
      .querySelector(".sn-symbol path")
      ?.getAttribute("d");
  const originalWell = wellPath();
  const originalManifold = manifoldPath();
  fireEvent.click(navigation().getByRole("button", { name: "设备图册" }));
  function load(id: string, name: string, symbols: Record<string, string>) {
    const contents = JSON.stringify({ version: 1, id, name, symbols });
    fireEvent.change(screen.getByLabelText("图标方案文件"), {
      target: {
        files: [
          {
            name: id + ".json",
            size: contents.length,
            text: async () => contents,
          },
        ],
      },
    });
  }
  const narrow = "M-10 0L0 -10L10 0L0 10Z";
  const wide = "M-14 -5H14V5H-14Z";
  load("draft-a", "试验方案 A", { well: narrow });
  await screen.findByText("已应用「试验方案 A」。");
  load("draft-b", "试验方案 B", { well: wide });
  await screen.findByText("已应用「试验方案 B」。");
  const choice = screen.getByLabelText("图标方案");
  expect(choice).toHaveValue("draft-b");
  fireEvent.change(choice, { target: { value: "draft-a" } });
  expect(
    screen
      .getByLabelText("井口采气树二维符号")
      .querySelector(".sn-symbol path"),
  ).toHaveAttribute("d", narrow);
  load("broken", "错误方案", { well: "<svg onload='x'>" });
  await screen.findByText(/导入失败.*well/);
  expect(choice).toHaveValue("draft-a");
  fireEvent.click(navigation().getByRole("button", { name: "井场集输" }));
  expect(wellPath()).toBe(narrow);
  expect(wellPath()).not.toBe(originalWell);
  expect(manifoldPath()).toBe(originalManifold);
  cleanup();
  openInstalledApplication();
  fireEvent.click(navigation().getByRole("button", { name: "设备图册" }));
  expect(screen.getByLabelText("图标方案")).toHaveValue("draft-a");
  fireEvent.change(screen.getByLabelText("图标方案"), {
    target: { value: "draft-b" },
  });
  fireEvent.click(navigation().getByRole("button", { name: "井场集输" }));
  expect(wellPath()).toBe(wide);
});

it("links sensor tags to measured and modeled values and excludes boundary flows", () => {
  openInstalledApplication();
  const panel = within(screen.getByRole("region", { name: "测点对比" }));
  fireEvent.click(panel.getByRole("button", { name: "定位测点 PT-101" }));
  const properties = within(screen.getByRole("complementary"));
  expect(properties.getByText("0.04 MPa")).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "测点 PT-101" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  fireEvent.click(
    screen.getByLabelText("测点 FT-201", { selector: '[role="button"]' }),
  );
  expect(properties.getByText("边界量")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("运行工况"), {
    target: { value: "1" },
  });
  expect(panel.getAllByText("-37")).toHaveLength(2);
  fireEvent.click(panel.getByRole("button", { name: "定位测点 PT-101" }));
  expect(properties.getByText("0.03 MPa")).toBeTruthy();
});

it("reads the WLP link without replacing the active network drawing", async () => {
  const fetcher = vi.fn(
    async (_url: string | URL | Request, options?: RequestInit) =>
      Response.json(
        options?.method === "POST"
          ? { projectOnly: true, references: ["unit.wlkx"], views: ["站场"] }
          : null,
      ),
  );
  openInstalledApplication(fetcher);
  fireEvent.click(projectNavigationButton("eZWalker 工区"));
  fireEvent.change(screen.getByLabelText("eZWalker 文件"), {
    target: { files: [new File(["sample"], "unit.wlp")] },
  });
  fireEvent.click(screen.getByRole("button", { name: "导入工区" }));
  expect(await screen.findByText(/WLP 引用 unit.wlkx/)).toBeTruthy();
  fireEvent.click(projectNavigationButton("井场集输"));
  expect(screen.getByRole("button", { name: "定位测点 PT-101" })).toBeTruthy();
});

it("keeps the selected sensor and case across table tabs, drawing focus and reference pages", () => {
  openInstalledApplication();
  const navigation = within(
    screen.getByRole("navigation", { name: "工程导航" }),
  );
  fireEvent.change(screen.getByLabelText("运行工况"), {
    target: { value: "1" },
  });
  fireEvent.click(
    screen.getByLabelText("定位测点 PT-101", { selector: "button" }),
  );
  const diagram = screen.getByRole("group", { name: "二维管网工艺图" });
  const fitted = diagram.getAttribute("viewBox")!;
  fireEvent.click(screen.getByLabelText("放大一级", { selector: "button" }));
  expect(Number(diagram.getAttribute("viewBox")!.split(" ")[2])).toBeLessThan(
    Number(fitted.split(" ")[2]),
  );
  fireEvent.keyDown(diagram, { key: "ArrowLeft" });
  fireEvent.click(screen.getByLabelText("适合图面", { selector: "button" }));
  expect(diagram.getAttribute("viewBox")).toBe(fitted);
  const pipes = screen.getByRole("tab", { name: "管段明细" });
  fireEvent.click(pipes);
  expect(screen.getByRole("table", { name: "管段明细" })).toBeTruthy();
  fireEvent.keyDown(pipes, { key: "Home" });
  expect(
    screen.getByRole("tab", { name: "测点对比" }).getAttribute("aria-selected"),
  ).toBe("true");
  fireEvent.click(screen.getByLabelText("放大图面", { selector: "button" }));
  expect(
    screen
      .getByLabelText("还原工作台", { selector: "button" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  const hostClose = vi.fn();
  window.addEventListener("keydown", hostClose);
  try {
    fireEvent.keyDown(
      screen.getByLabelText("还原工作台", { selector: "button" }),
      {
        key: "Escape",
      },
    );
    expect(hostClose).not.toHaveBeenCalled();
    fireEvent.keyDown(
      screen.getByLabelText("放大图面", { selector: "button" }),
      {
        key: "Escape",
      },
    );
    expect(hostClose).toHaveBeenCalledOnce();
  } finally {
    window.removeEventListener("keydown", hostClose);
  }
  expect(
    screen.getByLabelText("放大图面", { selector: "button" }),
  ).toBeTruthy();
  fireEvent.click(navigation.getByRole("button", { name: "设备图册" }));
  fireEvent.click(navigation.getByRole("button", { name: "井场集输" }));
  expect((screen.getByLabelText("运行工况") as HTMLSelectElement).value).toBe(
    "1",
  );
  expect(
    within(screen.getByRole("complementary")).getByText("0.03 MPa"),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("tab", { name: "管段明细" }));
  fireEvent.click(
    screen.getByLabelText("定位管段 P-07", { selector: "button" }),
  );
  expect(
    within(screen.getByRole("complementary")).getByText("P-07"),
  ).toBeTruthy();
});

const worksite = {
  name: "现场集注站.wlkx",
  revision: "current-worksite",
  unit: "m",
  objects: 2,
  fields: 3,
  geometryObjects: 2,
  types: [["站内管线", 2]],
  scene: {
    available: true,
    bounds: [
      [0, 0, 0],
      [20, 12, 3],
    ],
    segments: 2,
    triangles: 0,
    arcs: 1,
    groups: [
      {
        id: "station",
        tree: 1,
        name: "集注站一",
        bounds: [
          [0, 0, 0],
          [20, 12, 3],
        ],
        segments: 2,
      },
    ],
  },
};
function worksiteAxes() {
  const arcOffset = 16 + 2 * 36;
  const bytes = new ArrayBuffer(arcOffset + 52);
  new Uint8Array(bytes, 0, 4).set([69, 90, 83, 49]);
  new DataView(bytes).setUint32(4, 2, true);
  new DataView(bytes).setUint32(12, 1, true);
  for (let n = 0; n < 2; n++) {
    const offset = 16 + n * 36;
    new Uint32Array(bytes, offset, 2).set([1, n + 1]);
    new Float32Array(bytes, offset + 8, 7).set([
      n * 8,
      0,
      0,
      (n + 1) * 8,
      0,
      0,
      0.05,
    ]);
  }
  new Uint32Array(bytes, arcOffset, 2).set([1, 1]);
  new Float32Array(bytes, arcOffset + 8, 11).set([
    8,
    -1,
    0,
    0,
    1,
    0,
    0,
    0,
    1,
    Math.PI / 2,
    0.05,
  ]);
  return bytes;
}

it("opens the saved assembly and locates both objects from a measured face match", async () => {
  const pair = {
    id: 1,
    kind: "contact",
    label: "端面吻合",
    role: "端面",
    status: "candidate",
    field: "装配端面",
    evidence: "端面中心距离 0.3 mm",
    owner: { tree: 1, node: 1, tag: "PG-1" },
    target: { tree: 1, node: 2, tag: "PG-2" },
  };
  const records = {
    available: true,
    count: 1,
    page: 0,
    pageSize: 50,
    rows: [pair],
    types: [{ id: "contact", label: "端面吻合", count: 1 }],
  };
  const fetcher = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname.endsWith("/ezwalker")) return Response.json(worksite);
    expect(url.searchParams.get("revision")).toBe(worksite.revision);
    expect(url.searchParams.get("agent_id")).toBe("default");
    if (url.pathname.endsWith("/scene")) return new Response(worksiteAxes());
    if (url.pathname.endsWith("/topology")) return Response.json(records);
    if (url.pathname.endsWith("/object/1/1"))
      return Response.json({
        attributes: [
          ["名称", "进站线"],
          ["位号", "PG-1"],
        ],
        cylinders: "",
        related: records,
      });
    throw Error("Unexpected worksite request " + url.pathname);
  });
  openInstalledApplication(fetcher);
  const plot = within(await screen.findByRole("region", { name: "工区总图" }));
  expect(
    screen
      .getByRole("button", { name: "工区总图" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  expect(
    plot.getByRole("button", { name: "二维总平" }).getAttribute("aria-pressed"),
  ).toBe("true");
  expect(plot.getByRole("button", { name: "三维全貌" })).toBeTruthy();
  expect(plot.getByRole("option", { name: "集注站一" })).toBeTruthy();
  fireEvent.click(plot.getByRole("button", { name: "放大图面" }));
  const restore = plot.getByRole("button", { name: "还原工作台" });
  expect(restore.getAttribute("aria-pressed")).toBe("true");
  fireEvent.keyDown(restore, { key: "Escape" });
  expect(plot.getByRole("button", { name: "放大图面" })).toBeTruthy();
  const connections = within(
    screen.getByRole("region", { name: "工区连接记录" }),
  );
  fireEvent.click(await connections.findByRole("button", { name: "图上对照" }));
  const comparison = within(await plot.findByLabelText("图上对照"));
  expect(comparison.getByText("PG-1")).toBeTruthy();
  expect(comparison.getByText("PG-2")).toBeTruthy();
  expect(comparison.getByText(/待核对/)).toBeTruthy();
  fireEvent.click(comparison.getByRole("button", { name: "定位两端" }));
  expect((plot.getByLabelText("工区定位范围") as HTMLSelectElement).value).toBe(
    "picked",
  );
  fireEvent.click(plot.getByRole("button", { name: "适合全图" }));
  expect((plot.getByLabelText("工区定位范围") as HTMLSelectElement).value).toBe(
    "all",
  );
  expect(
    await within(
      screen.getByRole("region", { name: "工程对象详情" }),
    ).findByRole("heading", { name: "进站线" }),
  ).toBeTruthy();
});

it("preserves an explicitly selected drawing while the saved worksite is opening", async () => {
  let finish!: (r: Response) => void;
  const response = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  openInstalledApplication(async () => response);
  fireEvent.click(projectNavigationButton("井场集输"));
  await act(async () => {
    finish(Response.json(worksite));
  });
  expect(
    screen
      .getByRole("button", { name: "工区总图" })
      .getAttribute("aria-pressed"),
  ).toBe("false");
  expect(
    screen
      .getByRole("button", { name: "井场集输" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  expect(screen.getByRole("group", { name: "二维管网工艺图" })).toBeTruthy();
});

it("keeps the same worksite scene and station range across directory and drawing navigation", async () => {
  const fetcher = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname.endsWith("/ezwalker")) return Response.json(worksite);
    if (url.pathname.endsWith("/scene")) return new Response(worksiteAxes());
    if (url.pathname.endsWith("/topology"))
      return Response.json({
        available: true,
        count: 0,
        rows: [],
        types: [],
        page: 0,
        pageSize: 50,
      });
    if (url.pathname.endsWith("/objects"))
      return Response.json({ count: 0, rows: [] });
    throw Error("Unexpected worksite request " + url.pathname);
  });
  openInstalledApplication(fetcher);
  const plot = await screen.findByRole("region", { name: "工区总图" });
  await screen.findByRole("option", { name: "集注站一" });
  fireEvent.change(within(plot).getByLabelText("工区定位范围"), {
    target: { value: "0" },
  });
  fireEvent.click(screen.getByRole("button", { name: "打开对象目录" }));
  expect(screen.queryByRole("region", { name: "工区总图" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "返回工区总图" }));
  expect(screen.getByRole("region", { name: "工区总图" })).toBe(plot);
  fireEvent.click(projectNavigationButton("井场集输"));
  expect(screen.getByRole("group", { name: "二维管网工艺图" })).toBeTruthy();
  expect(screen.queryByRole("region", { name: "工区总图" })).toBeNull();
  fireEvent.click(projectNavigationButton("工区总图"));
  expect(screen.getByRole("region", { name: "工区总图" })).toBe(plot);
  expect(
    (within(plot).getByLabelText("工区定位范围") as HTMLSelectElement).value,
  ).toBe("0");
  expect(
    fetcher.mock.calls.filter(([url]) => String(url).includes("/scene?")),
  ).toHaveLength(1);
});

it("keeps distinct owners, pipe endpoints and native bend endpoints in the distant view", () => {
  const { makeOverview, spatialOrder } = sceneLod;
  const tubes = new Float32Array([
    1, 1, 0.1, 0.1, 0, 0.2, 0.1, 0, 0.01, 1, 2, 49, 0, 0, 49, 0, 2, 2, 1, 1,
    0.1, 0.1, 0, 0.2, 0.1, 0, 0.01, 1, 3, 0.1, 0.1, 0, 0.2, 0.1, 0, 0.01, 1, 4,
    4, 5, 6, 40, 5, 6, 0.05,
  ]);
  const bounds = [
    [0, 0, -2],
    [52, 12, 8],
  ];
  const data = {
    tubeCoords: tubes,
    tubeOwners: new Float32Array([1, 2, 1, 3, 4]),
    arcCoords: new Float32Array([
      1,
      5,
      3,
      3,
      0,
      5,
      0,
      0,
      0,
      5,
      0,
      Math.PI / 2,
      0.1,
    ]),
    arcOwners: new Float32Array([5]),
    arcExtents: new Float32Array([2.9, 2.9, -0.1, 8.1, 8.1, 0.1]),
    faceCoords: new Float32Array([1, 1, 0, 1, 9, 0, 4, 8, 1]),
    faceOwners: new Float32Array([6, 6, 6]),
    bounds,
  };
  const coarse = makeOverview(data, 2) as {
    points: Float32Array;
    lines: Float32Array;
    faces: Float32Array;
    thickTubes: number[];
  };
  const pointIds = Array.from(coarse.points.filter((_v, i) => i % 4 === 3));
  expect(pointIds.filter((id) => id === 1)).toHaveLength(1);
  expect(pointIds).toContain(3);
  expect(coarse.thickTubes).toEqual([1]);
  expect(Array.from(coarse.lines.slice(0, 8))).toEqual([
    4, 5, 6, 4, 40, 5, 6, 4,
  ]);
  expect(Array.from(coarse.lines.slice(8, 12))).toEqual([8, 3, 0, 5]);
  const last = coarse.lines.slice(-4);
  expect(last[0]).toBeCloseTo(3, 5);
  expect(last[1]).toBeCloseTo(8, 5);
  expect(last[3]).toBe(5);
  expect(Array.from(coarse.faces)).toEqual([
    1, 1, 0, 6, 1, 9, 0, 6, 4, 8, 1, 6,
  ]);
  const order = Array.from(
    spatialOrder(tubes, 9, "tube", bounds) as Uint32Array,
  );
  expect(order.slice(0, 3)).toEqual([0, 2, 3]);
  expect([...order].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);
});
