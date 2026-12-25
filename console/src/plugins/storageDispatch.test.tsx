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
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("uses the field map to stop a well and keeps the previous study on a rejected constraint", async () => {
  const id = "a".repeat(32);
  const scenario = {
    id,
    name: "试验库",
    modes: { out: { next: "2025-02-03", end: "2025-02-02", rate: 10 } },
    network: {
      points: { W1: { xy: [1, 1], station: "S", tags: [], hints: [] } },
      stations: { S: [0, 0] },
      segments: [],
    },
  };
  const send = vi.fn(async (url: string, options: RequestInit) => {
    if (url.endsWith("/fields"))
      return new Response(JSON.stringify([{ id, name: scenario.name }]));
    if (url.endsWith("/" + id)) return new Response(JSON.stringify(scenario));
    expect(url).toBe("/storage-dispatch/fields/" + id + "/study");
    const input = JSON.parse(String(options.body));
    if (input.pMin > input.pMax)
      return new Response(
        JSON.stringify({ detail: { message: "油压下限高于上限" } }),
        { status: 422 },
      );
    const off = input.controls.W1?.status === "off";
    const flow = off ? 0 : 10;
    const day = {
      date: "2025-02-03",
      rates: [flow],
      observed: [null],
      target: 10,
      flow,
      gap: 10 - flow,
      peak: flow / 10,
      stations: [{ name: "S", flow, count: 1, capacity: 10 }],
    };
    return new Response(
      JSON.stringify({
        cut: "2025-02-02",
        wells: [
          {
            name: "W1",
            station: "S",
            limits: [flow],
            reason: off ? "手动停井" : "",
            samples: 2,
          },
        ],
        stations: [{ name: "S", limit: 10 }],
        results: [{ id: "balance", days: [day], gap: 10 - flow }],
      }),
    );
  });
  vi.stubGlobal("QwenPaw", {
    host: { React, fetch: send },
    registerRoutes(_: string, routes: { component: React.ComponentType }[]) {
      render(React.createElement(routes[0].component));
    },
  });
  new Function(
    fs.readFileSync(
      path.resolve("../plugins/apps/storage-dispatch/ui/index.js"),
      "utf8",
    ),
  )();
  fireEvent.click(await screen.findByLabelText("定位W1"));
  fireEvent.click(screen.getByText("调整本井约束"));
  fireEvent.change(screen.getByLabelText("参配状态"), {
    target: { value: "off" },
  });
  fireEvent.click(screen.getByText("应用并重算"));
  expect(await screen.findByText(/当日缺口 10 万方/)).toBeTruthy();
  expect(
    JSON.parse(String(send.mock.calls[send.mock.calls.length - 1][1].body))
      .controls.W1.status,
  ).toBe("off");
  fireEvent.click(screen.getByText("任务与约束"));
  fireEvent.change(screen.getByLabelText("基准油压下限 · MPa"), {
    target: { value: "14" },
  });
  fireEvent.change(screen.getByLabelText("基准油压上限 · MPa"), {
    target: { value: "12" },
  });
  fireEvent.click(screen.getByText("应用并重算"));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "油压下限高于上限",
  );
  expect(screen.getByText(/当日缺口 10 万方/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("基准油压上限 · MPa"), {
    target: { value: "18" },
  });
  fireEvent.click(screen.getByText("应用并重算"));
  await screen.findByText(/手动停井/);
  expect(
    JSON.parse(String(send.mock.calls[send.mock.calls.length - 1][1].body))
      .pMax,
  ).toBe(18);
});

