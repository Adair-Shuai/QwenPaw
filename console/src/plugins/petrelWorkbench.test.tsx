// @vitest-environment jsdom
import { Blob as NodeBlob, Buffer } from "node:buffer";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { menuRegistry, routeRegistry } from "./registry/store";

const originalScroll = Object.getOwnPropertyDescriptor(
  Element.prototype,
  "scrollIntoView",
);
const bundle = fs.readFileSync(
  path.resolve(process.cwd(), "../plugins/bundle/petrel/ui/dist/index.js"),
  "utf8",
);
const plane = {
  op: "surfaces.plane",
  params: {
    name: "Lab_private",
    nx: 11,
    ny: 9,
    x0: 0,
    y0: 0,
    z0: -1000,
    dx: 5,
    dy: 10,
  },
};
const area = {
  op: "surfaces.area",
  params: { surface_id: { $id: 1 }, in_3d: false },
};
const schema = {
  ok: true,
  operations: {
    "surfaces.plane": {
      fields: Object.fromEntries(
        Object.keys(plane.params).map((key) => [
          key,
          {
            type:
              key === "name"
                ? "str"
                : key === "nx" || key === "ny"
                ? "int"
                : "float",
          },
        ]),
      ),
      values: {},
      requires_confirmation: true,
    },
    "surfaces.area": {
      fields: { surface_id: { type: "str" }, in_3d: { type: "bool" } },
      values: { in_3d: true },
    },
    "workflows.run": {
      fields: { workflow_id: { type: "str" }, bindings: { type: "dict" } },
      values: {},
      requires_confirmation: true,
    },
    "steps.run": {
      fields: { step: { type: "str" }, parameters: { type: "dict" } },
      values: {},
      requires_confirmation: true,
    },
  },
  native_steps: [
    "GetSurfaceArea",
    "DefineObjectiveFunction",
    "DepthConvert3DGrid",
    "ConvertHorizonToSurface",
  ],
  templates: [{ id: "plane", name: "Area Lab", steps: [plane, area] }],
  capabilities: { instances: true, library: true, debug: true, scoped_edit: true },
};
function click(name: string) {
  // Keep role and accessible-name checks local when the caption is unique.
  // A full palette can contain hundreds of buttons across several panes.
  const matches = screen.queryAllByText(name, { selector: "button" });
  const scope = matches.length === 1 && matches[0].parentElement;
  const view = scope ? within(scope) : screen;
  return fireEvent.click(view.getByRole("button", { name }));
}
const field = (name: string) => screen.getByLabelText(name, { exact: true });
const fill = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const card = (i: number) =>
  document.querySelectorAll<HTMLElement>(".pt-step")[i - 1];
const stored = (key: string) => JSON.parse(localStorage.getItem(key) ?? "[]");
const draftKey = "petrel.studio.v1.lab";
const memoryKey = "petrel.experience.v1.lab";
let agent = "lab";
let calls: string[] = [];
let blocked: string[] = [];
function mount() {
  const route = routeRegistry
    .snapshot()
    .find((entry) => entry.id === "petrel.studio")!;
  expect(route.path).toBe("/petrel");
  const Page = route.Component;
  return render(<Page />);
}
async function ready() {
  await screen.findByLabelText("流程名称");
  await waitFor(() =>
    expect(
      (within(document.querySelector<HTMLElement>(".pt-instance")!)
        .getByRole("button", { name: "检测连接" }) as HTMLButtonElement).disabled,
    ).toBe(false),
  );
}
async function save(name: string) {
  fill("流程名称", name);
  click("保存");
  await screen.findByText(/已保存到此浏览器/);
}
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  menuRegistry.__resetForTests();
  routeRegistry.__resetForTests();
  calls = [];
  blocked = [];
  agent = "lab";
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    value: () => {},
  });
  Object.defineProperty(window, "QwenPaw", {
    configurable: true,
    value: {
      host: {
        React,
        getSelectedAgentId: () => agent,
        getApiUrl: (value: string) => "/api" + value,
      },
      route: routeRegistry,
      menu: menuRegistry,
    },
  });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const endpoint = String(url).replace(/^\/api\/petrel\//, "");
    calls.push(endpoint);
    if (init.method === "GET") {
      if (endpoint === "schema") return Response.json(schema);
      if (endpoint === "instances")
        return Response.json({ ok: true, pids: [], pinned: null });
      if (endpoint === "library")
        return Response.json({ ok: true, result: [] });
    }
    if (init.method === "POST" && endpoint === "plan") {
      const { steps } = JSON.parse(String(init.body));
      return Response.json({ ok: true, executed: false, steps });
    }
    if (init.method === "POST" && endpoint === "edit") {
      const input = JSON.parse(String(init.body));
      expect(input.start).toBe(1);
      expect(input.end).toBe(1);
      expect(input.steps).toEqual([plane, area]);
      return Response.json({
        ok: true,
        executed: false,
        mode: "local",
        start: 1,
        end: 1,
        changes: [
          {
            index: 1,
            op: plane.op,
            field: "nx",
            before: 11,
            after: 16,
            was_set: true,
          },
        ],
        restart_at: 1,
        affected_until: 2,
        reusable_through: 0,
      });
    }
    blocked.push(endpoint);
    throw Error("Unexpected workbench request");
  });
  new Function(bundle)();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  menuRegistry.__resetForTests();
  routeRegistry.__resetForTests();
  Reflect.deleteProperty(window, "QwenPaw");
  if (originalScroll)
    Object.defineProperty(Element.prototype, "scrollIntoView", originalScroll);
  else Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  expect(blocked).toEqual([]);
});

