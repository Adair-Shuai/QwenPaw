import { describe, expect, it } from "vitest";
import {
  buildGenUiHtmlDocument,
  escapeHtml,
  renderExportTree,
  scriptJson,
} from "@genui-src/lib/genUiHtmlRender";
import type { GenUiNode } from "@genui-src/types/genUi";

const polyTree: GenUiNode = {
  nodeId: "root",
  kind: "Stack",
  props: {},
  children: [
    {
      nodeId: "a",
      kind: "Slider",
      props: { name: "a", label: "a", value: 1, min: -2, max: 2 },
      children: [],
    },
    {
      nodeId: "chart",
      kind: "Chart",
      props: {
        chart: "line",
        title: "f(x)",
        generator: {
          type: "polynomial",
          coefficients: ["a", "b", "c", "d", "e"],
          xMin: -1,
          xMax: 1,
          samples: 5,
        },
      },
      children: [],
    },
    {
      nodeId: "go",
      kind: "LinkButton",
      props: { label: "bad", href: "javascript:alert(1)" },
      children: [],
    },
    {
      nodeId: "ok",
      kind: "LinkButton",
      props: { label: "ok", href: "https://example.com/x" },
      children: [],
    },
  ],
};

describe("genUiHtmlRender", () => {
  it("escapes titles and JSON so markup cannot break out of the document", () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toContain("&lt;img");
    expect(scriptJson({ note: "</script><script>alert(1)" })).toContain(
      "\\u003c/script>",
    );
    const html = buildGenUiHtmlDocument(
      polyTree,
      { a: 1 },
      { sources: {}, missing: [] },
      "x</title><script>alert(1)</script>",
    );
    expect(html).toContain("&lt;/title&gt;");
    expect(html).not.toMatch(/<title>x<\/title>/);
  });

  it("walks the shared tree into fields, charts, and safe link buttons", () => {
    const root = renderExportTree(polyTree, { a: 1, b: 0, c: 0, d: 0, e: 0 });
    const slider = root.querySelector(
      "[data-genui-field='a']",
    ) as HTMLInputElement;
    expect(slider).toBeTruthy();
    expect(slider.type).toBe("range");
    expect(root.querySelector("[data-genui-chart]")).toBeTruthy();
    expect(root.querySelector("svg")).toBeTruthy();
    expect(
      root.querySelector("[data-genui-href='https://example.com/x']"),
    ).toBeTruthy();
    expect(root.querySelector("[data-genui-href^='javascript']")).toBeNull();
  });

  it("keeps missing readings distinct from zero in offline chart results", () => {
    const root = renderExportTree(
      {
        nodeId: "missing",
        kind: "Chart",
        props: {
          chart: "bar",
          categories: ["A-01", "A-02", "A-03"],
          series: [{ name: "Rate", values: [0, null, ""] }],
        },
      },
      {},
    );
    expect(root.querySelector("svg")).toBeNull();
    expect(
      Array.from(root.querySelectorAll("tbody tr"), (row) => row.textContent),
    ).toEqual(["A-010", "A-02—", "A-03—"]);
  });

  it("preserves stacked signed bars and area baselines in standalone HTML", () => {
    const props = {
      chart: "bar",
      height: 200,
      stacked: true,
      categories: ["A", "B"],
      series: [
        { name: "One", values: [-5, 6] },
        { name: "Two", values: [-5, 4] },
      ],
    };
    const root = renderExportTree(
      {
        nodeId: "plots",
        kind: "Stack",
        children: [
          { nodeId: "a", kind: "Chart", props },
          { nodeId: "b", kind: "Chart", props: { ...props, chart: "area" } },
        ],
      },
      {},
    );
    const bars = Array.from(root.querySelectorAll("rect"));
    expect(bars.map((bar) => Number(bar.getAttribute("y")))).toEqual([
      100, 52, 140, 20,
    ]);
    expect(bars[2].getAttribute("x")).toBe(bars[0].getAttribute("x"));
    expect(bars[2].querySelector("title")?.textContent).toBe("A · Two -5");
    const ticks = root.querySelectorAll("svg:first-of-type text");
    expect(Array.from(ticks, (tick) => tick.textContent)).toEqual(
      expect.arrayContaining(["-10", "0", "10"]),
    );
    const layers = root.querySelectorAll("polygon");
    expect(layers).toHaveLength(2);
    expect(layers[1].getAttribute("points")).toBe(
      "30,180 620,20 620,52 30,140",
    );
  });

  it("embeds the shared chart functions so offline sliders can refresh the SVG", () => {
    const html = buildGenUiHtmlDocument(
      polyTree,
      { a: 1, b: 0, c: 0, d: 0, e: 0 },
      { sources: {}, missing: [] },
      "poly",
    );
    expect(html).toContain("var resolveChartModel");
    expect(html).toContain("var paintChartElement");
    expect(html).toContain("data-genui-field");
    expect(html).toContain("<svg");
    expect(html).toMatch(
      /data-genui-field="a"[^>]*value="1"|value="1"[^>]*data-genui-field="a"/,
    );
    const snapshot = new DOMParser().parseFromString(html, "text/html");
    expect(
      (snapshot.querySelector("[data-genui-field='a']") as HTMLInputElement)
        .value,
    ).toBe("1");

    const parsed = new DOMParser().parseFromString(html, "text/html");
    document.body.replaceChildren();
    for (const child of Array.from(parsed.body.childNodes)) {
      if (child.nodeName === "SCRIPT") continue;
      document.body.appendChild(document.importNode(child, true));
    }
    const valuesNode = parsed.getElementById("genui-values-data");
    if (valuesNode)
      document.body.appendChild(document.importNode(valuesNode, true));
    const scripts = Array.from(parsed.querySelectorAll("script"));
    const runtime = scripts[scripts.length - 1]?.textContent || "";
    expect(runtime).toContain("refreshCharts");
    (0, eval)(runtime);

    const slider = document.querySelector(
      "[data-genui-field='a']",
    ) as HTMLInputElement;
    const before = document.querySelector("polyline")?.getAttribute("points");
    slider.value = "-1";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    const after = document.querySelector("polyline")?.getAttribute("points");
    expect(before).toBeTruthy();
    expect(after).not.toBe(before);
    expect(
      (
        window as unknown as {
          __GENUI_EXPORT__: { values: Record<string, unknown> };
        }
      ).__GENUI_EXPORT__.values.a,
    ).toBe(-1);
  });

  it("paints allowlisted icons as SVG and omits Lucide names", () => {
    const root = renderExportTree({
      nodeId: "root",
      kind: "Stack",
      props: {},
      children: [
        {
          nodeId: "ok",
          kind: "Icon",
          props: { name: "warning" },
          children: [],
        },
        {
          nodeId: "bad",
          kind: "Icon",
          props: { name: "sparkles" },
          children: [],
        },
      ],
    });
    expect(root.querySelector("svg")).toBeTruthy();
    expect(root.textContent).not.toContain("warning");
    expect(root.textContent).not.toContain("sparkles");
  });
});
