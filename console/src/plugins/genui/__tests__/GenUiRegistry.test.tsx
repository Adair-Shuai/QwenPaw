/**
 * Tests for GenUiRegistry / GenUiTreeView component.
 *
 * Covers plan section 9.2:
 * - Unknown node kind renders safe fallback (no crash, no unescaped HTML)
 * - Known nodes render correctly (Stack, Text, etc.)
 * - Chart rendering (SVG-based)
 * - Empty/missing props handled gracefully
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import * as React from "react";
import { GenUiTreeView } from "@genui-src/components/GenUiRegistry";
import { GenUiInteractionProvider } from "@genui-src/components/GenUiInteraction";
import { resetActionBus } from "@genui-src/lib/genUiActionBus";
import type { GenUiNode } from "@genui-src/types/genUi";

type ChildrenProps = { children?: React.ReactNode };
type TableStubProps = {
  dataSource?: Array<Record<string, React.ReactNode> & { key: React.Key }>;
  columns?: Array<{
    key?: React.Key;
    title?: React.ReactNode;
    dataIndex: string;
  }>;
};
type SelectStubProps = ChildrenProps & {
  value?: string | number | readonly string[];
  onChange?: (value: string) => void;
};
interface FixtureNamespace {
  host: {
    React: typeof React;
    TableExplorerAction?: React.ComponentType<{
      headers: string[];
      rows: (string | number | boolean | null)[][];
    }>;
    antd: Record<string, unknown> & { Divider: React.FC<ChildrenProps> };
  };
  chat?: { sendMessage: (text: string) => boolean };
  genui?: { config: { allow_actions: string[] } };
  openui?: {
    version: number;
    DataView?: React.ComponentType<{
      view: unknown;
      fallback: React.ReactNode;
    }>;
  };
}
// This fixture intentionally provides just the host surfaces used by GenUI.
const fixtureWindow = window as unknown as { QwenPaw: FixtureNamespace };

function tableNode(headers: string[], rows: unknown[][]): GenUiNode {
  return {
    nodeId: "results",
    kind: "Table",
    props: { headers },
    children: rows.map((row, i) => ({
      nodeId: `row-${i}`,
      kind: "TableRow",
      children: row.map((value, j) => ({
        nodeId: `cell-${i}-${j}`,
        kind: "TableCell",
        props: { value },
      })),
    })),
  };
}

// Set up window.QwenPaw.host with React and minimal antd stubs
beforeEach(() => {
  resetActionBus();
  fixtureWindow.QwenPaw = {
    host: {
      React,
      antd: {
        Card: ({
          children,
          title,
        }: ChildrenProps & { title?: React.ReactNode }) =>
          React.createElement(
            "div",
            { className: "antd-card" },
            title ? React.createElement("div", null, title) : null,
            children,
          ),
        Divider: ({ children }: ChildrenProps) =>
          React.createElement("hr", null, children),
        Badge: ({ count }: { count?: React.ReactNode }) =>
          React.createElement("span", { className: "antd-badge" }, count),
        Tag: ({ children, color }: ChildrenProps & { color?: string }) =>
          React.createElement(
            "span",
            { className: `antd-tag ${color}` },
            children,
          ),
        Progress: ({ percent }: { percent?: number }) =>
          React.createElement(
            "div",
            { className: "antd-progress" },
            `${percent}%`,
          ),
        Table: ({ dataSource, columns }: TableStubProps) =>
          React.createElement(
            "table",
            { className: "antd-table" },
            React.createElement(
              "thead",
              null,
              React.createElement(
                "tr",
                null,
                columns?.map((c) =>
                  React.createElement("th", { key: c.key }, c.title),
                ),
              ),
            ),
            React.createElement(
              "tbody",
              null,
              dataSource?.map((row) =>
                React.createElement(
                  "tr",
                  { key: row.key },
                  columns?.map((c) =>
                    React.createElement("td", { key: c.key }, row[c.dataIndex]),
                  ),
                ),
              ),
            ),
          ),
        List: ({ children }: ChildrenProps) =>
          React.createElement("ul", { className: "antd-list" }, children),
        Typography: ({ children }: ChildrenProps) =>
          React.createElement(
            "div",
            { className: "antd-typography" },
            children,
          ),
        Alert: ({
          message,
          description,
        }: {
          message?: React.ReactNode;
          description?: React.ReactNode;
        }) =>
          React.createElement(
            "div",
            { className: "antd-alert" },
            message,
            description,
          ),
        Button: ({
          children,
          onClick,
        }: ChildrenProps & {
          onClick?: React.MouseEventHandler<HTMLButtonElement>;
        }) =>
          React.createElement(
            "button",
            { onClick, className: "antd-button" },
            children,
          ),
        Input: (props: React.InputHTMLAttributes<HTMLInputElement>) =>
          React.createElement("input", { ...props, className: "antd-input" }),
        Select: ({ children, onChange, value }: SelectStubProps) =>
          React.createElement(
            "select",
            {
              className: "antd-select",
              value,
              onChange: (event: React.ChangeEvent<HTMLSelectElement>) =>
                onChange?.(event.target.value),
            },
            children,
          ),
      },
    },
  };
});

describe("GenUiTreeView — Interaction", () => {
  it("refreshes untouched defaults and submits only surviving edits from the active form", () => {
    const sendMessage = vi.fn(() => true);
    const onValuesChange = vi.fn();
    fixtureWindow.QwenPaw.chat = { sendMessage };
    const input = (name: string, value: string): GenUiNode => ({
      nodeId: name,
      kind: "Input",
      props: { name, label: name, value },
    });
    const card = (revision: number) => {
      const node: GenUiNode = {
        nodeId: "tree",
        kind: "Stack",
        children: [
          {
            nodeId: "report",
            kind: "Form",
            props: { submitLabel: "确认报告" },
            children: [
              input("well", "A-" + revision),
              input("stage", "v" + revision),
              ...(revision === 2 ? [] : [input("note", "draft")]),
            ],
          },
          {
            nodeId: "archive",
            kind: "Form",
            children: [input("folder", "private")],
          },
        ],
      };
      return (
        <GenUiInteractionProvider node={node} onValuesChange={onValuesChange}>
          <GenUiTreeView node={node} />
        </GenUiInteractionProvider>
      );
    };
    const { getByLabelText, getByText, rerender } = render(card(1));
    fireEvent.change(getByLabelText("well"), { target: { value: "B-1" } });
    fireEvent.change(getByLabelText("note"), { target: { value: "old" } });
    rerender(card(2));
    expect(getByLabelText("well")).toHaveValue("B-1");
    expect(getByLabelText("stage")).toHaveValue("v2");
    expect(onValuesChange).toHaveBeenLastCalledWith({
      well: "B-1",
      stage: "v2",
      folder: "private",
    });
    fireEvent.click(getByText("确认报告"));
    expect(sendMessage).toHaveBeenCalledWith(
      "提交表单 report\nwell: B-1\nstage: v2",
    );
    rerender(card(3));
    expect(getByLabelText("note")).toHaveValue("draft");
  });

  it("keeps a standalone input editable", () => {
    const node: GenUiNode = {
      nodeId: "name",
      kind: "Input",
      props: { label: "姓名", value: "" },
      children: [],
    };
    const { getByLabelText } = render(
      React.createElement(GenUiTreeView, { node }),
    );
    const input = getByLabelText("姓名") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "张三" } });
    expect(input.value).toBe("张三");
  });

  it("submits current named form values through the host chat sender", () => {
    const sendMessage = vi.fn(() => true);
    fixtureWindow.QwenPaw.chat = { sendMessage };
    const node: GenUiNode = {
      nodeId: "form1",
      kind: "Form",
      props: {
        title: "登记",
        submitLabel: "提交",
        action: {
          type: "send_message",
          payload: { content: "姓名={{name}}，阶段={{phase}}" },
        },
      },
      children: [
        {
          nodeId: "name",
          kind: "Input",
          props: { name: "name", label: "姓名", required: true },
          children: [],
        },
        {
          nodeId: "phase",
          kind: "Select",
          props: {
            name: "phase",
            label: "阶段",
            value: "一期",
            options: ["一期", "二期"],
          },
          children: [],
        },
      ],
    };
    const { getByLabelText, getByText } = render(
      React.createElement(GenUiTreeView, { node }),
    );
    fireEvent.change(getByLabelText("姓名"), { target: { value: "张三" } });
    fireEvent.click(getByText("提交"));
    expect(sendMessage).toHaveBeenCalledWith("姓名=张三，阶段=一期");
    expect(getByText("已提交")).toBeTruthy();
  });

  it("blocks a required form submission and shows feedback", () => {
    const sendMessage = vi.fn(() => true);
    fixtureWindow.QwenPaw.chat = { sendMessage };
    const node: GenUiNode = {
      nodeId: "form1",
      kind: "Form",
      props: {},
      children: [
        {
          nodeId: "name",
          kind: "Input",
          props: { name: "name", label: "姓名", required: true },
          children: [],
        },
      ],
    };
    const { getByText } = render(React.createElement(GenUiTreeView, { node }));
    fireEvent.click(getByText("提交"));
    expect(sendMessage).not.toHaveBeenCalled();
    expect(getByText("姓名不能为空")).toBeTruthy();
  });

  it("uses a field label as a readable legacy form key", () => {
    const sendMessage = vi.fn(() => true);
    fixtureWindow.QwenPaw.chat = { sendMessage };
    const node: GenUiNode = {
      nodeId: "form1",
      kind: "Form",
      props: { action: { type: "submit_form" } },
      children: [
        {
          nodeId: "generated-id",
          kind: "Input",
          props: { label: "姓名", value: "默认用户" },
          children: [],
        },
      ],
    };
    const { getByText } = render(React.createElement(GenUiTreeView, { node }));
    fireEvent.click(getByText("提交"));
    expect(sendMessage).toHaveBeenCalledWith(
      expect.stringContaining("姓名: 默认用户"),
    );
  });

  it("updates standalone switch and slider controls", () => {
    const tree: GenUiNode = {
      nodeId: "stack",
      kind: "Stack",
      props: {},
      children: [
        {
          nodeId: "switch",
          kind: "Switch",
          props: { label: "启用", checked: false },
          children: [],
        },
        {
          nodeId: "slider",
          kind: "Slider",
          props: { label: "阈值", value: 20, min: 0, max: 100 },
          children: [],
        },
      ],
    };
    const { container, getByRole } = render(
      React.createElement(GenUiTreeView, { node: tree }),
    );
    const checkbox = container.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    const slider = getByRole("slider") as HTMLInputElement;
    fireEvent.change(slider, { target: { value: "65" } });
    expect(slider.value).toBe("65");
  });

  it("recomputes a polynomial chart when a coefficient slider changes", () => {
    const tree: GenUiNode = {
      nodeId: "root",
      kind: "Stack",
      props: {},
      children: [
        {
          nodeId: "a",
          kind: "Slider",
          props: {
            name: "a",
            label: "a",
            value: 1,
            min: -2,
            max: 2,
            step: 0.1,
          },
          children: [],
        },
        {
          nodeId: "b",
          kind: "Slider",
          props: { name: "b", label: "b", value: 0 },
          children: [],
        },
        {
          nodeId: "c",
          kind: "Slider",
          props: { name: "c", label: "c", value: -4 },
          children: [],
        },
        {
          nodeId: "d",
          kind: "Slider",
          props: { name: "d", label: "d", value: 0 },
          children: [],
        },
        {
          nodeId: "e",
          kind: "Slider",
          props: { name: "e", label: "e", value: 2 },
          children: [],
        },
        {
          nodeId: "chart",
          kind: "Chart",
          props: {
            chart: "line",
            generator: {
              type: "polynomial",
              coefficients: ["a", "b", "c", "d", "e"],
              xMin: -2,
              xMax: 2,
              samples: 21,
            },
          },
          children: [],
        },
      ],
    };
    const { container, getAllByRole } = render(
      React.createElement(
        GenUiInteractionProvider,
        { node: tree },
        React.createElement(GenUiTreeView, { node: tree }),
      ),
    );
    const before = container.querySelector("polyline")?.getAttribute("points");
    fireEvent.change(getAllByRole("slider")[0], { target: { value: "-1" } });
    const after = container.querySelector("polyline")?.getAttribute("points");
    expect(after).not.toBe(before);
  });

  it("does not turn a static chart into a polynomial just because fields a-e exist", () => {
    const tree: GenUiNode = {
      nodeId: "root",
      kind: "Stack",
      props: {},
      children: [
        {
          nodeId: "a",
          kind: "Slider",
          props: { name: "a", label: "a", value: 1 },
          children: [],
        },
        {
          nodeId: "b",
          kind: "Slider",
          props: { name: "b", label: "b", value: 0 },
          children: [],
        },
        {
          nodeId: "c",
          kind: "Slider",
          props: { name: "c", label: "c", value: 0 },
          children: [],
        },
        {
          nodeId: "d",
          kind: "Slider",
          props: { name: "d", label: "d", value: 0 },
          children: [],
        },
        {
          nodeId: "e",
          kind: "Slider",
          props: { name: "e", label: "e", value: 0 },
          children: [],
        },
        {
          nodeId: "chart",
          kind: "Chart",
          props: {
            chart: "line",
            categories: ["x", "y"],
            series: [{ name: "Static", values: [1, 2] }],
          },
          children: [],
        },
      ],
    };
    const { container } = render(
      React.createElement(
        GenUiInteractionProvider,
        { node: tree },
        React.createElement(GenUiTreeView, { node: tree }),
      ),
    );
    expect(container.textContent).toContain("Static");
    const points = container.querySelector("polyline")?.getAttribute("points");
    expect(points?.trim().split(/\s+/)).toHaveLength(2);
  });

  it("does not open a LinkButton href unless open_url is allowed", () => {
    const open = vi.fn();
    window.open = open;
    const node: GenUiNode = {
      nodeId: "link",
      kind: "LinkButton",
      props: { label: "Docs", href: "https://example.com" },
      children: [],
    };
    const { getByText } = render(React.createElement(GenUiTreeView, { node }));
    fireEvent.click(getByText("Docs"));
    expect(open).not.toHaveBeenCalled();
  });

  it("opens a LinkButton href when open_url is allowed", () => {
    const open = vi.fn();
    window.open = open;
    fixtureWindow.QwenPaw.genui = {
      config: { allow_actions: ["open_url"] },
    };
    const node: GenUiNode = {
      nodeId: "link",
      kind: "LinkButton",
      props: { label: "Docs", href: "https://example.com" },
      children: [],
    };
    const { getByText } = render(React.createElement(GenUiTreeView, { node }));
    fireEvent.click(getByText("Docs"));
    expect(open).toHaveBeenCalledWith(
      "https://example.com",
      "_blank",
      "noopener,noreferrer",
    );
  });
});

afterEach(() => {
  Reflect.deleteProperty(fixtureWindow, "QwenPaw");
});

describe("GenUiTreeView — Unknown Nodes", () => {
  it("renders unknown kind without crashing", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "NonExistentKind",
      props: { foo: "bar" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.querySelector("summary")).toHaveTextContent(
      "暂不支持此组件",
    );
    expect(container.textContent).toContain(
      "Unknown component: NonExistentKind",
    );
  });

  it("renders unknown kind with dashed border style", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "FakeComponent",
      props: {},
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    const div = container.querySelector("div");
    expect(div).not.toBeNull();
    expect(div!.style.border).toContain("dashed");
  });

  it("does not render raw HTML for unknown kind", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "<script>alert(1)</script>",
      props: {},
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    // React escapes HTML by default
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain(
      "Unknown component: <script>alert(1)</script>",
    );
  });
});

describe("GenUiTreeView — Known Nodes", () => {
  it("renders Stack with children", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Stack",
      props: { gap: 12 },
      children: [
        { nodeId: "n2", kind: "Text", props: { value: "Hello" }, children: [] },
      ],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Hello");
    const stackDiv = container.querySelector("div");
    expect(stackDiv).not.toBeNull();
  });

  it("renders Text with value", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Text",
      props: { value: "Hello World", size: "lg" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Hello World");
  });

  it("renders Heading with value", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Heading",
      props: { level: 2, value: "Section Title" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Section Title");
  });

  it("renders Badge with value", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Badge",
      props: { value: "New" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("New");
  });

  it("renders Card with title and children", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Card",
      props: { title: "My Card" },
      children: [
        {
          nodeId: "n2",
          kind: "Text",
          props: { value: "Content" },
          children: [],
        },
      ],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("My Card");
    expect(container.textContent).toContain("Content");
  });

  it("renders MetricCard with title and value", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "MetricCard",
      props: { title: "Revenue", value: "$42K", delta: "+12%", trend: "up" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Revenue");
    expect(container.textContent).toContain("$42K");
    expect(container.textContent).toContain("+12%");
  });

  it("renders CodeBlock with code", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "CodeBlock",
      props: { code: "console.log('hello')", language: "javascript" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("console.log('hello')");
  });

  it("renders JsonDebug with data", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "JsonDebug",
      props: { label: "Debug Info", data: { key: "value" } },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Debug Info");
    expect(container.textContent).toContain("key");
    expect(container.textContent).toContain("value");
  });
});

describe("GenUiTreeView — optional OpenUI data views", () => {
  const DataView = ({ view }: { view: unknown }) => (
    <output data-testid="openui">{JSON.stringify(view)}</output>
  );
  const publish = (plugin?: FixtureNamespace["openui"]) => {
    if (plugin) fixtureWindow.QwenPaw.openui = plugin;
    else delete fixtureWindow.QwenPaw.openui;
    fireEvent(window, new Event("qwenpaw:openui-task-layout-ready"));
  };
  const headers = ["井号", "误差"];
  const rows = [
    ["A", 0],
    ["B", -1],
  ];
  const table = (props = {}, data = rows) => (
    <GenUiTreeView
      node={{ ...tableNode(headers, data), props: { headers, ...props } }}
    />
  );

  it("adopts and releases OpenUI data views on mounted GenUI tables without duplicating actions", () => {
    fixtureWindow.QwenPaw.host.TableExplorerAction = () => (
      <button>Explore</button>
    );
    const { getByRole, getByTestId, queryByRole, rerender } = render(
      table({ compact: true }),
    );
    const current = () => JSON.parse(getByTestId("openui").textContent!);
    expect(getByRole("table").textContent).toContain("B-1");
    publish({ version: 1, DataView });
    expect(current()).toMatchObject({
      kind: "table",
      headers,
      rows,
      compact: true,
    });
    expect(queryByRole("table")).toBeNull();
    expect(getByRole("button").textContent).toBe("Explore");
    const updated = [rows[0], ["B", 7]];
    rerender(table({}, updated));
    expect(current().rows).toEqual(updated);
    for (const older of [{ version: 1 }, { version: 2, DataView }, undefined]) {
      publish(older);
      expect(getByRole("table").textContent).toContain("B7");
      expect(getByRole("button").textContent).toBe("Explore");
      publish({ version: 1, DataView });
      expect(current().rows).toEqual(updated);
    }
  });

  it("keeps editable and scrolling GenUI tables native and honors the OpenUI fallback", () => {
    fixtureWindow.QwenPaw.host.TableExplorerAction = () => (
      <button>Explore</button>
    );
    publish({ version: 1, DataView });
    const { getByRole, queryByRole, rerender } = render(
      table({ editable: true }),
    );
    expect(getByRole("table").textContent).toContain("B-1");
    expect(queryByRole("button")).toBeNull();
    rerender(table({ scrollColumns: true }));
    expect(getByRole("table").textContent).toContain("B-1");
    expect(getByRole("button").textContent).toBe("Explore");
    rerender(table());
    expect(queryByRole("table")).toBeNull();
    publish({
      version: 1,
      DataView: ({ fallback }) => <section>{fallback}</section>,
    });
    expect(getByRole("table").closest("section")).toBeTruthy();
    expect(getByRole("button").textContent).toBe("Explore");
  });

  it("shares aligned GenUI chart series and live polynomial updates with OpenUI", () => {
    const chart = (props: Record<string, unknown>): GenUiNode => ({
      kind: "Chart",
      nodeId: "curve",
      props,
    });
    const props = {
      title: "误差",
      categories: ["A", "B"],
      height: 240,
      showLegend: false,
      series: [{ name: "本轮", values: [0, -3] }],
    };
    publish({ version: 1, DataView });
    const { container, queryByTestId, getByTestId, getByRole, rerender } =
      render(
        <GenUiTreeView
          node={chart({
            ...props,
            series: [...props.series, { name: "上轮", values: [2] }],
          })}
        />,
      );
    const current = () => JSON.parse(getByTestId("openui").textContent!);
    expect(queryByTestId("openui")).toBeNull();
    expect(getByRole("table").textContent).toContain("B-3—");
    for (const chartType of ["line", "bar", "area"]) {
      rerender(<GenUiTreeView node={chart({ ...props, chart: chartType })} />);
      expect(current()).toMatchObject({ ...props, kind: "chart", chartType });
    }
    const node: GenUiNode = {
      kind: "Stack",
      nodeId: "root",
      children: [
        { nodeId: "a", kind: "Slider", props: { name: "a", value: 2 } },
        chart({
          generator: {
            type: "polynomial",
            coefficients: ["a", "b"],
            xMin: 0,
            xMax: 10,
            samples: 11,
          },
        }),
      ],
    };
    rerender(
      <GenUiInteractionProvider node={node}>
        <GenUiTreeView node={node} />
      </GenUiInteractionProvider>,
    );
    expect(current().categories).toHaveLength(11);
    expect(current().series[0].values[10]).toBe(20);
    const slider = getByRole("slider");
    fireEvent.change(slider, { target: { value: "3" } });
    expect(current().series[0].values[10]).toBe(30);
    publish();
    expect(getByRole("slider")).toBe(slider);
    expect(container.querySelector("polyline")).toBeTruthy();
    publish({ version: 1, DataView });
    expect(current().series[0].values[10]).toBe(30);
  });
});

describe("GenUiTreeView — Chart Rendering", () => {
  it("renders line chart with SVG", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Chart",
      props: {
        chart: "line",
        title: "Revenue Trend",
        categories: ["Mon", "Tue", "Wed", "Thu", "Fri"],
        series: [{ name: "Revenue", values: [100, 200, 150, 300, 250] }],
        height: 200,
      },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Revenue Trend");
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.querySelector("polyline")).not.toBeNull();
  });

  it("renders bar chart with SVG", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Chart",
      props: {
        chart: "bar",
        categories: ["A", "B", "C"],
        series: [{ name: "Values", values: [10, 20, 30] }],
      },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.querySelectorAll("rect").length).toBeGreaterThan(0);
  });

  it("anchors positive and negative bars at the zero baseline", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Chart",
      props: {
        chart: "bar",
        categories: ["A", "B"],
        series: [{ name: "Values", values: [-10, 10] }],
        height: 200,
      },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    const bars = Array.from(container.querySelectorAll("rect"));
    expect(bars).toHaveLength(2);
    expect(Number(bars[0].getAttribute("y"))).toBe(100);
    expect(Number(bars[1].getAttribute("y"))).toBe(20);
    expect(Number(bars[0].getAttribute("height"))).toBe(80);
    expect(Number(bars[1].getAttribute("height"))).toBe(80);
  });

  it("renders pie chart with SVG", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Chart",
      props: {
        chart: "pie",
        categories: ["A", "B", "C"],
        series: [{ name: "Values", values: [30, 40, 30] }],
      },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.querySelectorAll("path").length).toBeGreaterThan(0);
  });

  it("renders area chart with SVG", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Chart",
      props: {
        chart: "area",
        categories: ["A", "B", "C"],
        series: [{ name: "Values", values: [10, 20, 15] }],
      },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.querySelector("polygon")).not.toBeNull();
  });

  it("renders chart with no data gracefully", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Chart",
      props: { chart: "line" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("暂无图表数据");
  });

  it("renders chart legend by default", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Chart",
      props: {
        chart: "line",
        categories: ["A", "B"],
        series: [{ name: "Series 1", values: [1, 2] }],
        showLegend: true,
      },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Series 1");
  });

  it("hides legend when showLegend is false", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Chart",
      props: {
        chart: "line",
        categories: ["A", "B"],
        series: [{ name: "Series 1", values: [1, 2] }],
        showLegend: false,
      },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).not.toContain("Series 1");
  });
});

describe("GenUiTreeView — Edge Cases", () => {
  it("handles missing props gracefully", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Text",
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container).toBeDefined();
  });

  it("handles missing children gracefully", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Stack",
      props: {},
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container).toBeDefined();
  });

  it("handles empty children array", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Stack",
      props: {},
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container).toBeDefined();
  });

  it("handles null/undefined props values", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Text",
      props: { value: null, size: undefined },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container).toBeDefined();
  });

  it("renders nested unknown nodes safely", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Stack",
      props: {},
      children: [
        { nodeId: "n2", kind: "FakeKind", props: {}, children: [] },
        { nodeId: "n3", kind: "Text", props: { value: "OK" }, children: [] },
      ],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Unknown component: FakeKind");
    expect(container.textContent).toContain("OK");
  });

  it("returns null when host React is not available", () => {
    Reflect.deleteProperty(fixtureWindow, "QwenPaw");
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Stack",
      props: {},
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.innerHTML).toBe("");
  });

  it("renders Image with src and alt", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Image",
      props: { src: "https://example.com/img.png", alt: "Test Image" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(img!.getAttribute("src")).toBe("https://example.com/img.png");
    expect(img!.getAttribute("alt")).toBe("Test Image");
  });

  it("renders Image with caption", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Image",
      props: { src: "https://example.com/img.png", caption: "Figure 1" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Figure 1");
  });

  it("renders Button with label", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Button",
      props: { label: "Click Me", variant: "primary" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Click Me");
  });

  it("renders Alert with message", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Alert",
      props: {
        title: "Warning",
        message: "Something went wrong",
        severity: "warning",
      },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Warning");
    expect(container.textContent).toContain("Something went wrong");
  });

  it("uses width/height order for AspectBox ratio", () => {
    const node: GenUiNode = {
      nodeId: "box",
      kind: "AspectBox",
      props: { ratio: "16:9" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    const box = container.firstElementChild as HTMLElement | null;
    expect(box?.style.aspectRatio.replace(/\s+/g, "")).toBe("16/9");
  });

  it("renders Grid with columns", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Grid",
      props: { columns: 3, gap: 12 },
      children: [
        { nodeId: "n2", kind: "Text", props: { value: "A" }, children: [] },
        { nodeId: "n3", kind: "Text", props: { value: "B" }, children: [] },
      ],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("A");
    expect(container.textContent).toContain("B");
  });

  it("renders Spacer with size", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Spacer",
      props: { size: 32 },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    const spacer = container.querySelector("div");
    expect(spacer).not.toBeNull();
    expect(spacer!.style.height).toContain("32px");
  });

  it("renders Progress with value", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Progress",
      props: { value: 75, label: "Loading" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("75");
  });

  it("renders Markdown with content", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Markdown",
      props: { content: "# Hello World" },
      children: [],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Hello World");
  });

  it("renders Table with headers and rows", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Table",
      props: { headers: ["Name", "Value"] },
      children: [
        {
          nodeId: "n2",
          kind: "TableRow",
          props: {},
          children: [
            {
              nodeId: "n3",
              kind: "TableCell",
              props: { value: "Foo" },
              children: [],
            },
            {
              nodeId: "n4",
              kind: "TableCell",
              props: { value: "42" },
              children: [],
            },
          ],
        },
      ],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Name");
    expect(container.textContent).toContain("Value");
    expect(container.textContent).toContain("Foo");
    expect(container.textContent).toContain("42");
  });

  it("catches a throwing descendant at the tree root only", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    fixtureWindow.QwenPaw.host.antd.Divider = () => {
      throw new Error("divider boom");
    };
    const node: GenUiNode = {
      nodeId: "root",
      kind: "Stack",
      props: {},
      children: [
        {
          nodeId: "ok1",
          kind: "Text",
          props: { value: "sibling-ok" },
          children: [],
        },
        { nodeId: "boom", kind: "Divider", props: {}, children: [] },
        {
          nodeId: "ok2",
          kind: "Text",
          props: { value: "also-ok" },
          children: [],
        },
      ],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Component error: Stack");
    expect(container.textContent).not.toContain("sibling-ok");
    expect(container.textContent).not.toContain("Component error: Divider");
    spy.mockRestore();
  });

  it("does not wrap Form children in nested error boundaries", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    fixtureWindow.QwenPaw.host.antd.Divider = () => {
      throw new Error("form divider boom");
    };
    const node: GenUiNode = {
      nodeId: "root",
      kind: "Stack",
      props: {},
      children: [
        {
          nodeId: "form",
          kind: "Form",
          props: { title: "f" },
          children: [
            {
              nodeId: "ok",
              kind: "Text",
              props: { value: "form-ok" },
              children: [],
            },
            { nodeId: "boom", kind: "Divider", props: {}, children: [] },
          ],
        },
      ],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("Component error: Stack");
    expect(container.textContent).not.toContain("Component error: Form");
    expect(container.textContent).not.toContain("Component error: Divider");
    expect(container.textContent).not.toContain("form-ok");
    spy.mockRestore();
  });

  it("clears the tree-root error when the node is replaced", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    fixtureWindow.QwenPaw.host.antd.Divider = () => {
      throw new Error("divider boom");
    };
    const boom: GenUiNode = {
      nodeId: "root",
      kind: "Stack",
      props: {},
      children: [{ nodeId: "boom", kind: "Divider", props: {}, children: [] }],
    };
    const { container, rerender } = render(
      React.createElement(GenUiTreeView, { node: boom }),
    );
    expect(container.textContent).toContain("Component error: Stack");
    fixtureWindow.QwenPaw.host.antd.Divider = ({ children }: ChildrenProps) =>
      React.createElement("hr", null, children);
    const ok: GenUiNode = {
      nodeId: "root",
      kind: "Stack",
      props: {},
      children: [
        {
          nodeId: "ok",
          kind: "Text",
          props: { value: "recovered" },
          children: [],
        },
      ],
    };
    rerender(React.createElement(GenUiTreeView, { node: ok }));
    expect(container.textContent).toContain("recovered");
    expect(container.textContent).not.toContain("Component error");
    spy.mockRestore();
  });

  it("renders an allowlisted Icon as SVG and hides Lucide-style names", () => {
    const { container, rerender } = render(
      React.createElement(GenUiTreeView, {
        node: {
          nodeId: "i1",
          kind: "Icon",
          props: { name: "check-circle" },
          children: [],
        },
      }),
    );
    expect(container.querySelector("svg")).toBeTruthy();
    expect(container.textContent).not.toContain("check-circle");
    rerender(
      React.createElement(GenUiTreeView, {
        node: {
          nodeId: "i2",
          kind: "Icon",
          props: { name: "sparkles" },
          children: [],
        },
      }),
    );
    expect(container.textContent).not.toContain("sparkles");
  });

  it("shares read-only GenUI table values with the host explorer across updates", () => {
    const onExplore = vi.fn();
    fixtureWindow.QwenPaw.host.TableExplorerAction = ({ headers, rows }) => (
      <button onClick={() => onExplore(headers, rows)}>Explore</button>
    );
    const headers = ["井号", "误差", "达标"];
    const rows = [
      ["A", 0, true],
      ["B", null, false],
    ];
    const { getByRole, rerender } = render(
      <GenUiTreeView node={tableNode(headers, rows)} />,
    );
    const table = getByRole("table");
    expect(table.textContent).toContain("A0true");
    fireEvent.click(getByRole("button", { name: "Explore" }));
    expect(onExplore).toHaveBeenCalledWith(headers, rows);
    const nextRows = [rows[0], ["B", -0.14, false]];
    rerender(<GenUiTreeView node={tableNode(headers, nextRows)} />);
    expect(getByRole("table")).toBe(table);
    expect(table.textContent).toContain("B-0.14false");
    fireEvent.click(getByRole("button", { name: "Explore" }));
    expect(onExplore).toHaveBeenLastCalledWith(headers, nextRows);
  });

  it("keeps legacy, editable and incomplete GenUI tables free of explorer controls", () => {
    const headers = ["井号", "误差"];
    const rows = [
      ["A", 0],
      ["B", 1],
    ];
    const { getByRole, queryByRole, rerender } = render(
      <GenUiTreeView node={tableNode(headers, rows)} />,
    );
    expect(getByRole("table").textContent).toContain("B1");
    expect(queryByRole("button")).toBeNull();
    fixtureWindow.QwenPaw.host.TableExplorerAction = () => (
      <button>Explore</button>
    );
    for (const node of [
      { ...tableNode(headers, rows), props: { headers, editable: true } },
      tableNode(headers, [rows[0]]),
      tableNode(["井号"], [["A"], ["B"]]),
      tableNode(headers, [rows[0], ["B"]]),
      tableNode(headers, [rows[0], ["B", { value: 1 }]]),
      tableNode(
        ["变量", "值", "单位", "来源"],
        [
          ["p", 1, "Pa", "input"],
          ["t", 2, "s", "derived"],
        ],
      ),
    ]) {
      rerender(<GenUiTreeView node={node} />);
      expect(getByRole("table")).toBeTruthy();
      expect(queryByRole("button")).toBeNull();
    }
  });

  it("preserves zero and false table cell values", () => {
    const node: GenUiNode = {
      nodeId: "n1",
      kind: "Table",
      props: { headers: ["Zero", "False"] },
      children: [
        {
          nodeId: "row",
          kind: "TableRow",
          props: {},
          children: [
            {
              nodeId: "zero",
              kind: "TableCell",
              props: { value: 0 },
              children: [],
            },
            {
              nodeId: "false",
              kind: "TableCell",
              props: { value: false },
              children: [],
            },
          ],
        },
      ],
    };
    const { container } = render(React.createElement(GenUiTreeView, { node }));
    expect(container.textContent).toContain("0");
    expect(container.textContent).toContain("false");
  });
});