const simSchema = {
  ...schema,
  operations: {
    ...schema.operations,
    "cases.status": { fields: { case_id: { type: "str" } }, values: {} },
    "cases.series": {
      fields: {
        case_id: { type: "str" },
        metric: { type: "str" },
        category: { type: "str" },
        full_stats: { type: "bool" },
      },
      values: { full_stats: false },
    },
  },
};

function mountSimulation(changeAfterStatus = false) {
  const fallback = globalThis.fetch;
  const sent: string[] = [];
  let failOnce = true;
  let next = 0;
  const caseA = { id: "alpha", name: "Case A" };
  const vector = {
    name: "Field Pressure",
    metric: "Pressure",
    categories: ["Field"],
    sample_count: 201,
  };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const endpoint = String(url).replace(/^\/api\/petrel\//, "");
    if (endpoint === "instances")
      return Response.json({ ok: true, pids: [57], pinned: null });
    if (endpoint === "schema") return Response.json(simSchema);
    if (endpoint === "connection")
      return Response.json({
        ok: true,
        project: "project-current",
        bridge: { pid: 57 },
        result: { name: "QA", open: true, dirty: changeAfterStatus && sent.includes("cases.status") },
      });
    if (endpoint !== "execute") return fallback(url, init);
    const body = JSON.parse(String(init.body));
    if (
      init.method !== "POST" ||
      !body.read_only ||
      body.project !== "project-current" ||
      new Headers(init.headers).get("X-Petrel-Pid") !== "57"
    ) {
      blocked.push(endpoint);
      throw Error("unpinned or mutable operation");
    }
    const steps = body.steps.map(
      (
        { op, params }: { op: string; params: Record<string, unknown> },
        j: number,
      ) => {
        sent.push(op);
        const offset = Number(params.offset || 0);
        let result;
        if (op === "cases.list")
          result = { items: [caseA], offset, has_more: false };
        else if (op === "cases.status")
          result = {
            ...caseA,
            status: "inspected",
            verified: true,
            running: false,
            can_run: true,
            can_export: true,
            simulator_available: true,
            results_loaded: true,
          };
        else if (op === "cases.results")
          result = {
            offset,
            has_more: false,
            items: [
              { ...vector, name: "Date", metric: "Date", categories: [] },
              vector,
            ],
          };
        else if (op === "cases.series") {
          if (params.case_id !== caseA.id || params.category !== "Field")
            blocked.push("bad series");
          result = {
            ...params,
            case_id: failOnce && offset ? "foreign" : caseA.id,
            name: vector.name,
            total: 201,
            template: "Pressure",
            has_more: !offset,
            unit_verified: false,
            items: Array.from({ length: offset ? 1 : 200 }, (_, i) => ({
              date: new Date(Date.UTC(2020, 0, 1 + offset + i)).toISOString(),
              raw: offset ? null : i * 100000,
            })),
          };
          if (offset) failOnce = false;
        } else {
          blocked.push(op);
          throw Error("unexpected operation");
        }
        return {
          op,
          result,
          ok: true,
          index: j + 1,
          request_id: String(++next),
        };
      },
    );
    return Response.json({
      ok: true,
      executed: true,
      requires_confirmation: false,
      steps,
    });
  });
  mount();
  return sent;
}

