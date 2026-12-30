import React from "react";
import ReactDOM from "react-dom";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type {
  ChatCodeBlockProps,
  ChatRequestPayloadTransform,
} from "../src/qwenpaw-host";
import type { TaskLayoutProps } from "../src/TaskLayout";
import type { DataViewProps } from "../src/DataView";
import type { OpenUITaskApi } from "../src/taskApi";

afterEach(cleanup);

let Component: React.ComponentType<ChatCodeBlockProps>;
let transform: ChatRequestPayloadTransform;
const nativeRequire = createRequire(import.meta.url);
const loadShippedBundle = nativeRequire("./loadShippedBundle.cjs") as (
  url: string,
  expectedFunction: typeof Function,
) => Promise<unknown>;
const submit = vi.fn(async () => {});
const openExternalLink = vi.fn();
const disposeAll = vi.fn();
beforeEach(() => {
  submit.mockReset().mockResolvedValue(undefined);
  openExternalLink.mockClear();
});
beforeAll(async () => {
  Object.assign(window, {
    QwenPaw: {
      host: {
        React,
        ReactDOM,
        useTheme: () => "dark",
        useLocale: () => "en",
        openExternalLink,
      },
      chat: {
        disposeAll,
        submit,
        codeBlock: (
          _id: string,
          language: string,
          renderer: typeof Component,
        ) => {
          expect(language).toBe("openui-lang");
          expect(_id).toBe("qwenpaw-openui");
          Component = renderer;
          return { dispose: vi.fn() };
        },
        requestPayload: {
          add: (_id: string, fn: ChatRequestPayloadTransform) => {
            expect(_id).toBe("qwenpaw-openui");
            transform = fn;
            return { dispose: vi.fn() };
          },
        },
      },
    },
  });
  // This file is the actual release artifact: no source aliases or second React.
  const dynamicCode = vi.spyOn(globalThis, "Function");
  try {
    // Keep the compiled release module in Node's ESM loader. The Function spy
    // still covers its initialization without Vite transforming the bundle.
    const artifactUrl = pathToFileURL(
      nativeRequire.resolve("../../dist/index.js"),
    ).href;
    await loadShippedBundle(artifactUrl, globalThis.Function);
    // Zod otherwise catches a blocked Function probe before falling back.
    // Verify that even this probe is avoided during schema initialization.
    expect(dynamicCode).not.toHaveBeenCalled();
  } finally {
    dynamicCode.mockRestore();
  }
});

it("keeps published table layout and cell spacing isolated from Markdown defaults", () => {
  const Render = Component!;
  const view = render(
    <div className="x-markdown qwenpaw-markdown">
      <pre>
        <Render
          source={
            'root = Table([Col("Time", ["14:00–14:25"]), Col("Plan", ["Focus"])])'
          }
          language="openui-lang"
          messageId="table-style"
          blockId="table-style:0"
          isStreaming={false}
          agentId="a"
          sessionId="s"
          fallback={() => <pre>fallback</pre>}
        />
      </pre>
      <table data-native-table>
        <tbody>
          <tr>
            <td>Ordinary Markdown</td>
          </tr>
        </tbody>
      </table>
    </div>,
  );
  const table = view.container.querySelector(".openui-table")!;
  const head = table.querySelector("th")!;
  const cell = table.querySelector("td")!;
  expect(cell.textContent).toBe("14:00–14:25");
  const styles = document.querySelector(
    'style[data-qwenpaw-plugin="qwenpaw-openui"]',
  )!.textContent!;
  const protectedDeclarations = (element: Element) => {
    const declarations = new Map<string, string>();
    postcss.parse(styles).walkRules((rule) => {
      if (
        !rule.selectors.some(
          (selector) =>
            selector.includes(".openui-table") &&
            !selector.includes("::") &&
            element.matches(selector),
        )
      )
        return;
      rule.walkDecls((decl) => {
        if (decl.important) declarations.set(decl.prop, decl.value);
      });
    });
    return declarations;
  };
  // jsdom does not resolve custom properties in the cascade. Inspect the
  // actual bundle's matching declarations; browser QA checks computed pixels.
  const tableStyle = protectedDeclarations(table);
  expect(tableStyle.get("display")).toBe("table");
  expect(tableStyle.get("margin")).toBe("0");
  expect(tableStyle.has("width")).toBe(false);
  for (const element of [head, cell]) {
    expect(protectedDeclarations(element).get("padding")).toBe(
      "var(--openui-space-m)",
    );
    expect(protectedDeclarations(element).get("border")).toBe("0");
  }
  expect(protectedDeclarations(head).get("border-bottom")).toBe(
    "1px solid var(--openui-border-default)",
  );
  expect(protectedDeclarations(head).get("background")).toBe("transparent");
  expect(protectedDeclarations(cell).get("white-space")).toBe("nowrap");
  expect(
    protectedDeclarations(view.container.querySelector("[data-native-table]")!)
      .size,
  ).toBe(0);
  expect(
    protectedDeclarations(
      view.container.querySelector("[data-native-table] td")!,
    ).size,
  ).toBe(0);
});

