import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { RendererContext } from "../../types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PDF_RENDER_WAIT_MS = 5_000;

const {
  loadLightweightPdfJs,
  getDocument,
  loadingDestroy,
  getPage,
  pageCleanup,
  renderPage,
  renderCancel,
} = vi.hoisted(() => {
  const renderCancel = vi.fn();
  const renderPage = vi.fn(() => ({
    promise: Promise.resolve(),
    cancel: renderCancel,
  }));
  const pageCleanup = vi.fn();
  const page = {
    getViewport: ({ scale }: { scale: number }) => ({
      width: 600 * scale,
      height: 800 * scale,
      transform: [scale, 0, 0, -scale, 0, 800 * scale],
    }),
    render: renderPage,
    cleanup: pageCleanup,
  };
  const getPage = vi.fn((number: number) =>
    Promise.resolve({
      ...page,
      getTextContent: async () => ({
        items:
          number === 2
            ? [
                {
                  str: "业务类型调整因子",
                  width: 114,
                  height: 14,
                  transform: [14, 0, 0, 14, 50, 680],
                },
              ]
            : [],
      }),
    }),
  );
  const document = { numPages: 4, getPage };
  const loadingDestroy = vi.fn(() => Promise.resolve());
  const getDocument = vi.fn(() => ({
    promise: Promise.resolve(document),
    destroy: loadingDestroy,
  }));
  return {
    loadLightweightPdfJs: vi.fn(() =>
      Promise.resolve({ pdfjs: { getDocument }, worker: {} }),
    ),
    getDocument,
    loadingDestroy,
    getPage,
    pageCleanup,
    renderPage,
    renderCancel,
  };
});

vi.mock("@/features/pdf-reader/lightweightPdf", () => ({
  loadLightweightPdfJs,
}));

import LightweightPdfViewer from "../LightweightPdfViewer";
import PdfRenderer from "../PdfRenderer";
import { constrainCanvasScale } from "../pdfViewerLimits";
import { BundledPdfBinaryDataFactory } from "../../../../features/pdf-reader/pdfBinaryAssets";

let notifyResize: () => void;
class ResizeObserverMock {
  constructor(callback: ResizeObserverCallback) {
    notifyResize = () => callback([], this as unknown as ResizeObserver);
  }

  observe() {
    notifyResize();
  }

  disconnect() {}

  unobserve() {}
}

// jsdom has no layout engine. Only mock viewport dimensions and the browser's
// scrollHeight. react-window measures, renders and scrolls its own page rows.
function scrollPort(container: HTMLElement) {
  const viewport =
    container.querySelector("[data-pdf-page]")?.parentElement?.parentElement;
  if (!viewport) throw new Error("PDF list has not mounted");
  return viewport;
}

function scrollToOffset(container: HTMLElement, offset: number) {
  const viewport = scrollPort(container);
  Object.defineProperty(viewport, "scrollHeight", {
    configurable: true,
    get: () =>
      parseFloat((viewport.firstElementChild as HTMLElement).style.height),
  });
  fireEvent.scroll(viewport, { target: { scrollTop: offset } });
}

function changeZoom(container: HTMLElement) {
  fireEvent.keyDown(container.querySelector('[tabindex="0"]')!, { key: "+" });
}