// A small unformatted ECLIPSE specification and split summary for the mounted UI.
function wellEventFixture() {
  const word = (v: number) => {
    const b = Buffer.alloc(4);
    b.writeInt32BE(v);
    return b;
  };
  const block = (v: Buffer) => Buffer.concat([word(v.length), v, word(v.length)]);
  function record(key: string, data: number[] | string[], type = "INTE") {
    const meta = Buffer.concat([Buffer.from(key.padEnd(8)), word(data.length), Buffer.from(type)]);
    const bytes = Buffer.alloc(data.length * (type === "CHAR" ? 8 : 4));
    data.forEach((v, i) => {
      if (typeof v === "string") bytes.write(v.padEnd(8), i * 8);
      else if (type === "REAL") bytes.writeFloatBE(v, i * 4);
      else bytes.writeInt32BE(v, i * 4);
    });
    return Buffer.concat([block(meta), block(bytes)]);
  }
  const spec = [
    record("DIMENS", [3]), record("INTEHEAD", [1, 100]),
    record("STARTDAT", [1, 1, 2024]), record("RUNTIMEI", [2, 0, 1]),
    record("KEYWORDS", ["TIME", "WSTAT", "WBHP"], "CHAR"),
    record("WGNAMES", ["", "QA-PRD", "QA-PRD"], "CHAR"),
    record("UNITS", ["DAYS", "", "BARSA"], "CHAR"),
  ];
  const samples = [
    record("SEQHDR", [1]),
    record("MINISTEP", [0]), record("PARAMS", [0, 1, 150], "REAL"),
    record("MINISTEP", [1]), record("PARAMS", [1, 3, 0], "REAL"),
  ];
  return [
    Object.assign(new NodeBlob(spec), { name: "QA100.SMSPEC" }),
    Object.assign(new NodeBlob(samples), { name: "QA100.S0001" }),
  ];
}