it("loads the shipped module with host React and registers rendering plus a merging capability transform", () => {
  expect(disposeAll).toHaveBeenCalledWith("qwenpaw-openui");
  expect(Component).toBeTruthy();
  expect(
    transform!({
      payload: {
        input: [],
        request_context: {
          approval_level: "ask",
          ui_capabilities: { other: "v2" },
        },
      },
      sessionId: "s",
      selectedAgent: "a",
    }),
  ).toEqual({
    input: [],
    request_context: {
      approval_level: "ask",
      ui_capabilities: { other: "v2", openui: "v1", openui_interactions: "v1" },
    },
  });
  const source = readFileSync("../examples/seeds.openui", "utf8");
  const Render = Component!;
  const view = render(
    <Render
      source={source}
      language="openui-lang"
      messageId="m"
      blockId="m:0"
      isStreaming={false}
      agentId="a"
      sessionId="s"
      fallback={() => <pre>fallback</pre>}
    />,
  );
  expect(screen.getByText("Total Runs: 35")).toBeTruthy();
  const styles =
    document.querySelector('style[data-qwenpaw-plugin="qwenpaw-openui"]')
      ?.textContent || "";
  expect(styles.length).toBeGreaterThan(1000);
  expect(styles).not.toMatch(/(?:^|})\s*:root\s*\{/);
  expect(
    document.querySelector("style[data-openui-theme]")?.textContent,
  ).toContain(".qwenpaw-openui");
  view.unmount();
  expect(
    document.querySelector('style[data-qwenpaw-plugin="qwenpaw-openui"]'),
  ).toBeNull();
  const prompt = readFileSync("../dist/system-prompt.txt", "utf8");
  expect(prompt).toContain("Each UI fence is an independent, complete program");
  expect(prompt).not.toContain("ONLY the changed/new statements");
  expect(prompt).not.toContain("ENTIRE response must");
  expect(prompt).not.toContain(
    "When asked about data, generate realistic/plausible data",
  );
  expect(prompt).toContain("Form(name, buttons, fields)");
  expect(prompt).toContain("second Form argument");
  expect(prompt).not.toContain("third Form argument");
  expect(prompt).toContain(
    "UI renders progressively while the fence is still open.",
  );
  expect(prompt).toContain("## Hoisting & Streaming (CRITICAL)");
  expect(prompt).toContain("included as JSON in the visible user message");
  expect(prompt).not.toMatch(
    /hidden data|mounts the completed UI|stable placeholder/,
  );
  const manifest = JSON.parse(readFileSync("../plugin.json", "utf8"));
  expect(manifest.id).toBe("qwenpaw-openui");
  expect(manifest.name).toBe("QwenPaw OpenUI");
});

function renderProgram(source: string, isStreaming = false) {
  return render(
    <Component
      source={source}
      language="openui-lang"
      messageId="m"
      blockId="m:0"
      isStreaming={isStreaming}
      agentId="a"
      sessionId="s"
      fallback={() => <pre data-testid="fallback">fallback</pre>}
    />,
  );
}

