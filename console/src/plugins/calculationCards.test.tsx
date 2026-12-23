import fs from "node:fs";
import path from "node:path";
import React from "react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import zh from "../locales/zh.json";
import GenericToolCard from "../components/Chat/ToolCards/cards/GenericToolCard";
import { Alert, Button, Card, InputNumber, Table } from "antd";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

type Append = (context: { data: { output: unknown[] } }) => React.ReactNode;

function load(bundle: string) {
  let append!: Append;
  const tools = new Map<string, React.ComponentType<{ data: unknown }>>();
  Reflect.set(window, "QwenPaw", {
    host: {
      React,
      antd: { Alert, Button, Card, InputNumber, Table },
      antdIcons: {},
      getApiUrl: (s: string) => "/api" + s,
      getApiToken: () => "",
      getSelectedAgentId: () => "default",
      getCurrentSessionId: () => "calc-chat",
      fetch: async () => new Response(JSON.stringify({ enabled: true })),
    },
    menu: { add: vi.fn(), snapshot: () => [] },
    route: { add: vi.fn() },
    chat: {
      toolRender: (
        _: string,
        name: string,
        fn: React.ComponentType<{ data: unknown }>,
      ) => {
        tools.set(name, fn);
        return { dispose() {} };
      },
      response: {
        append: (_: string, fn: Append, options: { id: string }) => {
          if (options.id === "ugsci.genui.response-append") append = fn;
          return { dispose() {} };
        },
      },
    },
  });
  new Function(fs.readFileSync(path.resolve(process.cwd(), bundle), "utf8"))();
  return { append, tools };
}

function node(
  kind: string,
  props: Record<string, unknown>,
  ...children: unknown[]
) {
  return { kind, props, children, nodeId: crypto.randomUUID() };
}

const snapshot = (id: string, ...children: unknown[]) => ({
  ok: true,
  kind: "genui",
  ui_id: id,
  revision: 1,
  tree: { schemaVersion: "1", root: node("Stack", {}, ...children) },
});

function historical(payload: unknown) {
  return {
    type: "tool_result",
    name: "ugsci_storage_inventory_evaluate",
    output: [{ type: "text", text: JSON.stringify(payload) }],
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, "QwenPaw");
});

it("shows the localized name in the host tool header before results arrive", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "zh", resources: { zh: { translation: zh } } });
  const content = {
    type: "tool_call",
    id: "run-1",
    name: "ugsci_storage_inventory_evaluate",
    params: {},
    status: "calling",
  } as const;
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <GenericToolCard content={content} isStreaming />
    </I18nextProvider>,
  );
  const summary = container.querySelector("summary");
  expect(summary).toHaveTextContent("评估储气库库存");
  expect(summary).not.toHaveTextContent(/ugsci_|Output|Input/);
});