describe("Petrel packaged workbench", () => {
  it("pauses online case reads on a changed project flag and rechecks state without replaying the operation", async () => {
    const calls = mountSimulation(true);
    await ready();
    click("数模与后处理");
    click("读取方案目录");
    await screen.findByText("检查状态与结果");
    click("检查状态与结果");
    expect(await screen.findByText(/PROJECT_READ_PAUSED/)).toBeTruthy();
    expect(calls).toEqual(["cases.list", "cases.status"]);
    expect(screen.queryByText("仅重试此次读取")).toBeNull();
    expect(screen.queryByText("查看曲线")).toBeNull();
    expect((screen.getByText("读取方案目录") as HTMLButtonElement).disabled).toBe(true);
    click("仅复查工程状态");
    expect(await screen.findByText(/已复查 · 工程有未保存状态/)).toBeTruthy();
    expect(calls).toEqual(["cases.list", "cases.status"]);
    click("读取方案目录");
    await screen.findByText("检查状态与结果");
    expect(calls).toEqual(["cases.list", "cases.status", "cases.list"]);
  });

  it("rejects mixed case pages and retries only the selected read before appending linked statistics", async () => {
    const sent = mountSimulation();
    await ready();
    fireEvent.click(within(card(2)).getByRole("button", { name: "设置第 2 步断点" }));
    click("数模与后处理");
    expect(sent).toEqual([]);
    click("读取方案目录");
    await screen.findByText("检查状态与结果");
    click("检查状态与结果");
    await screen.findByText("查看曲线");
    expect(screen.getByText("没有可查询分类")).toBeTruthy();
    click("查看曲线");
    expect(await screen.findByText(/SERIES_CHANGED/)).toBeTruthy();
    expect(screen.queryByText("导出所选时段 CSV")).toBeNull();
    click("仅重试此次读取");
    expect(await screen.findByText(/200 个有效点 · 缺测 1 · 零值 1/)).toBeTruthy();
    expect(sent.filter((x) => x === "cases.list")).toHaveLength(1);
    expect(sent.filter((x) => x === "cases.results")).toHaveLength(1);
    expect(sent.filter((x) => x === "cases.series")).toHaveLength(4);
    const callsBefore = sent.slice();
    fill("显示单位", "1");
    expect(screen.getByText(/依赖手选的原单位假设/)).toBeTruthy();
    fill("开始日期", "2020-07-19");
    expect(screen.getByText(/0 个有效点 · 缺测 1/)).toBeTruthy();
    click("将完整曲线统计加入工作台");
    await waitFor(() => expect(card(4)?.textContent).toContain("引用第 3 步"));
    await save("Case-stat");
    const draft = stored(draftKey)[0];
    expect(draft.breakpoints).toEqual([2]);
    expect(draft.steps.slice(-2)).toEqual([
      { op: "cases.status", params: { case_id: "alpha" } },
      {
        op: "cases.series",
        params: {
          case_id: { $id: 3 },
          metric: "Pressure",
          category: "Field",
          full_stats: true,
        },
      },
    ]);
    expect(JSON.stringify(draft)).not.toContain("project-current");
    expect(sent).toEqual(callsBefore);
    click("数模与后处理");
    expect(screen.getByText(/0 个有效点 · 缺测 1/)).toBeTruthy();
    expect(sent).toEqual(callsBefore);
  });

  it("filters local E300 well controls and jumps to the next printed report without transmitting log data", async () => {
    mount();
    await ready();
    click("数模与后处理");
    click("计算日志");
    const before = calls.slice();
    const log = [
      " E300 | BUILD | RELEASE | 2022.2 | build",
      " 0: -- AUTHOR HiddenAuthor",
      "@--Message at 0.1 Days 6 Sep 2026",
      "@ Control mode change in well TEST-6 from GAS to BHP",
      "@--Message at 0.2 Days 6 Sep 2026:Shutting well TEST-7",
      " REPORT Summary of report step 1.0000 Days report step 1, 7 Sep 2026",
      " Total report steps: 1 Total time steps: 8 Total non-linear its: 41 Total linear its: 90",
      "@--Message at 1.0 Days 7 Sep 2026",
      "@ Shutting well TEST-6 - Unable to flow",
      "@ Injector cannot flow at limiting bhp",
      " REPORT Summary of report step 2.0000 Days report step 2, 8 Sep 2026",
      " Total report steps: 2 Total time steps: 17 Total non-linear its: 226 Total linear its: 697",
      " Unconverged stability checks 0 0",
      " Error summary",
      " Comments 1",
      " Warnings 0",
      " Problems 0",
      " Errors 0",
      " Bugs 0",
      " Final cpu 18.00 elapsed 18.00",
      " Total number of time steps forced to be accepted 0",
    ].join("\r\n");
    const file = Object.assign(new NodeBlob([log]), { name: "HiddenFile.PRT" });
    fireEvent.change(field("选择 PRT 日志"), { target: { files: [file] } });
    const view = within(screen.getByRole("region", { name: "计算日志验收" }));
    fireEvent.click(await view.findByText("无法流动关井 · 1"));
    expect(view.getByText(/TEST-6 · 注入井在井底压力限值下无法注入/)).toBeTruthy();
    expect(view.getByText(/#2 · 2026-09-08/)).toBeTruthy();
    fill("筛选井控井名", "TEST-6");
    fill("筛选井控类型", "");
    expect(view.getByText("诊断定位 · 2 条")).toBeTruthy();
    expect(view.queryByText(/TEST-7 ·/)).toBeNull();
    fireEvent.click(view.getByText(/TEST-6 · 井控切换 GAS → BHP/));
    expect(view.getByText(/#1 · 2026-09-07/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/HiddenAuthor|HiddenFile/);
    fireEvent.click(view.getByText("清空"));
    expect(view.queryByText("查看井控事件")).toBeNull();
    expect(calls).toEqual(before);
    expect(JSON.stringify(localStorage)).not.toMatch(/TEST-6|TEST-7|Hidden/);
  });

  it("reads local E100 well transitions from both export formats without uploading or persisting their names", async () => {
    mount();
    await ready();
    click("数模与后处理");
    click("计算日志");
    const before = calls.slice();
    const frame = "@ ****************************************";
    const stamp = "@--MESSAGE AT TIME 0.0 DAYS ( 1-JAN-2024):";
    const lines = [
      " ECLIPSE | generated | QA | 2022.2 |",
      stamp, "@ OPENING WELL QA_INJ AT TIME 0.00 DAYS", "@ CONTROLLED BY WATER RATE",
      stamp, frame, "@ * WELL QA_INJ IS SHUT AT TIME 0.00 DAYS *", frame,
      stamp, "@ SHUTTING WELL QA-PRD AT TIME 0.00 DAYS",
      stamp, frame, "@ * WELL QA-PRD HAS CHANGED TO *",
      "@ * CONTROL BY BOTTOM HOLE PRESSURE *", "@ * FROM TIME 0.00 DAYS . *", frame,
      stamp, "@ SHUTTING WELL C:\\private-dir\\Hidden AT TIME 0.00 DAYS",
      " BALANCE AT 0.00 DAYS *'PRIVATE_CASE' * ECLIPSE VERSION 2022.2",
      " REPORT 0 1 JAN 2024 * RUN *",
      " STEP 1 TIME= 1.00 DAYS ( +1.0 DAYS REPT 1 ITS) (2-JAN-2024)",
      " BALANCE AT 1.00 DAYS *'PRIVATE_CASE' * ECLIPSE VERSION 2022.2",
      " REPORT 1 2 JAN 2024 * RUN *",
      " END AT 1.00 DAYS *'PRIVATE_CASE' * ECLIPSE VERSION 2022.2",
      " REPORT 1 2 JAN 2024 * RUN *",
      " Error summary", " Comments  1", " Warnings  0", " Problems  0",
      " Errors  0", " Bugs  0", " Final cpu 1.00 elapsed 1.00",
      " Total number of time steps forced to be accepted 0",
    ];
    const file = Object.assign(new NodeBlob([lines.join("\r\n")]), { name: "QA100.PRT" });
    fireEvent.change(field("选择 PRT 日志"), { target: { files: [file] } });
    const view = within(screen.getByRole("region", { name: "计算日志验收" }));
    fireEvent.click(await view.findByText("查看井控事件"));
    expect(view.getByText(/2 口井 · 4 条/)).toBeTruthy();
    expect(view.getByText(/QA_INJ · 开井 · 水量控制/)).toBeTruthy();
    fill("筛选井控类型", "close");
    expect(view.getByText("诊断定位 · 2 条")).toBeTruthy();
    expect(view.getByText(/QA_INJ · 关井/)).toBeTruthy();
    expect(view.getByText(/QA-PRD · 关井/)).toBeTruthy();
    fill("筛选井控井名", "QA-PRD");
    fill("筛选井控类型", "change");
    fireEvent.click(view.getByText(/QA-PRD · 井控切换 至 BHP/));
    expect(view.getByText(/#1 · 2024-01-02/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Hidden|PRIVATE_CASE|private-dir|QA100/);
    fill("筛选井控类型", "close");
    fireEvent.click(view.getByText(/QA-PRD · 关井/));
    fireEvent.click(view.getByText("打开本机摘要"));
    fireEvent.change(field("本机摘要文件"), { target: { files: wellEventFixture() } });
    await screen.findByText("2 个时点");
    fill("搜索结果指标", "WSTAT");
    click("查看曲线");
    expect(await screen.findByText(/按状态码统计采样点数/)).toBeTruthy();
    expect(screen.queryByText("样本均值")).toBeNull();
    click("计算日志");
    fireEvent.click(view.getByText("核对同井时点"));
    const samples = within(view.getByRole("region", { name: "井控前后原始采样" }));
    expect(samples.getByText("1 · 生产")).toBeTruthy();
    expect(samples.getByText("3 · 关井")).toBeTruthy();
    expect(samples.getByTitle("150")).toBeTruthy();
    expect(samples.getByTitle("0")).toBeTruthy();
    fireEvent.click(view.getByText("改选本机摘要"));
    click("移除");
    click("计算日志");
    expect(view.queryByRole("table")).toBeNull();
    fireEvent.click(view.getByText("清空"));
    expect(view.queryByText("查看井控事件")).toBeNull();
    expect(calls).toEqual(before);
    expect(JSON.stringify(localStorage)).not.toMatch(/QA_INJ|QA-PRD|QA100|Hidden/);
  });

  it("keeps local result selection offline when no instance or matching summary is available", async () => {
    mount();
    await ready();
    click("数模与后处理");
    expect((screen.getByText("读取方案目录") as HTMLButtonElement).disabled).toBe(true);
    click("本机摘要");
    const before = calls.slice();
    fireEvent.change(field("本机摘要文件"), {
      target: { files: [new File(["invalid"], "A.SMSPEC"), new File(["x"], "B.S0001")] },
    });
    expect(await screen.findByText(/缺少与 A 同名/)).toBeTruthy();
    click("动态场切片");
    click("本机摘要");
    expect(calls).toEqual(before);
    expect(calls).not.toContain("execute");
    expect(localStorage.getItem(draftKey)).toBeNull();
  });

  it("inserts a self-contained section and rebases its references without running it", async () => {
    mount();
    await ready();
    click("子流程");
    fill("选区终点", "2");
    click("复制到选区后");
    await waitFor(() => expect(card(4)?.textContent).toContain("引用第 3 步"));
    expect(card(2).textContent).toContain("引用第 1 步");
    click("撤销修改");
    expect(card(3)).toBeUndefined();
    fireEvent.click(card(2));
    click("跟随选中");
    click("复制到选区后");
    expect(await screen.findByText(/依赖外部第 1 步/)).toBeTruthy();
    expect(card(3)).toBeUndefined();
    expect(calls).not.toContain("execute");
  });

  it("applies a scoped preview and restores exact parameters and breakpoints with undo", async () => {
    mount();
    await ready();
    fireEvent.click(within(card(2)).getByRole("button", { name: "设置第 2 步断点" }));
    fireEvent.click(card(1));
    click("局部修改");
    fill("局部修改指令", "nx=16");
    click("预览改参");
    await screen.findByRole("button", { name: "应用到草稿" });
    click("应用到草稿");
    expect(card(2).textContent).toContain("引用第 1 步");
    await save("应用局部改动");
    expect(stored(draftKey)[0].steps[0].params.nx).toBe(16);
    click("撤销修改");
    await save("撤销局部改动");
    expect(stored(draftKey)[0].steps).toEqual([plane, area]);
    expect(stored(draftKey)[0].breakpoints).toEqual([2]);
    expect(calls).not.toContain("execute");
  });

  it("builds native nodes and preserves links and breakpoints through removal undo and reload", async () => {
    const view = mount();
    await ready();
    click("原生步骤");
    click("GetSurfaceArea");
    expect(card(3).textContent).toContain("执行原生步骤");
    expect(card(3).textContent).toContain("引用第 2 步");
    fill("面积类型", "true");
    click("DefineObjectiveFunction");
    expect(card(4).textContent).toContain("待绑定 Petrel 工作流");
    expect(card(4).textContent).not.toContain("查看步骤参数");
    fill("原生工作流 ID", "native-4");
    fill("工作流变量 · JSON", '{"Surface":{"$id":2}}');
    expect(card(4).textContent).toContain("引用第 2 步");
    fireEvent.keyDown(
      within(card(4)).getByRole("button", { name: /DefineObjectiveFunction/ }),
      { key: "F9" },
    );
    click("删除第 2 步");
    expect(card(2).textContent).toContain("请重新绑定");
    expect(card(3).textContent).toContain("请重新绑定");
    expect(
      within(card(3))
        .getByLabelText("取消第 3 步断点")
        .getAttribute("aria-pressed"),
    ).toBe("true");
    click("撤销");
    await save("Trial");
    const [saved] = stored(draftKey);
    expect(saved).toMatchObject({
      name: "Trial",
      breakpoints: [4],
      workflowSteps: { "4": "DefineObjectiveFunction" },
    });
    expect(saved.steps[3].params.bindings).toEqual({ Surface: { $id: 2 } });
    view.unmount();
    mount();
    await ready();
    click("我的草稿");
    click("打开");
    expect(card(4).textContent).toContain("引用第 2 步");
    expect(screen.getByLabelText("取消第 4 步断点")).toBeTruthy();
    expect(calls).not.toContain("plan");
  });
  it("merges unrelated browser drafts and refuses to overwrite a newer revision", async () => {
    mount();
    await ready();
    const remote = { name: "Other", steps: [plane], time: "r1" };
    localStorage.setItem(draftKey, JSON.stringify([remote]));
    await save("Local");
    const rows = stored(draftKey);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toEqual(remote);
    const newer = { ...rows[0], steps: [area], time: "r2" };
    localStorage.setItem(draftKey, JSON.stringify([newer, remote]));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fill("流程名称", "Local");
    click("保存");
    await screen.findByText(/未覆盖其他版本/);
    expect(stored(draftKey)).toEqual([newer, remote]);
    expect(card(1).textContent).toContain("Lab_private");
    vi.spyOn(window, "prompt").mockReturnValue("Separate");
    click("另存为");
    await screen.findByText(/已保存到此浏览器/);
    expect(stored(draftKey).map((d: { name: string }) => d.name)).toEqual([
      "Separate",
      "Local",
      "Other",
    ]);
  });
  it("rejects malformed imports without replacing an edited workflow", async () => {
    mount();
    await ready();
    fill("流程名称", "Unsaved");
    click("设置第 2 步断点");
    click("我的草稿");
    const input = screen.getByPlaceholderText(/可粘贴/);
    for (const step of [
      { op: ["project.info"] },
      { op: plane.op, params: { name: { $id: 1 } } },
    ]) {
      fireEvent.change(input, {
        target: { value: JSON.stringify({ steps: [step] }) },
      });
      click("导入工作台");
      expect(screen.getByText(/无法导入/)).toBeTruthy();
    }
    click("工作台");
    expect((field("流程名称") as HTMLInputElement).value).toBe("Unsaved");
    expect(card(1).textContent).toContain("Lab_private");
    expect(screen.getByLabelText("取消第 2 步断点")).toBeTruthy();
  });
  it("keeps sanitized lesson counts separate from drafts and other experts", async () => {
    const first = mount();
    await ready();
    click("原生步骤");
    click("DepthConvert3DGrid");
    click("校验流程");
    await waitFor(() =>
      expect(document.querySelector(".pt-result")?.textContent).toContain(
        "需先绑定已在 Petrel",
      ),
    );
    expect(calls).not.toContain("plan");
    fill("原生工作流 ID", "sensitive-original-id");
    click("校验流程");
    await screen.findByText(/参数校验通过/);
    await save("Never In History");
    click("我的草稿");
    const history = document.querySelector<HTMLElement>(".px-history")!;
    fireEvent.click(
      within(history).getByText(/搭建经验/, { selector: "summary" }),
    );
    expect(history.textContent).toContain("需要原生工作流");
    expect(history.textContent).toContain("参数校验 · 已通过");
    const encoded = localStorage.getItem(memoryKey)!;
    expect(encoded).not.toMatch(
      /Never In History|sensitive-original-id|Lab_private|project|params|token/i,
    );
    for (const event of JSON.parse(encoded).items)
      expect(Object.keys(event).sort()).toEqual(["n", "op", "phase", "reason"]);
    first.unmount();
    agent = "other";
    const next = mount();
    await ready();
    click("我的草稿");
    expect(document.querySelector(".px-history")!.textContent).toContain(
      "0 条",
    );
    expect(document.querySelector(".pt-saved")).toBeNull();
    next.unmount();
    agent = "lab";
    mount();
    await ready();
    click("我的草稿");
    fireEvent.click(document.querySelector(".px-history summary")!);
    expect(screen.getByText(/需要原生工作流/)).toBeTruthy();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    click("清空搭建经验");
    await waitFor(() => expect(stored(memoryKey).items).toEqual([]));
    expect(stored(draftKey)[0].name).toBe("Never In History");
  });
});

// No live host. All requests, including project-only reviews, are intercepted.
function mountCommandChecks() {
  const fallback = globalThis.fetch;
  const seen: string[] = [];
  const check = {
    fields: { command_id: { type: "str", required: true } },
    values: {},
    requires_confirmation: false,
  };
  const controls = {
    project: "same-project",
    pid: 57,
    dirty: false as boolean | null,
    pending: null as Promise<void> | null,
  };
  const commandSchema = {
    ...schema,
    operations: {
      ...schema.operations,
      "commands.check": check,
      "commands.list": { ...check, fields: {} },
      "commands.invoke": { ...check, requires_confirmation: true },
    },
    templates: [
      {
        id: "plane",
        name: "Command fixture",
        steps: [{ op: "commands.check", params: { command_id: "available" } }],
      },
    ],
  };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const endpoint = String(url).replace(/^\/api\/petrel\//, "");
    if (endpoint === "schema") return Response.json(commandSchema);
    if (endpoint === "instances")
      return Response.json({ ok: true, pids: [57], pinned: null });
    if (!["connection", "plan", "debug", "execute"].includes(endpoint))
      return fallback(url, init);
    if (new Headers(init.headers).get("X-Petrel-Pid") !== "57")
      return fallback(url, init);
    if (endpoint === "connection" && init.method === "GET" && !init.body) {
      seen.push("connection");
      if (controls.pending) await controls.pending;
      return Response.json({
        ok: true,
        project: controls.project,
        bridge: { pid: controls.pid },
        result: { name: "Fixture", open: true, dirty: controls.dirty, writable: true },
      });
    }
    const body = JSON.parse(String(init.body));
    const op = body.steps?.[0]?.op;
    if (
      op !== "commands.check" ||
      body.steps.length !== 1 ||
      (endpoint !== "plan" && (!body.read_only || body.project !== "same-project"))
    ) {
      blocked.push(endpoint);
      throw Error("Unexpected command");
    }
    const id = body.steps[0].params.command_id;
    seen.push(endpoint + "/" + id);
    if (id === "unsafe") {
      return Response.json({
        ok: false,
        executed: false,
        error: {
          code: "COMMAND_UNSAFE_PROBE",
          target: id,
          index: 1,
          submitted: false,
          errors: { command_id: "该 ID 的可用性检查已拦截" },
        },
      });
    }
    const code = new Map([
      ["changed", "COMMAND_STATE_CHANGED"],
      ["unverified", "COMMAND_STATE_UNVERIFIED"],
      ["context", "COMMAND_CONTEXT_UNAVAILABLE"],
      ["wrong-id", "COMMAND_STATE_CHANGED"],
      ["text", "OTHER_ERROR"],
    ]).get(id);
    const error = code
      ? {
          code,
          index: 1,
          message: "COMMAND_STATE_CHANGED",
          target: id === "wrong-id" ? "someone-else" : id,
        }
      : undefined;
    const result = !code
      ? {
          command_id: id,
          enabled: id !== "disabled",
          supported: id !== "unsupported",
          invoked: false,
          verified: id !== "incomplete",
        }
      : undefined;
    return Response.json({
      ok: !code,
      executed: true,
      requires_confirmation: false,
      error,
      session: "command-session",
      completed: code ? [] : [1],
      steps: [{ index: 1, op, ok: !code, error, result, request_id: "receipt" }],
    });
  });
  mount();
  return { seen, controls };
}

describe("Petrel command safety in the mounted workflow editor", () => {
  const notice = () => screen.getByLabelText("命令安全提示");
  const start = "检查命令上下文";

  it("separates registration, actual context and executable support and honors cancellation", async () => {
    const { seen } = mountCommandChecks();
    await ready();
    expect(card(1).textContent).toContain("上下文检查");
    expect(card(1).textContent).not.toContain("只读");
    expect(notice().textContent).toContain("未保存标记");
    const prompt = vi.spyOn(window, "confirm").mockReturnValue(false);
    click(start);
    await ready();
    expect(prompt).toHaveBeenCalledWith(expect.stringContaining("未保存标记"));
    expect(seen).toEqual(["connection"]);
    prompt.mockReturnValue(true);
    for (const [id, message] of [
      ["available", "上下文已启用 · 支持直接调用"],
      ["disabled", "当前未启用 · 支持直接调用"],
      ["unsupported", "上下文已启用 · 不支持直接调用"],
    ]) {
      fill("命令 ID", id);
      click(start);
      await waitFor(() => expect(notice().textContent).toContain(message));
    }
    fill("命令 ID", "incomplete");
    click(start);
    await screen.findByText("检查命令 · 检查状态待核实");
    expect(notice().textContent).not.toContain("上下文已启用");
    click("命令目录");
    expect(notice().textContent).toContain("仅说明宿主已登记");
    expect(seen).toEqual([
      "connection",
      "execute/available",
      "execute/disabled",
      "execute/unsupported",
      "execute/incomplete",
    ]);
  });

  it("warns about the check before native confirmation and permits no request on cancel", async () => {
    const { seen } = mountCommandChecks();
    await ready();
    const prompt = vi.spyOn(window, "confirm").mockReturnValue(true);
    click("新建");
    click("执行命令");
    fill("命令 ID", "available");
    expect(notice().textContent).toContain("弹出执行确认框前");
    prompt.mockReturnValue(false);
    click("提交确认");
    await ready();
    expect(prompt).toHaveBeenLastCalledWith(
      expect.stringContaining("检查命令上下文就可能触发未保存标记"),
    );
    expect(seen).toEqual(["connection"]);
  });

  it("anchors unsafe IDs to the field and never treats matching ordinary text as a coded fault", async () => {
    const { seen } = mountCommandChecks();
    await ready();
    const prompt = vi.spyOn(window, "confirm").mockReturnValue(true);
    fill("命令 ID", "unsafe");
    click("校验本步");
    await waitFor(() => expect(notice().textContent).toContain("COMMAND_UNSAFE_PROBE"));
    expect(field("命令 ID").parentElement?.textContent).toContain("已拦截");
    expect(prompt).not.toHaveBeenCalled();
    expect(screen.queryByText("只复查工程")).toBeNull();
    click(start);
    expect(seen).toEqual(["connection", "plan/unsafe"]);
    fill("命令 ID", "text");
    click(start);
    await screen.findByText(/未完成 · OTHER_ERROR/);
    expect(screen.queryByText("只复查工程")).toBeNull();
    fill("命令 ID", "wrong-id");
    click(start);
    await waitFor(() => expect(notice().textContent).toContain("无法匹配原命令"));
    expect(screen.queryByText("只复查工程")).toBeNull();
  });

  it("reviews only the same project and PID, without double submission or clearing a dirty flag", async () => {
    const { seen, controls } = mountCommandChecks();
    await ready();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fill("命令 ID", "changed");
    click(start);
    const review = await screen.findByRole("button", { name: "只复查工程" });
    expect(notice().textContent).toContain("原命令 ID · changed");
    let finish!: () => void;
    controls.dirty = true;
    controls.pending = new Promise<void>((resolve) => { finish = resolve; });
    fireEvent.click(review);
    fireEvent.click(review);
    finish();
    await waitFor(() => expect(notice().textContent).toContain("当前有未保存状态"));
    expect(notice().textContent).toContain("未重发命令");
    click(start);
    expect(seen).toEqual(["connection", "execute/changed", "connection"]);
    controls.pid = 99;
    click("只复查工程");
    await waitFor(() => expect(notice().textContent).toContain("未核实原工程"));
    controls.pid = 57;
    controls.project = "different-project";
    click("只复查工程");
    await ready();
    expect(notice().textContent).toContain("未核实原工程");
    expect(notice().textContent).not.toContain("已复查原工程");
    fill("命令 ID", "context");
    expect(screen.queryByText("只复查工程")).toBeNull();
    controls.project = "same-project";
    click(start);
    await waitFor(() => expect(notice().textContent).toContain("不能据此判断命令已禁用"));
    expect(seen.slice(3)).toEqual(["connection", "connection", "execute/context"]);
  });

  it("keeps a real breakpoint and stops at an unverified command without exposing a retry", async () => {
    const { seen, controls } = mountCommandChecks();
    await ready();
    const prompt = vi.spyOn(window, "confirm").mockReturnValue(true);
    fill("命令 ID", "unverified");
    click("设置第 1 步断点");
    click("按断点运行");
    await screen.findByText("继续");
    expect(prompt).not.toHaveBeenCalled();
    expect(seen).toEqual(["connection"]);
    click("继续");
    await waitFor(() => expect(notice().textContent).toContain("COMMAND_STATE_UNVERIFIED"));
    expect(prompt).toHaveBeenCalledWith(expect.stringContaining("未保存标记"));
    expect(screen.queryByText("仅重试第 1 步")).toBeNull();
    controls.dirty = null;
    click("只复查工程");
    await waitFor(() => expect(notice().textContent).toContain("无法读取工程的未保存标记"));
    expect(screen.getByLabelText("取消第 1 步断点")).toBeTruthy();
    click("仅运行当前");
    expect(seen).toEqual(["connection", "debug/unverified", "connection"]);
  });
});
