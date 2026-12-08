/**
 * OfficeDocRenderer.test.tsx — Office 文档渲染器组件测试
 *
 * 测试覆盖：
 * - 加载状态（Spin）
 * - 成功转换（iframe 渲染 HTML）
 * - 回退模式（404/405 → 下载按钮）
 * - 主题适配（亮色/暗色 CSS）
 * - 认证头注入（buildAuthHeaders）
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  waitFor,
  cleanup,
  fireEvent,
} from "@testing-library/react";
import type { RendererContext, WorkspaceArtifact } from "../../types";
import { consoleLocales } from "@/consoleTranslations";

// Mock buildAuthHeaders
vi.mock("@/api/authHeaders", () => ({
  buildAuthHeaders: () => ({
    Authorization: "Bearer test-token",
    "X-Agent-Id": "test-agent",
  }),
  buildWorkspaceScopeHeaders: ({
    agentId,
    chatId,
    projectDirOverride,
  }: {
    agentId?: string;
    chatId?: string;
    projectDirOverride?: string;
  } = {}) => ({
    Authorization: "Bearer test-token",
    "X-Agent-Id": agentId ?? "test-agent",
    ...(chatId ? { "X-Chat-Id": chatId } : {}),
    ...(!chatId && projectDirOverride
      ? { "X-Session-Project-Dir": projectDirOverride }
      : {}),
  }),
}));

// Mock OfficeOoxmlPreview — the real component does async fetch + dynamic
// import (mammoth/read-excel-file) which hangs in the test environment.
// Using @/ alias path (same approach as @/api/authHeaders mock above).
vi.mock("@/components/Workspace/renderers/OfficeOoxmlPreview", () => ({
  default: function MockOoxmlPreview() {
    return null;
  },
}));

// Mock react-i18next
// CRITICAL: the t function must be stable (same reference across renders).
// OfficeDocRenderer's useCallback depends on `t`; if t changes every render,
// convertDocument is recreated → useEffect re-fires → infinite loop in tests.
const { stableT } = vi.hoisted(() => ({
  stableT: (key: string, values?: Record<string, string>) => {
    const map: Record<string, string> = {
      "workspace.converting": "Converting...",
      "workspace.download": "Download",
      "workspace.retry": "Retry",
      "workspace.reload": "Reload",
      "workspace.convertFailed": "Conversion failed",
      "workspace.revealInFileManager": consoleLocales.en.workspace.revealInFileManager,
      "workspace.officeLegacyConverterMissing":
        consoleLocales.en.workspace.officeLegacyConverterMissing,
      "workspace.noFileUrl": "No file URL",
      "workspace.clientSideConverting": "Parsing in browser...",
      "workspace.clientSideConvertFailed": "Client-side parsing failed",
      "workspace.clientSidePreview": "Client-side preview",
    };
    return (map[key] || key).replace(
      /\{\{(\w+)\}\}/g,
      (match, name: string) => values?.[name] ?? match,
    );
  },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: stableT }),
}));

import OfficeDocRenderer, { _clearConvertCache } from "../OfficeDocRenderer";

function makeContext(
  overrides: Partial<RendererContext> = {},
): RendererContext {
  const artifact: WorkspaceArtifact = {
    id: "test-doc-1",
    title: "test.docx",
    source: "tool_call",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extension: "docx",
    binaryUrl: "/api/workspace/binary-files/test.docx",
    ...overrides.artifact,
  };

  return {
    artifact,
    readOnly: true,
    theme: "light",
    locale: "en",
    workspace: {
      updateArtifact: vi.fn(),
      closeTab: vi.fn(),
      openArtifact: vi.fn(),
      download: vi.fn(),
      fullscreen: vi.fn(),
    },
    ...overrides,
  };
}

describe("OfficeDocRenderer", () => {
  let originalFetch: typeof global.fetch;

  beforeEach(() => {
    originalFetch = global.fetch;
    _clearConvertCache();
  });

  afterEach(() => {
    cleanup();
    global.fetch = originalFetch;
    vi.restoreAllMocks();
    vi.clearAllTimers();
  });

  it("shows loading spinner initially", () => {
    // A fetch that never calls resolve keeps the component in loading state.
    // We use a simple mock without timers to avoid leaking fake timers.
    global.fetch = vi.fn(
      () => new Promise(() => {}),
    ) as unknown as typeof global.fetch;

    const ctx = makeContext();
    const { container } = render(<OfficeDocRenderer {...ctx} />);

    // The real pending conversion mounts the cached file-processing visual.
    expect(container.querySelector('[data-ugsci-motion="files"]')).toBeTruthy();
  });

  it("renders iframe with HTML on successful conversion", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            html: "<p>Test content</p>",
          }),
      }),
    ) as unknown as typeof global.fetch;

    const ctx = makeContext();
    const { container } = render(<OfficeDocRenderer {...ctx} />);

    await waitFor(() => {
      const iframe = container.querySelector("iframe");
      expect(iframe).toBeTruthy();
    });

    const iframe = container.querySelector("iframe")!;
    expect(iframe.getAttribute("srcDoc")).toContain("Test content");
    // Should contain theme-aware styling
    expect(iframe.getAttribute("srcDoc")).toContain("<style>");
    expect(iframe.getAttribute("srcDoc")).toContain("font-family");
  });

  it("reconverts a workspace file after reopening its preview", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ html: "<p>Old</p>", engine: "officecli" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ html: "<p>New</p>", engine: "officecli" }),
      });
    global.fetch = fetchMock as unknown as typeof global.fetch;
    const context = makeContext({
      artifact: { ...makeContext().artifact, workspaceRoot: "project" },
    });
    const first = render(<OfficeDocRenderer {...context} />);
    await waitFor(() =>
      expect(
        first.container.querySelector("iframe")?.getAttribute("srcDoc"),
      ).toContain("Old"),
    );
    first.unmount();
    const second = render(<OfficeDocRenderer {...context} />);
    await waitFor(() =>
      expect(
        second.container.querySelector("iframe")?.getAttribute("srcDoc"),
      ).toContain("New"),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries OfficeCLI after reopening a simplified detached preview", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ html: "<p>Simplified</p>", engine: "legacy" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          html: "<html>Full layout</html>",
          engine: "officecli",
        }),
      });
    global.fetch = fetchMock as unknown as typeof global.fetch;
    const context = makeContext();
    const first = render(<OfficeDocRenderer {...context} />);
    await waitFor(() =>
      expect(
        first.container.querySelector("iframe")?.getAttribute("srcDoc"),
      ).toContain("Simplified"),
    );
    first.unmount();
    const second = render(<OfficeDocRenderer {...context} />);
    await waitFor(() =>
      expect(
        second.container.querySelector("iframe")?.getAttribute("srcDoc"),
      ).toBe("<html>Full layout</html>"),
    );
    expect(second.container.querySelector("iframe")).toHaveAttribute(
      "sandbox",
      "allow-scripts",
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("explains a missing legacy converter and retries the original scoped file", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 415,
        json: async () => ({
          detail: {
            code: "OFFICE_LEGACY_CONVERTER_MISSING",
            extension: ".ppt",
            target_extension: ".pptx",
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          html: "<p>Recovered slide</p>",
          engine: "legacy",
        }),
      });
    global.fetch = fetchMock as unknown as typeof global.fetch;
    const context = makeContext({
      artifact: {
        ...makeContext().artifact,
        title: "slides.ppt",
        extension: "ppt",
        mimeType: "application/vnd.ms-powerpoint",
        binaryUrl: "/api/workspace/file-download?path=slides.ppt&root=project",
        workspaceRoot: "project",
        workspacePath: "slides.ppt",
        agentId: "slides-agent",
        chatId: "slides-chat",
      },
    });
    const reveal = vi.fn();
    context.workspace.revealInFileManager = reveal;
    const { container } = render(<OfficeDocRenderer {...context} />);

    expect(
      await screen.findByText(/LibreOffice is unavailable for \.ppt preview/),
    ).toHaveTextContent(".pptx");
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(context.workspace.download).toHaveBeenCalledWith(context.artifact);
    fireEvent.click(screen.getByRole("button", { name: "Show in folder" }));
    expect(reveal).toHaveBeenCalledWith(context.artifact);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(container.querySelector("iframe")).toHaveAttribute(
        "srcdoc",
        expect.stringContaining("Recovered slide"),
      ),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]).toEqual(fetchMock.mock.calls[0]);
    expect(fetchMock.mock.calls[1][1].headers).toMatchObject({
      "X-Agent-Id": "slides-agent",
      "X-Chat-Id": "slides-chat",
    });
  });

  it("reloads a detached file even when a conversion is cached", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ html: "<p>Old</p>", engine: "officecli" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ html: "<p>New</p>", engine: "officecli" }),
      });
    global.fetch = fetchMock as unknown as typeof global.fetch;
    const { container } = render(<OfficeDocRenderer {...makeContext()} />);
    await waitFor(() =>
      expect(
        container.querySelector("iframe")?.getAttribute("srcDoc"),
      ).toContain("Old"),
    );
    fireEvent.click(screen.getByRole("button", { name: /reload/i }));
    await waitFor(() =>
      expect(
        container.querySelector("iframe")?.getAttribute("srcDoc"),
      ).toContain("New"),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("omits the duplicate Office toolbar when hosted by Files", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({ html: "<p>Hosted</p>", engine: "officecli" }),
      }),
    ) as unknown as typeof global.fetch;

    const { container } = render(
      <OfficeDocRenderer {...makeContext({ hostControls: true })} />,
    );
    await waitFor(() =>
      expect(container.querySelector("iframe")).toBeInTheDocument(),
    );

    expect(container.querySelector("button")).not.toBeInTheDocument();
    expect(screen.queryByText("OfficeCLI")).not.toBeInTheDocument();
  });

  it("hides the OfficeCLI spreadsheet filename bar when hosted by Files", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            html: '<html><head></head><body><div class="file-title">test.xlsx</div></body></html>',
            engine: "officecli",
          }),
      }),
    ) as unknown as typeof global.fetch;

    const { container } = render(
      <OfficeDocRenderer
        {...makeContext({
          hostControls: true,
          artifact: {
            ...makeContext().artifact,
            title: "test.xlsx",
            extension: "xlsx",
          },
        })}
      />,
    );
    await waitFor(() =>
      expect(container.querySelector("iframe")).toBeInTheDocument(),
    );

    expect(container.querySelector("iframe")?.getAttribute("srcDoc")).toContain(
      ".file-title{display:none!important}",
    );
  });

  it("includes page-break CSS in the styled HTML", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            html: '<p>Page 1</p><div class="docx-page-break"></div><p>Page 2</p>',
          }),
      }),
    ) as unknown as typeof global.fetch;

    const ctx = makeContext();
    const { container } = render(<OfficeDocRenderer {...ctx} />);

    await waitFor(() => {
      const iframe = container.querySelector("iframe");
      expect(iframe).toBeTruthy();
    });

    const srcDoc = container.querySelector("iframe")!.getAttribute("srcDoc")!;
    expect(srcDoc).toContain("docx-page-break");
    expect(srcDoc).toContain("Page Break");
  });

  it("shows client-side OOXML fallback for docx on 404 or 405", async () => {
    // Test 404 — docx is OOXML, so should route to client-side fallback.
    // OfficeOoxmlPreview is mocked to return null, so we verify routing by
    // checking: (1) loading spinner is gone, (2) no iframe (success),
    // (3) no "Download" button (download-only would show for legacy formats).
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: false,
        status: 404,
        json: () => Promise.resolve({ detail: "Not found" }),
      }),
    ) as unknown as typeof global.fetch;

    const { container, unmount: unmount1 } = render(
      <OfficeDocRenderer {...makeContext()} />,
    );
    await waitFor(
      () => {
        expect(container.querySelector(".ant-spin")).not.toBeInTheDocument();
        expect(container.querySelector("iframe")).not.toBeInTheDocument();
        expect(screen.queryByText("Download")).not.toBeInTheDocument();
      },
      { timeout: 5000 },
    );
    unmount1();

    // Test 405 — same behavior
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: false,
        status: 405,
        json: () => Promise.resolve({ detail: "Method not allowed" }),
      }),
    ) as unknown as typeof global.fetch;

    const { container: container2 } = render(
      <OfficeDocRenderer {...makeContext()} />,
    );
    await waitFor(
      () => {
        expect(container2.querySelector(".ant-spin")).not.toBeInTheDocument();
        expect(container2.querySelector("iframe")).not.toBeInTheDocument();
        expect(screen.queryByText("Download")).not.toBeInTheDocument();
      },
      { timeout: 5000 },
    );
  });

  it("shows download-only fallback for legacy doc on 404", async () => {
    // Legacy .doc (not OOXML) → download-only fallback
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: false,
        status: 404,
        json: () => Promise.resolve({ detail: "Not found" }),
      }),
    ) as unknown as typeof global.fetch;

    const ctx = makeContext({
      artifact: {
        id: "test-doc-legacy",
        title: "legacy.doc",
        source: "tool_call",
        mimeType: "application/msword",
        extension: "doc",
        binaryUrl: "/api/workspace/binary-files/legacy.doc",
      },
    });

    render(<OfficeDocRenderer {...ctx} />);
    await waitFor(
      () => {
        expect(screen.getByText("Download")).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });

  it("shows client-side fallback on network error for OOXML", async () => {
    global.fetch = vi.fn(() =>
      Promise.reject(new Error("Network error")),
    ) as unknown as typeof global.fetch;

    const ctx = makeContext();
    const { container } = render(<OfficeDocRenderer {...ctx} />);

    await waitFor(
      () => {
        expect(container.querySelector(".ant-spin")).not.toBeInTheDocument();
        expect(container.querySelector("iframe")).not.toBeInTheDocument();
        expect(screen.queryByText("Download")).not.toBeInTheDocument();
      },
      { timeout: 5000 },
    );
  });

  it("applies dark theme colors in iframe HTML", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            html: "<p>Dark mode test</p>",
          }),
      }),
    ) as unknown as typeof global.fetch;

    const ctx = makeContext({ theme: "dark" });
    const { container } = render(<OfficeDocRenderer {...ctx} />);

    await waitFor(() => {
      const iframe = container.querySelector("iframe");
      expect(iframe).toBeTruthy();
    });

    const srcDoc = container.querySelector("iframe")!.getAttribute("srcDoc")!;
    // Dark mode should use dark background
    expect(srcDoc).toContain("#1e1e1e");
    expect(srcDoc).toContain("#d4d4d4");
  });

  it("applies light theme colors in iframe HTML", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            html: "<p>Light mode test</p>",
          }),
      }),
    ) as unknown as typeof global.fetch;

    const ctx = makeContext({ theme: "light" });
    const { container } = render(<OfficeDocRenderer {...ctx} />);

    await waitFor(() => {
      const iframe = container.querySelector("iframe");
      expect(iframe).toBeTruthy();
    });

    const srcDoc = container.querySelector("iframe")!.getAttribute("srcDoc")!;
    // Light mode should use white background
    expect(srcDoc).toContain("#ffffff");
    expect(srcDoc).toContain("#333333");
  });

  it("sends auth headers in the fetch request", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ html: "<p>test</p>" }),
      }),
    );
    global.fetch = fetchMock as unknown as typeof global.fetch;

    const ctx = makeContext();
    render(<OfficeDocRenderer {...ctx} />);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });

    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const options = calls[0][1];
    const headers = options.headers as Record<string, string>;
    expect(headers["Authorization"]).toBe("Bearer test-token");
    expect(headers["X-Agent-Id"]).toBe("test-agent");
    expect(headers["Content-Type"]).toBe("application/json");
  });

  it("sends file URL in request body", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ html: "<p>test</p>" }),
      }),
    );
    global.fetch = fetchMock as unknown as typeof global.fetch;

    const ctx = makeContext({
      artifact: {
        id: "doc-1",
        title: "report.docx",
        source: "tool_call",
        mimeType:
          "application/vnd.openxmlformats-officedocument" +
          ".wordprocessingml.document",
        extension: "docx",
        binaryUrl: "/api/workspace/binary-files/report.docx",
      },
    });
    render(<OfficeDocRenderer {...ctx} />);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });

    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const body = JSON.parse(calls[0][1].body as string);
    expect(body.url).toBe("/api/workspace/binary-files/report.docx");
  });

  it("sends workspace session scope to the OfficeCLI endpoint", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            html: "<html>OfficeCLI</html>",
            engine: "officecli",
          }),
      }),
    );
    global.fetch = fetchMock as unknown as typeof global.fetch;

    render(
      <OfficeDocRenderer
        {...makeContext({
          artifact: {
            id: "workspace-doc",
            title: "report.docx",
            source: "link",
            mimeType:
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            extension: "docx",
            binaryUrl:
              "/api/workspace/file-download?path=docs%2Freport.docx&root=workspace",
            workspacePath: "docs/report.docx",
            workspaceRoot: "workspace",
            agentId: "agent-a",
            chatId: "chat-a",
          },
        })}
      />,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const headers = calls[0][1].headers as Record<string, string>;
    expect(headers["X-Chat-Id"]).toBe("chat-a");
  });

  it("does not silently use browser OOXML parsing for workspace files", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ detail: "officecli failed" }),
      }),
    ) as unknown as typeof global.fetch;

    render(
      <OfficeDocRenderer
        {...makeContext({
          artifact: {
            id: "workspace-doc-error",
            title: "report.docx",
            source: "link",
            mimeType:
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            extension: "docx",
            binaryUrl:
              "/api/workspace/file-download?path=report.docx&root=project",
            workspacePath: "report.docx",
            workspaceRoot: "project",
          },
        })}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Conversion failed")).toBeInTheDocument();
      expect(screen.getByText("officecli failed")).toBeInTheDocument();
    });
  });
});