it("keeps syntax highlighting and copy behavior in standalone and Markdown code", async () => {
  const code = 'const message = "Hello";\nwindow.__openuiExecuted = true;';
  const markdown = `\`\`\`javascript\n${code}\n\`\`\``;
  const writeText = vi.fn(async () => {});
  const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  Object.assign(window, { __openuiExecuted: false });
  try {
    const view = renderProgram(`root = Stack([
      CodeBlock("javascript", ${JSON.stringify(code)}),
      TextContent(${JSON.stringify(markdown)}),
      MarkDownRenderer(${JSON.stringify(markdown)})
    ])`);
    const blocks = view.container.querySelectorAll(
      ".openui-code-block-syntax-highlighter",
    );
    expect(blocks).toHaveLength(3);
    for (const block of blocks) {
      expect(block.textContent).toBe(code);
      expect(block.querySelector(".token.keyword")?.textContent).toBe("const");
      expect(block.querySelector(".token.string")?.textContent).toBe('"Hello"');
      // Semantic classes allow one palette to follow host theme changes.
      expect(
        block.querySelector(".token.keyword")?.getAttribute("style"),
      ).toBeNull();
    }
    for (const button of screen.getAllByRole("button", { name: "Copy code" })) {
      fireEvent.click(button);
    }
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(3));
    expect(writeText.mock.calls.every(([value]) => value === code)).toBe(true);
    expect(
      (window as unknown as { __openuiExecuted: boolean }).__openuiExecuted,
    ).toBe(false);
  } finally {
    if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});

it.each([
  '@OpenUrl("https://example.com/"), @ToAssistant("Continue")',
  '@ToAssistant("Continue"), @OpenUrl("https://example.com/")',
])(
  "runs both steps in one Action and blocks a second click: %s",
  async (steps) => {
    let accept!: () => void;
    submit.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          accept = resolve;
        }),
    );
    renderProgram(`root = Stack([Button("Go", Action([${steps}]))])`);
    const button = screen.getByRole("button", { name: "Go" });
    // Keep both gestures in one React batch: the ref guard must work before
    // disabled={pending} has committed to the DOM.
    act(() => {
      button.click();
      button.click();
    });
    expect(openExternalLink).toHaveBeenCalledExactlyOnceWith(
      "https://example.com/",
    );
    expect(submit).toHaveBeenCalledExactlyOnceWith("qwenpaw-openui", {
      agentId: "a",
      sessionId: "s",
      query: "Continue",
    });
    expect(screen.getByRole("status").textContent).toBe("Submitting…");
    await act(async () => accept());
    expect(screen.queryByRole("status")).toBeNull();
  },
);

it("retains every submission in one Action and stays pending until all settle", async () => {
  let first!: () => void;
  let second!: () => void;
  submit.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        first = resolve;
      }),
  );
  submit.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        second = resolve;
      }),
  );
  renderProgram(
    'root = Stack([Button("Go", Action([@ToAssistant("First"), @ToAssistant("Second")]))])',
  );
  fireEvent.click(screen.getByRole("button", { name: "Go" }));
  expect(submit).toHaveBeenCalledTimes(2);
  await act(async () => first());
  expect(screen.getByRole("status")).toBeTruthy();
  await act(async () => second());
  expect(screen.queryByRole("status")).toBeNull();
});

// Exercise the release artifact, including the upstream parser and renderer.
// Testing prompt wording alone cannot establish these execution boundaries.
const maliciousPrograms = [
  "<script>window.__openuiExecuted = true</script>",
  "root = TextContent(window.location.href)",
  'root = TextContent(@Function("window.__openuiExecuted = true")())',
  'root = TextContent(@eval("window.__openuiExecuted = true"))',
  'root = TextContent(data.constructor.constructor("return window")())\ndata = {}',
  'root = Html("<img src=x onerror=alert(1)>")',
  'root = Button("Run", @Eval("alert(1)"))',
  'root = TextContent(result)\nresult = Query("fetch", {url: "https://example.com/"})',
  'root = TextContent(result)\nresult = Mutation("fetch", {url: "https://example.com/"})',
];

