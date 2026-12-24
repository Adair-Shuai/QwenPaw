// @vitest-environment jsdom
import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import "./hostSdk/install";
import { installHostExternals } from "./hostExternals";
import { loadHostUiDependencies } from "./hostUiDependencies";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PluginProvider, usePlugins } from "./PluginContext";
import { usePluginUpdateSync } from "./usePluginUpdateSync";
import { resetPawAppLoaderForTests } from "./usePluginLoader";
import { menuRegistry, routeRegistry, slotRegistry } from "./registry/store";

vi.mock("./hostSdk/install", () => ({ installHostSdk: vi.fn() }));
vi.mock("../components/Chat/ToolCards/registerBuiltinCards", () => ({
  registerBuiltinCards: vi.fn(),
}));
vi.mock("../tauri/uiVerification", () => ({
  reportPluginUiVerification: vi.fn(),
}));

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;
let version: string;
let enabled: boolean;
let online: boolean;
let executions: string[];
type TestGlobal = typeof globalThis & {
  __registerAutomaticApp?: (version: string) => void;
};

function ActiveApplication() {
  const { pluginRoutes } = usePlugins();
  const View = pluginRoutes[0]?.component;
  return View ? <View /> : <span>应用未加载</span>;
}

describe("background plugin UI synchronization", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.restoreAllMocks();
    resetPawAppLoaderForTests();
    routeRegistry.__resetForTests();
    menuRegistry.__resetForTests();
    slotRegistry.__resetForTests();
    version = "1.0.0";
    enabled = true;
    online = true;
    executions = [];
    (globalThis as TestGlobal).__registerAutomaticApp = (loadedVersion) => {
      executions.push(loadedVersion);
      routeRegistry.add("live-app", {
        id: "live-app.page",
        path: "/apps/live-app",
        component: () => <div>应用版本 {loadedVersion}</div>,
      });
      menuRegistry.add("live-app", {
        id: "live-app.menu",
        label: loadedVersion,
      });
    };
    URL.createObjectURL = vi.fn(
      () =>
        `data:text/javascript,${encodeURIComponent(
          `globalThis.__registerAutomaticApp(${JSON.stringify(
            version,
          )}); // ${Math.random()}`,
        )}`,
    );
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (!online) throw new Error("offline");
      const url = String(input);
      if (
        new URL(url, window.location.origin).pathname.endsWith(
          "/frontend_plugin",
        )
      ) {
        return Response.json(
          enabled
            ? [
                {
                  id: "live-app",
                  name: "Live",
                  version,
                  frontend_revision: version,
                  plugin_type: "app",
                  frontend_entry: "index.js",
                },
              ]
            : [],
        );
      }
      if (url.includes("/bundled/status"))
        return Response.json({ state: "ready", loaded_count: 1 });
      return new Response("export default true");
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    delete (globalThis as TestGlobal).__registerAutomaticApp;
  });

  it("mounts the shell with both bundled navigation routes before a slow unrelated app", async () => {
    vi.useRealTimers();
    await loadHostUiDependencies();
    vi.stubGlobal("crypto", webcrypto);
    const originalUrl = window.location.href;
    window.history.replaceState({}, "", "/?desktop=1");
    installHostExternals();
    const firstRender = vi.fn();
    function Shell() {
      const { pluginRoutes } = usePlugins();
      firstRender(pluginRoutes.map((route) => route.path));
      return <main>Console</main>;
    }
    // jsdom lacks importable blob URLs. Execute the two distribution scripts
    // at the same import boundary the WebView uses.
    const scripts: Blob[] = [];
    vi.stubGlobal(
      "__runStartupBundle",
      (index: number, entryUrl: string) =>
        new Promise<void>((done, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(reader.error);
          reader.onload = () => {
            try {
              // jsdom reads the production blob as text. Supply its module
              // identity to the generated scope prelude, just as import()
              // does in a WebView, without modifying the bundle itself.
              new Function(
                "entryUrl",
                String(reader.result).replace("import.meta.url", "entryUrl"),
              )(entryUrl);
              done();
            } catch (error) {
              reject(error);
            }
          };
          reader.readAsText(scripts[index]);
        }),
    );
    let finishOther!: (response: Response) => void;
    const other = new Promise<Response>((done) => {
      finishOther = done;
    });
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/frontend_plugin") && !url.includes("/files/"))
        return Response.json(
          ["other", "ugsci", "flowforge"].map((id) => ({
            id,
            name: id,
            status: id === "other" ? "active" : "starting",
            frontend_entry:
              id === "other"
                ? "ui/dist/index.js"
                : "ui/dist/index.js?bundled=1",
          })),
        );
      if (url.includes("/ugsci/genui/config"))
        return Response.json({ enabled: true });
      if (url.endsWith("/agents/backends"))
        return Response.json({ backends: [] });
      if (url.endsWith("/bundled/status"))
        return Response.json({ state: "ready", loaded_count: 3 });
      const id = url.split("/frontend_plugin/")[1]?.split("/")[0];
      if (id === "other") return other;
      return new Response(
        readFileSync(
          resolve("..", "plugins", "bundle", id, "ui/dist/index.js"),
          "utf8",
        ),
      );
    });
    URL.createObjectURL = vi.fn((blob: Blob) => {
      const index = scripts.push(blob) - 1;
      return `data:text/javascript,await globalThis.__runStartupBundle(${index}, import.meta.url)`;
    });
    try {
      render(
        <PluginProvider startupFallback={<span>Starting</span>}>
          <Shell />
        </PluginProvider>,
      );
      expect(await screen.findByText("Console")).toBeVisible();
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/ugsci/files/ui/dist/index.js?bundled=1&v="),
        expect.anything(),
      );
      expect(firstRender.mock.calls[0][0]).toEqual(
        expect.arrayContaining([
          "/ugsci-experts",
          "/flowforge",
          "/ugsci-settings",
          "/oilgas-visualization",
        ]),
      );
      expect(
        menuRegistry.snapshot().filter((item) => item.id === "ugsci.experts"),
      ).toHaveLength(1);
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/other/files/"),
        expect.anything(),
      );
    } finally {
      finishOther(new Response(""));
      await act(async () => {});
      window.history.replaceState({}, "", originalUrl);
      sessionStorage.removeItem("qpDesktop");
      vi.unstubAllGlobals();
      Reflect.deleteProperty(window, "__ugsciVisualizationFrontendRegistered");
      Reflect.deleteProperty(window, "QwenPaw");
    }
  }, 15_000);

  it("releases the shell when the startup manifest stalls", async () => {
    let finish!: (response: Response) => void;
    const manifest = new Promise<Response>((done) => {
      finish = done;
    });
    vi.mocked(fetch).mockImplementation(async (input) =>
      new URL(String(input), window.location.origin).pathname.endsWith(
        "/frontend_plugin",
      )
        ? manifest
        : Response.json({ state: "ready" }),
    );
    render(
      <PluginProvider startupFallback={<span>Starting</span>}>
        <main>Console</main>
      </PluginProvider>,
    );
    expect(screen.getByText("Starting")).toBeVisible();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1800);
    });
    expect(screen.getByText("Console")).toBeVisible();
    finish(Response.json([]));
    await act(async () => {});
  });

  it("loads background app updates through the mounted provider without restarting the page", async () => {
    render(
      <PluginProvider>
        <ActiveApplication />
      </PluginProvider>,
    );
    await vi.waitFor(() =>
      expect(screen.getByText("应用版本 1.0.0")).toBeInTheDocument(),
    );
    version = "2.0.0";
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    await vi.waitFor(() =>
      expect(screen.getByText("应用版本 2.0.0")).toBeInTheDocument(),
    );
    expect(routeRegistry.snapshot()).toHaveLength(1);
    expect(menuRegistry.snapshot()).toHaveLength(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(executions).toEqual(["1.0.0", "2.0.0"]);
  });

  it("keeps the current app during network failure and synchronizes after reconnect", async () => {
    render(
      <PluginProvider>
        <ActiveApplication />
      </PluginProvider>,
    );
    await vi.waitFor(() =>
      expect(screen.getByText("应用版本 1.0.0")).toBeInTheDocument(),
    );
    online = false;
    version = "2.0.0";
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(screen.getByText("应用版本 1.0.0")).toBeInTheDocument();
    online = true;
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    await vi.waitFor(() =>
      expect(screen.getByText("应用版本 2.0.0")).toBeInTheDocument(),
    );
    enabled = false;
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    await vi.waitFor(() =>
      expect(screen.getByText("应用未加载")).toBeInTheDocument(),
    );
    expect(routeRegistry.snapshot()).toHaveLength(0);
    expect(menuRegistry.snapshot()).toHaveLength(0);
  });

  it("waits for initial readiness and releases polling on unmount", async () => {
    const { rerender, unmount } = renderHook(
      ({ ready }) => usePluginUpdateSync(ready),
      { initialProps: { ready: false } },
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(fetch).not.toHaveBeenCalled();
    rerender({ ready: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    await vi.waitFor(() => expect(executions).toEqual(["1.0.0"]));
    unmount();
    vi.mocked(fetch).mockClear();
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