it("keeps well and node settings across peak and resource studies and returns the group quota", async () => {
  const project = "b".repeat(32),
    snapshot = "c".repeat(32);
  const field = "/storage-dispatch/fields/" + project;
  const info = {
    id: project,
    name: "试验库",
    modes: { out: { next: "2025-01-03", end: "2025-01-02", rate: 12 } },
    network: {
      stations: { S: [0, 0] },
      points: { W: { xy: [1, 1], hints: [], tags: [], station: "S" } },
      segments: [],
    },
  };
  const inputs: Array<{
    scenario: string;
    targets: number[];
    nodes: Record<string, { cap: number }>;
    peakDays: number;
  }> = [];
  let saved: unknown;
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    const json = (obj: unknown) => new Response(JSON.stringify(obj));
    if (url.endsWith("/fields")) return json([info]);
    if (url === field) return json(info);
    if (url === field + "/studies") return json([]);
    if (url === field + "/studies/" + snapshot) return json(saved);
    const request = JSON.parse(String(options.body));
    const restore = url === field + "/study?restore=true";
    const body = restore ? request.plan : request;
    if (restore) {
      expect(request.report).toBeUndefined();
      if (request.revision !== "v2")
        return new Response(JSON.stringify({ detail: "管网版本不一致" }), {
          status: 422,
        });
    }
    if (url.endsWith("/validate")) {
      expect(body.sites[0].fieldLink).toMatchObject({
        project,
        snapshot,
        mode: "out",
        start: "2025-01-03",
      });
      expect(body.sites[0].series[0]).toEqual({ out: 8, inj: 0 });
      return json(body);
    }
    if (url.endsWith("/solve")) {
      const days = body.demand.map(() => ({
        date: body.start,
        target: 12,
        actual: 5,
        gap: 7,
        sites: [
          {
            name: "试验库",
            flow: 5,
            stock: 10,
            load: 0.5,
            binding: [],
            wells: [],
          },
        ],
      }));
      return json({
        notes: [],
        results: [
          {
            id: "balanced",
            days,
            cost: 0,
            gap: 49,
            out: 35,
            inj: 0,
            peakLoad: 0.5,
          },
        ],
      });
    }
    if (url.endsWith("?save=true")) saved = body;
    inputs.push(body);
    const peak = body.scenario === "peak";
    const n = peak ? body.peakDays : body.targets.length;
    const q = body.nodes?.S?.cap ?? 12;
    const d = {
      date: "2025-01-03",
      flow: q,
      gap: 0,
      target: q,
      peak: 1,
      rates: [q],
      observed: [null],
      stations: [{ name: "S", flow: q, count: 1, capacity: 12 }],
    };
    const days = Array.from({ length: n }, (_, i) => ({
      ...d,
      date: "2025-01-" + String(3 + i).padStart(2, "0"),
    }));
    const ids = peak
      ? ["firm", "volume"]
      : body.scenario === "economic"
      ? ["balance", "resource"]
      : ["balance"];
    return json({
      snapshot,
      plan: restore ? body : undefined,
      cut: "2025-01-02",
      wells: [
        {
          name: "W",
          station: "S",
          limits: Array(n).fill(12),
          water: 0.1,
          reason: "",
        },
      ],
      stations: [{ name: "S", limit: 12 }],
      results: ids.map((id) => ({
        id,
        days,
        gap: 0,
        total: q * n,
        water: id === "resource" ? 3 : 4,
        floorRate: q,
      })),
    });
  });
  vi.stubGlobal("QwenPaw", {
    host: { React, fetch },
    registerRoutes(_: string, routes: { component: React.ComponentType }[]) {
      render(React.createElement(routes[0].component));
    },
  });
  new Function(
    fs.readFileSync(
      path.resolve("../plugins/apps/storage-dispatch/ui/index.js"),
      "utf8",
    ),
  )();
  fireEvent.click(await screen.findByText("工程与快照"));
  const upload = await screen.findByLabelText("载入方案 JSON 并复算");
  const restoreFile = (revision: string) =>
    fireEvent.change(upload, {
      target: {
        files: [
          {
            name: "study.json",
            text: async () =>
              JSON.stringify({
                sources: ["test"],
                revision,
                plan: { ...inputs[0], scenario: "peak", peakDays: 10 },
                report: { results: [] },
              }),
          },
        ],
      },
    });
  restoreFile("v1");
  expect(await screen.findByRole("alert")).toHaveTextContent("管网版本不一致");
  expect(screen.queryByLabelText("冲峰窗口")).toBeNull();
  restoreFile("v2");
  await screen.findByText(/冲峰窗口 10 天/);
  expect(screen.getByLabelText("冲峰窗口")).toHaveValue("10");
  fireEvent.click(screen.getByText("正常调峰"));
  await waitFor(() => expect(screen.queryByLabelText("冲峰窗口")).toBeNull());
  fireEvent.click(screen.getByText("冲峰能力最大"));
  fireEvent.change(await screen.findByLabelText("冲峰窗口"), {
    target: { value: "14" },
  });
  await screen.findByText(/冲峰窗口 14 天/);
  fireEvent.click(screen.getByLabelText("设置S节点边界"));
  fireEvent.change(screen.getByLabelText("日上限"), { target: { value: "8" } });
  fireEvent.click(screen.getByText("应用节点并重算"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(inputs[inputs.length - 1]).toMatchObject({
    scenario: "peak",
    peakDays: 14,
    nodes: { S: { cap: 8, station: "S" } },
  });
  fireEvent.click(screen.getByText("经济最优"));
  await waitFor(() =>
    expect(screen.getByLabelText("单库策略")).toHaveValue("resource"),
  );
  fireEvent.click(screen.getByText("加入库群"));
  fireEvent.click(screen.getByText("以此新建库群方案"));
  const button = await screen.findByText("回传分井校核");
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await screen.findByText(/库群任务已回传/);
  expect(inputs[inputs.length - 1]).toMatchObject({
    scenario: "economic",
    nodes: { S: { cap: 8 } },
    targets: Array(7).fill(5),
  });
});
function mount() {
  const inputs: Array<{ demand: number[]; sites: { enabled: boolean }[] }> = [];
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    if (url === "/storage-dispatch/fields") return new Response("[]");
    expect(url).toBe("/storage-dispatch/solve");
    const plan = JSON.parse(String(options.body));
    inputs.push(plan);
    const days = [
      {
        date: plan.start,
        target: 10,
        actual: 10,
        gap: 0,
        sites: [
          {
            name: "北岭库",
            flow: 10,
            stock: 125,
            load: 0.5,
            binding: [],
            wells: [{ name: "N-01", flow: 10, limit: 20 }],
          },
        ],
      },
    ];
    return new Response(
      JSON.stringify({
        notes: [],
        results: ["balanced", "economic", "reserve", "proportional"].map(
          (id) => ({
            id,
            days,
            cost: 1,
            gap: 0,
            out: 10,
            inj: 0,
            peakLoad: 0.5,
          }),
        ),
      }),
    );
  });
  vi.stubGlobal("QwenPaw", {
    host: { React, fetch },
    registerRoutes(
      id: string,
      routes: { path: string; component: React.ComponentType }[],
    ) {
      expect(id).toBe("storage-dispatch");
      expect(routes[0].path).toBe("/apps/storage-dispatch");
      render(React.createElement(routes[0].component));
    },
  });
  new Function(
    fs.readFileSync(
      path.resolve("../plugins/apps/storage-dispatch/ui/index.js"),
      "utf8",
    ),
  )();
  return inputs;
}