it.each(maliciousPrograms)(
  "never executes a program during streaming or replay: %s",
  async (source) => {
    const fetch = vi.spyOn(globalThis, "fetch");
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    Object.assign(window, { __openuiExecuted: false });
    try {
      const view = renderProgram("", true);
      for (let i = 1; i <= source.length; i++) {
        view.rerender(
          <Component
            source={source.slice(0, i)}
            language="openui-lang"
            messageId="m"
            blockId="m:0"
            agentId="a"
            sessionId="s"
            isStreaming
            fallback={() => null}
          />,
        );
      }
      view.unmount();
      renderProgram(source);
      expect(await screen.findByRole("alert")).toBeTruthy();
      expect(
        document.querySelector("script, iframe, [onerror], [onclick]"),
      ).toBeNull();
      expect(
        (window as unknown as { __openuiExecuted: boolean }).__openuiExecuted,
      ).toBe(false);
      expect(fetch).not.toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
      expect(submit).not.toHaveBeenCalled();
      expect(openExternalLink).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
      open.mockRestore();
    }
  },
);

it.each(["TextContent", "MarkDownRenderer"])(
  "keeps HTML and event handlers inert inside %s",
  (component) => {
    const markup =
      '<img src="x" onerror="window.__openuiExecuted=true"><script>window.__openuiExecuted=true</script>';
    renderProgram(`root = ${component}(${JSON.stringify(markup)})`);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.querySelector("script, img, iframe, [onerror]")).toBeNull();
  },
);

const unsafeUrls = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "java\tscript:alert(1)",
  "\n javascript:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "vbscript:msgbox(1)",
  "file:///tmp/example.html",
];

it.each(unsafeUrls)("rejects an unsafe OpenUrl action: %j", async (url) => {
  renderProgram(`root = Button("Open", @OpenUrl(${JSON.stringify(url)}))`);
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(openExternalLink).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
});

it.each(unsafeUrls)("keeps unsafe component links inert: %j", (url) => {
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  try {
    const view = renderProgram(
      `root = EditableTable("links", [{type: "url", key: "url", header: "Link"}], [{id: "1", values: [${JSON.stringify(
        url,
      )}]}])`,
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      view.container.querySelector(".openui-editable-table-display-url")
        ?.textContent,
    ).toBe(url);
    for (const link of view.container.querySelectorAll("a")) {
      expect(link.getAttribute("href")).toBeFalsy();
      fireEvent.click(link);
    }
    expect(open).not.toHaveBeenCalled();
  } finally {
    open.mockRestore();
  }
});

it.each([
  "javascript:alert",
  "data:text/html,unsafe",
  "vbscript:alert",
  "file:///tmp/test",
  "java&#x09;script:alert",
])("strips unsafe Markdown destinations: %s", (url) => {
  const text = `[Unsafe](${url})`;
  renderProgram(`root = MarkDownRenderer(${JSON.stringify(text)})`);
  expect(screen.queryByRole("alert")).toBeNull();
  const link = screen.getByText("Unsafe");
  expect(link.tagName).toBe("A");
  expect(link.getAttribute("href")).toBeFalsy();
});

it("still evaluates official local functions and submits their results", async () => {
  renderProgram(
    'root = Stack([TextContent("Total: " + @Sum([1, 2, 3])), Button("Continue", @ToAssistant("Total: " + @Sum([1, 2, 3])))])',
  );
  expect(screen.getByText("Total: 6")).toBeTruthy();
  expect(submit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() =>
    expect(submit).toHaveBeenCalledExactlyOnceWith("qwenpaw-openui", {
      agentId: "a",
      sessionId: "s",
      query: "Total: 6",
    }),
  );
  expect(openExternalLink).not.toHaveBeenCalled();
});