describe.each([
  "../plugins/bundle/ugsci/ui/dist/index.js",
  "../src/qwenpaw/plugins_bundle/ugsci/ui/dist/index.js",
])("calculation cards in %s", (bundle) => {
  it("summarizes historical calculations in Chinese and mounts details only on demand", async () => {
    const { append } = load(bundle);
    const genui = snapshot(
      "ui_dom_storage_inventory_evaluate",
      node("Heading", { level: 2, value: "storage · inventory · evaluate" }),
      node(
        "KpiBoard",
        {},
        node("MetricCard", { title: "book inventory", value: "0 m³" }),
        node("MetricCard", { title: "effective inventory", value: "12 m³" }),
      ),
      node(
        "Grid",
        {},
        node("Stat", { label: "book inventory", value: "0 m³" }),
        node("Stat", { label: "feasible", value: "false" }),
        node("Stat", { label: "layer count", value: "7" }),
      ),
      node("Alert", {
        severity: "warning",
        title: "Warnings",
        message:
          "The effective-inventory value is a calculation/review candidate, not an approved capacity.",
      }),
      node(
        "Table",
        { headers: ["name", "produced_gas"] },
        node(
          "TableRow",
          {},
          node("TableCell", { value: "A-1" }),
          node("TableCell", { value: "3 m³" }),
        ),
      ),
    );
    const view = render(
      <>{append({ data: { output: [historical({ genui })] } })}</>,
    );
    const card = await screen.findByRole("region", { name: "储气库库存评估" });
    const ui = within(card);
    expect(ui.getAllByText("账面库存")).toHaveLength(1);
    expect(ui.getByText("0 m³")).toBeVisible();
    expect(ui.getByText("否")).toBeVisible();
    expect(ui.getByText(/尚未核定为库容/)).toBeVisible();
    expect(ui.queryByText("层数")).toBeNull();
    expect(
      view.container.querySelector(".qwenpaw-genui-export-target"),
    ).toBeNull();
    fireEvent.click(ui.getByRole("button", { name: "展开详情" }));
    expect(ui.getByText("层数")).toBeVisible();
    expect(ui.getByText("累计产气量")).toBeVisible();
    expect(ui.getByText("A-1")).toBeVisible();
    expect(ui.getByRole("button", { name: "导出网页" })).toBeVisible();
    expect(card).not.toHaveTextContent(/Warnings|inventory|false|produced_gas/);
    fireEvent.click(ui.getByRole("button", { name: "收起详情" }));
    expect(ui.getByText("层数")).not.toBeVisible();
  });

  it("keeps mixed calculation results and opens the correct derivation without duplicating its tree", async () => {
    const { append } = load(bundle);
    const trace = {
      operation: "reservoir.material_balance.gas_pz",
      trace: {
        formula_id: "gas_pz",
        formula_name: "Dry-gas p/z material balance",
        steps: [],
      },
      result: { estimated_ogip: 123, recovery_factor: 0.2 },
      units: { estimated_ogip: "m³" },
      provenance: { input_fingerprint: "case1", unit_audit: { ok: false } },
      genui: snapshot(
        "ui_trc_gas_pz",
        node("Heading", { level: 2, value: "重复推导" }),
      ),
    };
    const other = snapshot(
      "ui_dom_production_decline_forecast",
      node("Heading", { level: 2, value: "production · decline · forecast" }),
      node("Grid", {}, node("Stat", { label: "model", value: "exponential" })),
    );
    const event = vi.fn();
    window.addEventListener("qwenpaw:open-compute-workbench", event);
    try {
      render(
        <>
          {append({
            data: {
              output: [
                {
                  type: "plugin_call_output",
                  content: [
                    { data: { name: "ugsci_trace_calculation" } },
                    { data: { output: JSON.stringify(trace) } },
                  ],
                },
                historical({ genui: other }),
              ],
            },
          })}
        </>,
      );
      expect(await screen.findByText("指数递减")).toBeVisible();
      expect(screen.queryByText("重复推导")).toBeNull();
      expect(screen.getByText("干气气藏物质平衡")).toBeVisible();
      expect(screen.getByText("123 m³")).toBeVisible();
      expect(screen.getByText("20%")).toBeVisible();
      expect(screen.getByText("单位检查未通过")).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "查看推导" }));
      expect(event.mock.calls[0][0].detail.uiId).toBe("gas_pz:case1");
    } finally {
      window.removeEventListener("qwenpaw:open-compute-workbench", event);
    }
  });

  it("prioritizes inventories over counts and retries printing the named calculation in place", async () => {
    const { append } = load(bundle);
    const genui = snapshot(
      "ui_dom_storage_inventory_evaluate",
      node(
        "Grid",
        {},
        node("Stat", { label: "layer count", value: "1" }),
        node("Stat", { label: "design capacity", value: "100 1e8_sm3" }),
        node("Stat", { label: "book inventory", value: "62 1e8_sm3" }),
        node("Stat", { label: "effective inventory", value: "60 1e8_sm3" }),
      ),
    );
    render(<>{append({ data: { output: [historical({ genui })] } })}</>);
    const card = await screen.findByRole("region", { name: "储气库库存评估" });
    expect(
      Array.from(card.querySelectorAll("dd"), (item) => item.textContent),
    ).toEqual(["60 亿标方", "62 亿标方", "100 亿标方"]);
    fireEvent.click(within(card).getByRole("button", { name: "展开详情" }));
    const print = within(card).getByRole("button", { name: "打印或保存" });
    const write = vi.fn();
    const popup = {
      document: {
        open: vi.fn(),
        write,
        close: vi.fn(),
        readyState: "complete",
      },
      focus: vi.fn(),
      print: vi.fn(),
      close: vi.fn(),
      opener: window as unknown,
    };
    vi.spyOn(window, "open")
      .mockReturnValueOnce(null)
      .mockReturnValueOnce(popup as unknown as Window);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fireEvent.click(print);
    expect(await within(card).findByRole("alert")).toHaveTextContent(
      "允许弹窗后重试",
    );
    expect(warn).toHaveBeenCalled();
    fireEvent.click(print);
    await vi.waitFor(() => expect(popup.print).toHaveBeenCalledOnce());
    expect(popup.opener).toBeNull();
    expect(write.mock.calls[0][0]).toContain("<title>储气库库存评估</title>");
    expect(write.mock.calls[0][0]).toContain("60 亿标方");
    expect(within(card).queryByRole("alert")).toBeNull();
  });

  it("keeps separate runs of one calculation distinct and applies patches to the right run", async () => {
    const { append } = load(bundle);
    const run = (value: string, revision: number, base?: number) => {
      const genui = {
        ...snapshot(
          "ui_dom_storage_inventory_evaluate",
          node(
            "Grid",
            {},
            node("Stat", { label: "effective inventory", value }),
          ),
        ),
        revision,
        ...(base ? { kind: "genui_patch", base_revision: base } : {}),
      };
      return append({ data: { output: [historical({ genui })] } });
    };
    const view = render(
      <>
        {run("60 m³", 1)}
        {run("70 m³", 2)}
      </>,
    );
    expect(await screen.findByText("60 m³")).toBeVisible();
    expect(await screen.findByText("70 m³")).toBeVisible();
    view.rerender(
      <>
        {run("60 m³", 1)}
        {run("70 m³", 2)}
        {run("71 m³", 3, 2)}
      </>,
    );
    expect(await screen.findByText("71 m³")).toBeVisible();
    expect(screen.getByText("60 m³")).toBeVisible();
    expect(screen.queryByText("70 m³")).toBeNull();
  });

  it("keeps edited inputs when a historical derivation is collapsed and reopened", async () => {
    const { append } = load(bundle);
    const genui = snapshot(
      "ui_trc_sample",
      node("Heading", { level: 2, value: "Dry-gas p/z material balance" }),
      node("Divider", { label: "输入参数" }),
      node("NumberInput", {
        label: "Initial pressure (p_i)",
        name: "initial_pressure",
        value: 23,
      }),
      node("MetricCard", { title: "estimated ogip", value: "100 m³" }),
      node("MetricCard", { title: "recovery factor", value: "0.5" }),
    );
    render(<>{append({ data: { output: [historical({ genui })] } })}</>);
    const open = await screen.findByRole("button", { name: "查看推导" });
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.getByText("50%")).toBeVisible();
    expect(screen.queryByText(/已核验/)).toBeNull();
    fireEvent.click(open);
    expect(screen.getByText("输入参数")).toBeVisible();
    const input = screen.getByRole("spinbutton", { name: "初始压力" });
    fireEvent.change(input, { target: { value: "35" } });
    fireEvent.click(screen.getByRole("button", { name: "收起详情" }));
    expect(input).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "查看推导" }));
    expect(screen.getByRole("spinbutton", { name: "初始压力" })).toHaveValue(
      "35",
    );
  });

  it("keeps progress compact and never calls a failed calculation verified", () => {
    const { tools } = load(bundle);
    const Tool = tools.get("ugsci_trace_calculation")!;
    const view = render(<Tool data={{ status: "in_progress", content: [] }} />);
    expect(screen.getByRole("status")).toHaveTextContent("计算中");
    view.rerender(
      <Tool
        data={{
          status: "completed",
          content: [
            {},
            { data: { output: { ok: false, message: "INVALID_PRESSURE" } } },
          ],
        }}
      />,
    );
    expect(screen.getByText(/计算失败/)).toBeVisible();
    expect(screen.queryByText(/已核验|已完成/)).toBeNull();
    expect(screen.getByText("INVALID_PRESSURE")).not.toBeVisible();
    fireEvent.click(screen.getByText(/计算失败/));
    expect(screen.getByText("INVALID_PRESSURE")).toBeVisible();
  });
});