it("invalidates old allocations and submits only enabled sites for a signed scenario", async () => {
  const inputs = mount();
  fireEvent.click(await screen.findByText("分井"));
  expect(screen.getByText("N-01")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("启用西川库"));
  fireEvent.click(screen.getByLabelText("启用东湾库"));
  expect(screen.queryByText("N-01")).toBeNull();
  expect(screen.getByText("单库调配")).toBeTruthy();
  fireEvent.click(screen.getByText("编辑"));
  fireEvent.change(screen.getByLabelText("每日净需求"), {
    target: { value: "-18, 0, 20" },
  });
  fireEvent.click(screen.getByText("应用场景"));
  fireEvent.click(screen.getByText("运行优化"));
  await screen.findByText("分井");
  expect(inputs[inputs.length - 1]?.demand).toEqual([-18, 0, 20]);
  expect(inputs[inputs.length - 1]?.sites.map((s) => s.enabled)).toEqual([
    true,
    false,
    false,
  ]);
});

it("opens strategy results and applies a zero well limit to the draft", async () => {
  const inputs = mount();
  await screen.findByText("分井");
  fireEvent.click(screen.getByText("策略比选"));
  fireEvent.click(screen.getAllByText("查看计划")[1]);
  expect(screen.getByLabelText("调度策略")).toHaveValue("economic");
  fireEvent.click(
    within(screen.getByRole("complementary")).getByText("北岭库"),
  );
  fireEvent.change(screen.getByLabelText("N-01采气上限"), {
    target: { value: "0" },
  });
  fireEvent.click(screen.getByText("应用库参数"));
  fireEvent.click(screen.getByText("运行优化"));
  await screen.findByText("分井");
  expect(inputs[inputs.length - 1]?.sites[0]).toMatchObject({
    wells: expect.arrayContaining([
      expect.objectContaining({ name: "N-01", out: 0 }),
    ]),
  });
});