it("renders and submits the Form argument order advertised in the generated prompt", async () => {
  renderProgram(`root = Stack([form])
form = Form("registration", buttons, [field])
buttons = Buttons([Button("Submit", @ToAssistant("Register"))])
field = FormControl("Name", Input("name", "Your name"))`);
  expect(screen.queryByTestId("fallback")).toBeNull();
  fireEvent.change(screen.getByPlaceholderText("Your name"), {
    target: { value: "Ada" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  const call = submit.mock.calls[0] as unknown as [string, { query: string }];
  expect(call[1].query).toContain('"name": "Ada"');
});

const tabs =
  'Tabs([TabItem("a", "Tab A", [TextContent("Panel A")]), TabItem("b", "Tab B", [TextContent("Panel B")])])';

it.each([
  "root = Stack([heading, tabs])\ntabs = " + tabs,
  "root = Stack([card])\ncard = Card([heading, tabs])\ntabs = " + tabs,
  "root = Stack([heading, " + tabs + "])",
])(
  "keeps interactive children mounted when a preceding reference resolves: %s",
  (source) => {
    const props: ChatCodeBlockProps = {
      source,
      language: "openui-lang",
      messageId: "m",
      blockId: "m:0",
      isStreaming: true,
      agentId: "a",
      sessionId: "s",
      fallback: () => <pre>fallback</pre>,
    };
    const view = render(<Component {...props} />);
    const tabA = screen.getByRole("tab", { name: "Tab A" });
    fireEvent.mouseDown(tabA, { button: 0, ctrlKey: false });
    tabA.focus();
    expect(tabA.getAttribute("aria-selected")).toBe("true");
    const tail = '\nheading = TextContent("Arrived later")\n';
    for (let i = 1; i <= tail.length; i++) {
      view.rerender(
        <Component {...props} source={source + tail.slice(0, i)} />,
      );
      // The initial role query verifies accessibility. At every token, find
      // the real label and owning tab again, preserving identity and hidden
      // state checks without recomputing the entire CSS accessibility tree.
      expect(screen.getByText("Tab A").closest('[role="tab"]')).toBe(tabA);
      expect(tabA.closest('[hidden], [aria-hidden="true"]')).toBeNull();
      expect(tabA.getAttribute("aria-selected")).toBe("true");
      expect(document.activeElement).toBe(tabA);
    }
    expect(screen.getByText("Arrived later")).toBeTruthy();
    view.rerender(
      <Component {...props} source={source + tail} isStreaming={false} />,
    );
    expect(screen.getByText("Tab A").closest('[role="tab"]')).toBe(tabA);
    expect(tabA.closest('[hidden], [aria-hidden="true"]')).toBeNull();
    expect(tabA.getAttribute("aria-selected")).toBe("true");
    expect(submit).not.toHaveBeenCalled();
  },
);

it("keeps repeated references as independent instances while earlier siblings arrive", () => {
  const source = "root = Stack([heading, tabs, tabs])\ntabs = " + tabs;
  const props: ChatCodeBlockProps = {
    source,
    language: "openui-lang",
    messageId: "m",
    blockId: "m:0",
    isStreaming: true,
    agentId: "a",
    sessionId: "s",
    fallback: () => null,
  };
  const view = render(<Component {...props} />);
  const before = screen.getAllByRole("tab", { name: "Tab A" });
  fireEvent.mouseDown(before[0], { button: 0, ctrlKey: false });
  expect(before[0].getAttribute("aria-selected")).toBe("true");
  expect(before[1].getAttribute("aria-selected")).toBe("false");
  view.rerender(
    <Component
      {...props}
      source={source + '\nheading = TextContent("Hello")'}
    />,
  );
  // The initial role query verifies visibility; retained nodes must also
  // remain outside hidden ancestors when their preceding sibling arrives.
  const after = screen
    .getAllByText("Tab A")
    .map((label) => label.closest('[role="tab"]')!);
  for (const tab of after) {
    expect(tab.closest('[hidden], [aria-hidden="true"]')).toBeNull();
  }
  expect(after[0]).toBe(before[0]);
  expect(after[1]).toBe(before[1]);
  expect(after[0].getAttribute("aria-selected")).toBe("true");
  expect(after[1].getAttribute("aria-selected")).toBe("false");
});

function publishedDataView() {
  const api = (window as unknown as { QwenPaw: { openui: OpenUITaskApi } })
    .QwenPaw.openui;
  expect(api.version).toBe(1);
  expect(typeof api.DataView).toBe("function");
  return api.DataView!;
}

const chart = {
  kind: "chart",
  chartType: "line",
  title: "Pressure",
  categories: ["Jan", "Feb", "Mar"],
  series: [
    { name: "category", values: [-4, 0, 3] },
    { name: "Observed", values: [2, 1, 4] },
  ],
  height: 230,
  showLegend: true,
} satisfies DataViewProps["view"];

it("ships all rows as literal cells in the shared OpenUI scrollable table", () => {
  const DataView = publishedDataView();
  const rows = Array.from({ length: 14 }, (_, i) => [
    `Well ${i}`,
    i,
    false,
    null,
  ]);
  const view = render(
    <DataView
      view={{
        kind: "table",
        headers: ['@OpenUrl("https://example.com")', "<img>", "Active", "Note"],
        compact: true,
        rows,
      }}
      fallback="fallback"
    />,
  );
  const table = screen.getByRole("table");
  expect(
    table.closest(
      '[data-openui-view="table"] .openui-scrollable-table-wrapper',
    ),
  ).toBeTruthy();
  expect(table.querySelectorAll("tbody tr")).toHaveLength(14);
  expect(getComputedStyle(table.querySelector("td")!).padding).toBe("4px 8px");
  expect(screen.getByText("Well 13")).toBeTruthy();
  expect(screen.getByText("<img>")).toBeTruthy();
  expect(table.querySelector("img")).toBeNull();
  expect(
    Array.from(
      table.querySelectorAll("tbody tr:first-child td"),
      (cell) => cell.textContent,
    ),
  ).toEqual(["Well 0", "0", "false", ""]);
  expect(submit).not.toHaveBeenCalled();
  expect(openExternalLink).not.toHaveBeenCalled();
  view.unmount();
  expect(document.querySelector("style[data-openui-theme]")).toBeNull();
});

function chartLayout() {
  // Supply the two layout APIs missing in jsdom. The shipped SVG renderer,
  // data scales, event handlers and tooltip portal run unchanged.
  const width = vi
    .spyOn(Element.prototype, "clientWidth", "get")
    .mockReturnValue(540);
  const canvas = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockImplementation(
      () =>
        ({
          measureText: (text: string) => ({ width: text.length * 7 }),
        }) as CanvasRenderingContext2D,
    );
  return () => {
    width.mockRestore();
    canvas.mockRestore();
  };
}

it("renders official linear charts with hover, signed grouped bars and explicit stacking", async () => {
  const DataView = publishedDataView();
  const restore = chartLayout();
  try {
    const view = render(<DataView view={chart} fallback="fallback" />);
    const svg = screen.getByRole("img", { name: "Line chart" });
    expect(svg.closest('[data-openui-view="chart"]')).toBeTruthy();
    expect(screen.getByText("Pressure")).toBeTruthy();
    expect(screen.getByText("Observed")).toBeTruthy();
    const lines = svg.querySelectorAll(".openui-line-chart-lines path");
    expect(lines).toHaveLength(2);
    expect(lines[0].getAttribute("d")).toMatch(/^M[^C]+L[^C]+L[^C]+$/);
    for (const chartType of ["bar", "area"]) {
      const data = { ...chart, chartType, showLegend: false };
      view.rerender(<DataView view={data} fallback="fallback" />);
      expect(screen.queryByText("Observed")).toBeNull();
      const selector =
        chartType === "bar"
          ? "path.openui-bar-chart-bar"
          : "path.openui-area-chart-area-path";
      if (chartType === "bar") {
        expect(
          view.container.querySelector("path.openui-bar-chart-bar--negative"),
        ).toBeTruthy();
        const hitArea = view.container.querySelector(
          'rect[fill="transparent"]',
        )!;
        fireEvent.mouseMove(hitArea, { clientX: 80, clientY: 30 });
        await waitFor(() => {
          const tooltip = document.querySelector(".openui-portal-tooltip");
          expect(tooltip?.textContent).toContain("Jan");
          expect(tooltip?.textContent).toContain("-4");
          expect(tooltip?.textContent).toContain("category");
        });
        fireEvent.mouseLeave(hitArea);
      }
      const geometry = () =>
        Array.from(view.container.querySelectorAll(selector), (path) =>
          path.getAttribute("d"),
        );
      const grouped = geometry();
      expect(grouped.length).toBeGreaterThanOrEqual(2);
      view.rerender(
        <DataView view={{ ...data, stacked: false }} fallback="fallback" />,
      );
      expect(geometry()).toEqual(grouped);
      view.rerender(
        <DataView view={{ ...data, stacked: true }} fallback="fallback" />,
      );
      expect(geometry()).not.toEqual(grouped);
      expect(geometry().join("")).not.toMatch(/NaN|Infinity/);
    }
  } finally {
    restore();
  }
});

it("preserves legend filters for value updates and clears them on series or legend changes", () => {
  const DataView = publishedDataView();
  const restore = chartLayout();
  try {
    const a = { name: "Measured", values: [-1, 2, 3] };
    const b = { name: "Model", values: [4, 5, 6] };
    const show = (series: typeof chart.series, showLegend = true) => (
      <DataView
        view={{ ...chart, chartType: "bar", series, showLegend }}
        fallback="fallback"
      />
    );
    const view = render(show([a, b]));
    const bars = () =>
      view.container.querySelectorAll("path.openui-bar-chart-bar");
    const hideA = () => fireEvent.click(screen.getByText("Measured"));
    expect(bars()).toHaveLength(6);
    hideA();
    expect(bars()).toHaveLength(3);
    view.rerender(show([a, { ...b, values: [4, 7, 9] }]));
    expect(bars()).toHaveLength(3);
    expect(
      view.container.querySelector("path.openui-bar-chart-bar--negative"),
    ).toBeNull();
    view.rerender(show([a]));
    expect(bars()).toHaveLength(3);
    view.rerender(show([a, b]));
    hideA();
    view.rerender(show([a, b], false));
    expect(bars()).toHaveLength(6);
    expect(screen.queryByText("Measured")).toBeNull();
  } finally {
    restore();
  }
});

it("uses the precise fallback when OpenUI would erase or conflate measurements", () => {
  const DataView = publishedDataView();
  const restore = chartLayout();
  try {
    const show = (values: number[]) => (
      <DataView
        view={{
          ...chart,
          chartType: "bar",
          series: [{ name: "Rate", values }],
        }}
        fallback={<output>{values.join(",")}</output>}
      />
    );
    const view = render(show([0, 0, 0]));
    expect(
      view.container.querySelector('[data-openui-view="chart"]'),
    ).toBeTruthy();
    for (const values of [
      [0.000123, -0.000266, 0.000387],
      [-0.0001, 0, 1],
      [0.001, 0.002, 0.003],
      [0.1231, 0.1232, 1],
      [120000, 120001, 200000],
      [1_090_000, 2_000_000, 0],
    ]) {
      view.rerender(show(values));
      expect(screen.getByText(values.join(","))).toBeTruthy();
      expect(view.container.querySelector("[data-openui-view]")).toBeNull();
    }
    view.rerender(show([0, 0.011, 0.023]));
    const ticks = Array.from(
      view.container.querySelectorAll(".openui-bar-chart-y-tick"),
      (t) => t.textContent,
    );
    expect(ticks.length).toBeGreaterThan(1);
    expect(new Set(ticks).size).toBe(ticks.length);
    view.rerender(show([0, 0.34567, -150000]));
    const hit = view.container.querySelector('rect[fill="transparent"]')!;
    fireEvent.mouseMove(hit, { clientX: 250, clientY: 20 });
    expect(
      document.querySelector(".openui-portal-tooltip")?.textContent,
    ).toContain("0.346");
    fireEvent.mouseLeave(hit);
  } finally {
    restore();
  }
});

it("falls back without claiming a data view for unsafe keys, missing values or unsupported charts", () => {
  const DataView = publishedDataView();
  const invalid = [
    { ...chart, chartType: "pie" },
    { ...chart, categories: ["Jan", "Jan", "Mar"] },
    { ...chart, series: [chart.series[0], chart.series[0]] },
    ...["__proto__", "constructor", "toString", "prototype"].map((name) => ({
      ...chart,
      series: [{ name, values: [1, 2, 3] }],
    })),
    ...[
      [1, 2],
      [1, 2, NaN],
      [1, 2, Number.MAX_VALUE],
    ].map((values) => ({
      ...chart,
      series: [{ name: "Measured", values }],
    })),
    { kind: "table" as const, headers: ["A", "B"], rows: [[1]] },
  ];
  for (const data of invalid) {
    const view = render(
      <DataView view={data} fallback={<span>Original view</span>} />,
    );
    expect(screen.getByText("Original view")).toBeTruthy();
    expect(view.container.querySelector("[data-openui-view]")).toBeNull();
    view.unmount();
  }
});

it("recovers a failed data view on replacement and leaves the fallback readable", () => {
  const DataView = publishedDataView();
  const { host } = (
    window as unknown as {
      QwenPaw: { host: { useTheme: () => string } };
    }
  ).QwenPaw;
  const theme = vi.spyOn(host, "useTheme").mockImplementation(() => {
    throw new Error("theme unavailable");
  });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const view = render(<DataView view={chart} fallback="Original chart" />);
    expect(screen.getByText("Original chart")).toBeTruthy();
    expect(view.container.querySelector("[data-openui-view]")).toBeNull();
    theme.mockRestore();
    view.rerender(
      <DataView
        view={{ kind: "table", headers: ["Well"], rows: [["A"]] }}
        fallback="Original table"
      />,
    );
    expect(screen.getByRole("cell", { name: "A" })).toBeTruthy();
  } finally {
    theme.mockRestore();
    log.mockRestore();
  }
});

it("ships the task-layout API using the real renderer and keeps panels alive through live updates", () => {
  const TaskSurface = (
    window as unknown as {
      QwenPaw: {
        openui: {
          version: number;
          TaskLayout: React.ComponentType<TaskLayoutProps>;
        };
      };
    }
  ).QwenPaw.openui.TaskLayout;
  expect(TaskSurface).toBeTruthy();
  const plan: TaskLayoutProps["plan"] = {
    title: "Run",
    layout: "tabs",
    panels: [
      { id: "fields", title: "Fields" },
      { id: "curves", title: "Curves" },
    ],
  };
  const mounted = vi.fn();
  const unmounted = vi.fn();
  function LivePanel({ value }: { value: string }) {
    React.useEffect(() => {
      mounted();
      return unmounted;
    }, []);
    return <input aria-label={value} defaultValue="retained" />;
  }
  const panels = (value: string) => ({
    fields: <LivePanel value={value} />,
    curves: <p>{value}</p>,
  });
  const view = render(
    <TaskSurface scopeKey="real-run" plan={plan} panels={panels("first")} />,
  );
  const input = screen.getByRole("textbox", { name: "first" });
  fireEvent.change(input, { target: { value: "user zoom state" } });
  fireEvent.click(screen.getByRole("tab", { name: "Curves" }));
  view.rerender(
    <TaskSurface
      scopeKey="real-run"
      plan={{ ...plan, title: "Updated run" }}
      panels={panels("second")}
    />,
  );
  expect(
    screen.getByRole("tab", { name: "Curves" }).getAttribute("aria-selected"),
  ).toBe("true");
  fireEvent.click(screen.getByRole("tab", { name: "Fields" }));
  expect(screen.getByRole("textbox", { name: "second" })).toBe(input);
  expect((input as HTMLInputElement).value).toBe("user zoom state");
  view.rerender(
    <TaskSurface
      scopeKey="real-run"
      plan={{ ...plan, layout: "dashboard" }}
      panels={panels("third")}
    />,
  );
  expect(screen.getByRole("textbox", { name: "third" })).toBe(input);
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(unmounted).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
  view.unmount();
  expect(unmounted).toHaveBeenCalledTimes(1);
});