describe("LightweightPdfViewer", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      {} as CanvasRenderingContext2D,
    );
    getDocument.mockClear();
    getPage.mockReset();
    renderPage.mockClear();
    renderCancel.mockClear();
    pageCleanup.mockClear();
    loadingDestroy.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("finds and highlights the cited text on the matching PDF page", async () => {
    const { container } = render(
      <LightweightPdfViewer
        url="/api/source.pdf"
        theme="light"
        citation={{
          kind: "pdf",
          text: "业务类型调整因子",
        }}
      />,
    );
    await waitFor(() => expect(scrollPort(container).scrollTop).toBe(1040));
    await waitFor(() =>
      expect(
        container.querySelector(
          '[data-pdf-page="2"] [data-pdf-citation-highlight]',
        ),
      ).not.toBeNull(),
    );
  });

  it("restores the PDF page, fractional scroll and zoom after reopening", async () => {
    const view = (
      <LightweightPdfViewer
        readingKey="reader:page-and-zoom"
        url="/api/scroll.pdf"
        theme="light"
      />
    );
    const first = render(view);
    await waitFor(() =>
      expect(screen.getByLabelText("PDF 页面 1")).toBeVisible(),
    );
    // 768 px wide at a 4:3 page ratio plus a 16 px gap. Scroll 25% into page 3.
    scrollToOffset(first.container, 2.25 * 1040);
    expect(screen.getByLabelText("页码")).toHaveValue("3");
    changeZoom(first.container);
    expect(screen.getByText("115%")).toBeVisible();
    expect(scrollPort(first.container).scrollTop).toBeCloseTo(2.25 * 936);
    first.unmount();

    const second = render(view);
    await waitFor(() =>
      expect(screen.getByLabelText("PDF 页面 3")).toBeVisible(),
    );
    expect(screen.getByLabelText("页码")).toHaveValue("3");
    expect(screen.getByText("115%")).toBeVisible();
    expect(scrollPort(second.container).scrollTop).toBeCloseTo(2.25 * 936);
  });

  it("keeps the reading anchor through delayed page measurements and hidden tabs", async () => {
    const loadPage = getPage.getMockImplementation()!;
    const page = await loadPage(2);
    let resolvePage!: (value: typeof page) => void;
    const pending = new Promise<typeof page>((resolve) => {
      resolvePage = resolve;
    });
    getPage.mockImplementation((number) =>
      number === 2 ? pending : loadPage(number),
    );
    const { container } = render(
      <LightweightPdfViewer
        url="/api/mixed.pdf"
        readingKey="reader:mixed"
        theme="light"
      />,
    );
    await waitFor(() =>
      expect(screen.getByLabelText("PDF 页面 1")).toBeVisible(),
    );
    scrollToOffset(container, 1.5 * 1040);
    await act(async () => {
      resolvePage({
        ...page,
        getViewport: ({ scale }) => ({
          ...page.getViewport({ scale }),
          height: 1200 * scale,
        }),
      });
    });
    expect(scrollPort(container).scrollTop).toBeCloseTo(1040 + 1552 / 2);
    expect(screen.getByLabelText("页码")).toHaveValue("2");

    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(0);
    act(() => notifyResize());
    expect(container.querySelector("[data-pdf-page]")).toBeNull();
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(632);
    act(() => notifyResize());
    await waitFor(() =>
      expect(screen.getByLabelText("PDF 页面 2")).toBeVisible(),
    );
    expect(scrollPort(container).scrollTop).toBeCloseTo(816 + 1216 / 2);
    expect(screen.getByLabelText("页码")).toHaveValue("2");
  });

  it("keeps first-page zoom scoped by project and lets citations override the saved page", async () => {
    const props: RendererContext = {
      readOnly: true,
      hostControls: true,
      locale: "zh",
      theme: "light",
      workspace: {
        updateArtifact: vi.fn(),
        closeTab: vi.fn(),
        openArtifact: vi.fn(),
        download: vi.fn(),
        fullscreen: vi.fn(),
      },
      artifact: {
        id: "paper",
        title: "paper.pdf",
        source: "link",
        binaryUrl: "/api/paper.pdf",
        mimeType: "application/pdf",
        projectRoot: "/first",
        agentId: "a",
        sessionId: "current",
      },
    };
    const { container, rerender, unmount } = render(<PdfRenderer {...props} />);
    await waitFor(() =>
      expect(screen.getByLabelText("PDF 页面 1")).toBeVisible(),
    );
    changeZoom(container);
    expect(screen.getByText("115%")).toBeVisible();
    rerender(
      <PdfRenderer
        {...props}
        artifact={{ ...props.artifact, projectRoot: "/second" }}
      />,
    );
    await waitFor(() =>
      expect(screen.getByLabelText("PDF 页面 1")).toBeVisible(),
    );
    expect(screen.getByText("适宽")).toBeVisible();
    rerender(<PdfRenderer {...props} />);
    await waitFor(() =>
      expect(screen.getByLabelText("PDF 页面 1")).toBeVisible(),
    );
    expect(screen.getByText("115%")).toBeVisible();
    fireEvent.change(screen.getByLabelText("页码"), { target: { value: "4" } });
    expect(scrollPort(container).scrollTop).toBeCloseTo(3 * 936);
    unmount();

    const cited = render(
      <PdfRenderer
        {...props}
        citation={{ kind: "pdf", page: 2, text: "业务类型调整因子" }}
      />,
    );
    await waitFor(() =>
      expect(
        cited.container.querySelector(
          '[data-pdf-page="2"] [data-pdf-citation-highlight]',
        ),
      ).not.toBeNull(),
    );
    expect(scrollPort(cited.container).scrollTop).toBeCloseTo(936);
    await waitFor(() => expect(screen.getByLabelText("页码")).toHaveValue("2"));
    expect(screen.getByText("115%")).toBeVisible();

    scrollToOffset(cited.container, 2.25 * 936);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(0);
    act(() => notifyResize());
    expect(cited.container.querySelector("[data-pdf-page]")).toBeNull();
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    act(() => notifyResize());
    await waitFor(() =>
      expect(screen.getByLabelText("PDF 页面 3")).toBeVisible(),
    );
    expect(screen.getByLabelText("页码")).toHaveValue("3");
    expect(scrollPort(cited.container).scrollTop).toBeCloseTo(2.25 * 936);
  });

  it("uses authenticated strict Range loading for large workspace PDFs", async () => {
    render(
      <LightweightPdfViewer
        url="/api/workspace/binary-files/report.pdf"
        headers={{ Authorization: "Bearer token", "X-Agent-Id": "agent-b" }}
        fileSize={32 * 1024 * 1024}
        theme="light"
      />,
    );

    await waitFor(
      () => expect(screen.getByLabelText("PDF 页面 1")).toBeVisible(),
      { timeout: PDF_RENDER_WAIT_MS },
    );
    expect(getDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        url: "/api/workspace/binary-files/report.pdf",
        httpHeaders: {
          Authorization: "Bearer token",
          "X-Agent-Id": "agent-b",
        },
        rangeChunkSize: 256 * 1024,
        disableRange: false,
        disableStream: true,
        disableAutoFetch: true,
        BinaryDataFactory: BundledPdfBinaryDataFactory,
        useWorkerFetch: false,
        useSystemFonts: true,
      }),
    );
    expect(getPage).toHaveBeenCalledWith(1);
    expect(renderPage).toHaveBeenCalled();
  });

  it("renders a continuous virtual page window and jumps from the page input", async () => {
    const { container, unmount } = render(
      <LightweightPdfViewer url="/report.pdf" theme="dark" />,
    );
    await waitFor(
      () => expect(screen.getByLabelText("PDF 页面 1")).toBeVisible(),
      { timeout: PDF_RENDER_WAIT_MS },
    );
    await waitFor(
      () => expect(screen.getByLabelText("PDF 页面 2")).toBeVisible(),
      { timeout: PDF_RENDER_WAIT_MS },
    );

    expect(getPage).toHaveBeenCalledWith(1);
    expect(getPage).toHaveBeenCalledWith(2);
    expect(getPage).not.toHaveBeenCalledWith(3);
    expect(renderPage).toHaveBeenCalledTimes(2);

    fireEvent.change(screen.getByLabelText("页码"), {
      target: { value: "4" },
    });
    await waitFor(() => expect(scrollPort(container).scrollTop).toBe(3 * 1040));
    await waitFor(() =>
      expect(screen.getByLabelText("PDF 页面 4")).toBeVisible(),
    );
    expect(screen.queryByLabelText("PDF 页面 1")).toBeNull();

    unmount();
    expect(renderCancel).toHaveBeenCalled();
    expect(loadingDestroy).toHaveBeenCalled();
    expect(pageCleanup).toHaveBeenCalledTimes(getPage.mock.calls.length);
  });

  it("cleans up a page that resolves after fast scrolling unmounts its row", async () => {
    type DeferredPage = Awaited<ReturnType<typeof getPage>>;
    let resolvePage: ((page: DeferredPage) => void) | undefined;
    const lateCleanup = vi.fn();
    const pagePromise = new Promise<DeferredPage>((resolve) => {
      resolvePage = resolve;
    });
    getPage.mockImplementationOnce(() => pagePromise);

    const { unmount } = render(
      <LightweightPdfViewer url="/large-report.pdf" theme="light" />,
    );
    await waitFor(() => expect(getPage).toHaveBeenCalledWith(1));
    unmount();

    await act(async () => {
      resolvePage?.({
        getViewport: ({ scale }: { scale: number }) => ({
          width: 600 * scale,
          height: 800 * scale,
          transform: [scale, 0, 0, -scale, 0, 800 * scale],
        }),
        render: renderPage,
        cleanup: lateCleanup,
        getTextContent: async () => ({ items: [] }),
      });
      await Promise.resolve();
    });

    expect(lateCleanup).toHaveBeenCalledTimes(1);
  });

  it("caps high-DPI canvas memory on Windows and macOS displays", () => {
    const constrained = constrainCanvasScale(2400, 3200, 2.5);
    const pixels =
      constrained.cssWidth *
      constrained.cssHeight *
      constrained.outputScale *
      constrained.outputScale;

    expect(constrained.outputScale).toBeLessThan(2);
    expect(pixels).toBeLessThanOrEqual(8_000_001);
  });

  it("loads bundled Chinese CMaps on demand and reuses independent font buffers", async () => {
    const fetchAsset = vi
      .fn()
      .mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal("fetch", fetchAsset);
    const factory = new BundledPdfBinaryDataFactory();
    const request = { kind: "cMapUrl", filename: "UniGB-UCS2-H.bcmap" };
    const first = await factory.fetch(request);
    const second = await factory.fetch(request);
    expect(fetchAsset).toHaveBeenCalledTimes(1);
    expect(fetchAsset.mock.calls[0][0]).toContain("UniGB-UCS2-H");
    expect(first).toEqual(new Uint8Array([1, 2, 3]));
    expect(second).toEqual(first);
    expect(second.buffer).not.toBe(first.buffer);
    await expect(
      factory.fetch({ kind: "cMapUrl", filename: "../../private" }),
    ).rejects.toThrow("Unsupported PDF font resource");
    expect(fetchAsset).toHaveBeenCalledTimes(1);
  });
});
