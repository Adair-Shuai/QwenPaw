import { afterEach, describe, expect, it, vi } from "vitest";
import * as htmlToImage from "html-to-image";
import { exportGenUiPng, printGenUiPdf } from "@genui-src/lib/genUiExport";
import type { GenUiNode } from "@genui-src/types/genUi";

describe("genUiExport", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rasterizes PNG through html-to-image", async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const toPng = vi
      .spyOn(htmlToImage, "toPng")
      .mockResolvedValue("data:image/png;base64,AAAA");
    await exportGenUiPng(document.createElement("div"), "card-1");
    expect(toPng).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
  });

  it("widens only the exported OpenUI table and excludes its controls", async () => {
    const element = document.createElement("div");
    element.innerHTML = `<div data-openui-view="table">
      <div class="openui-scrollable-table-scroll-container"><table></table></div>
      <button class="openui-scrollable-table-control"></button>
      <header data-calculation-action="table-explorer"></header>
    </div>`;
    const scroll = element.querySelector(
      ".openui-scrollable-table-scroll-container",
    )!;
    Object.defineProperty(element, "offsetWidth", { value: 400 });
    Object.defineProperties(scroll, {
      scrollWidth: { value: 720 },
      clientWidth: { value: 380 },
    });
    const toPng = vi
      .spyOn(htmlToImage, "toPng")
      .mockImplementation(async (copy, options) => {
        expect(copy).not.toBe(element);
        expect(copy.parentElement?.style.width).toBe("742px");
        const { filter } = options as { filter: (node: HTMLElement) => boolean };
        expect(filter(copy.querySelector("button")!)).toBe(false);
        expect(filter(copy.querySelector("header")!)).toBe(false);
        expect(filter(copy.querySelector("table")!)).toBe(true);
        throw new Error("rasterizer unavailable");
      });
    await expect(exportGenUiPng(element, "wells")).rejects.toThrow(
      "rasterizer unavailable",
    );
    expect(toPng.mock.calls[0][0].isConnected).toBe(false);
    expect(element.querySelector("button")).toBeTruthy();
    expect(element.style.width).toBe("");
  });

  it("prints PDF from the HTML export document with blob images inlined", async () => {
    const write = vi.fn();
    const popup = {
      document: {
        open: vi.fn(),
        write,
        close: vi.fn(),
        readyState: "complete" as const,
      },
      addEventListener: vi.fn(),
      focus: vi.fn(),
      print: vi.fn(),
      close: vi.fn(),
    };
    vi.spyOn(window, "open").mockReturnValue(popup as unknown as Window);
    const host = document.createElement("div");
    const img = document.createElement("img");
    img.setAttribute("data-genui-media-source", "blob:example");
    img.src = "data:image/png;base64,aaaa";
    host.appendChild(img);
    const tree: GenUiNode = {
      nodeId: "root",
      kind: "Image",
      props: { src: "blob:example", alt: "shot" },
      children: [],
    };
    await printGenUiPdf(host, tree, {}, "card-1");
    expect(write).toHaveBeenCalled();
    const html = String(write.mock.calls[0][0]);
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("data:image/png;base64,aaaa");
    expect(html).not.toContain("blob:example");
    expect(popup.print).toHaveBeenCalled();
  });
});
