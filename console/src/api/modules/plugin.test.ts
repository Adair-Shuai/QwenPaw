import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Modal } from "antd";

vi.mock("antd", () => ({ Modal: { confirm: vi.fn() } }));

const hoisted = vi.hoisted(() => ({
  queueComponentUpdate: vi.fn(),
}));

vi.mock("../config", () => ({
  getApiUrl: vi.fn((p: string) => "http://test" + p),
}));
vi.mock("../authHeaders", () => ({
  buildAuthHeaders: vi.fn(() => ({})),
}));
vi.mock("./components", () => ({
  componentsApi: { queueComponentUpdate: hoisted.queueComponentUpdate },
}));

import {
  fetchPlugins,
  fetchPluginCatalog,
  fetchUGSciPluginCatalog,
  fetchQwenPawPluginCatalog,
  installPlugin,
  replaceInstalledPlugin,
  upgradeInstalledUGSciPlugin,
  uploadPlugin,
  uninstallPlugin,
  fetchPluginStatus,
  setPluginEnabled,
  repairPluginDependencies,
} from "./plugin";
import { getApiUrl } from "../config";
import { buildAuthHeaders } from "../authHeaders";
import { ApiError } from "../request";
import { subscribeToPluginChanges } from "../../utils/pluginChangeEvents";

interface MockResponseOptions {
  ok: boolean;
  status: number;
  json?: unknown;
  text?: string;
}

function mockResponse({ status, json, text }: MockResponseOptions): Response {
  const body =
    status === 204
      ? null
      : json === undefined
      ? text ?? ""
      : JSON.stringify(json);
  return new Response(body, {
    status,
    headers:
      json === undefined ? undefined : { "Content-Type": "application/json" },
  });
}

describe("plugin module", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("keeps the failed channel dependency separate from installation instructions", async () => {
    const conflict = {
      name: "lark-oapi",
      versions: ["1.7.2", "1.7.3"],
      cause: "requirements",
    };
    global.fetch = vi.fn().mockResolvedValueOnce(
      mockResponse({
        ok: false,
        status: 409,
        json: {
          detail: {
            code: "DEPENDENCY_ENVIRONMENT_AMBIGUOUS",
            message: "DEPENDENCY_ENVIRONMENT_AMBIGUOUS",
            dependency_conflict: conflict,
            instructions: ["Verify dependencies"],
          },
        },
      }),
    );
    await expect(installPlugin("bundled:feishu")).rejects.toMatchObject({
      code: "DEPENDENCY_ENVIRONMENT_AMBIGUOUS",
      dependencyConflict: conflict,
      instructions: ["Verify dependencies"],
    });
  });

  it("confirmed interruption preserves force and source on install retry", async () => {
    const installed = { id: "plug", loaded: true };
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        mockResponse({
          ok: false,
          status: 409,
          json: { detail: { code: "plugin_busy", can_interrupt: true } },
        }),
      )
      .mockResolvedValueOnce(
        mockResponse({ ok: true, status: 200, json: installed }),
      );
    const pending = installPlugin("/plugin.zip", { force: true });
    await vi.waitFor(() => expect(Modal.confirm).toHaveBeenCalledOnce());
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.mocked(Modal.confirm).mock.calls[0][0].onOk?.();
    expect(await pending).toEqual(installed);
    const bodies = vi
      .mocked(fetch)
      .mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(bodies).toEqual([
      { source: "/plugin.zip", force: true },
      { source: "/plugin.zip", force: true, interrupt_tasks: true },
    ]);
  });

  it.each([
    ["install", () => installPlugin("/local/path")],
    ["upload", () => uploadPlugin(new File(["zip"], "p.zip"))],
  ])(
    "%s marks the local installed notice as already reloaded",
    async (_, run) => {
      global.fetch = vi.fn().mockResolvedValue(
        mockResponse({
          ok: true,
          status: 200,
          json: { id: "p1", name: "Plugin One" },
        }),
      );
      const changed = vi.fn();
      const unsubscribe = subscribeToPluginChanges(changed);
      try {
        await run();
      } finally {
        unsubscribe();
      }

      expect(changed).toHaveBeenCalledWith({
        pluginId: "p1",
        reason: "installed",
        localReloadHandled: true,
      });
    },
  );

  it("fetchPlugins returns parsed list on success", async () => {
    const plugins = [{ id: "p1", name: "Plugin One" }];
    global.fetch = vi
      .fn()
      .mockResolvedValue(
        mockResponse({ ok: true, status: 200, json: plugins }),
      );

    const result = await fetchPlugins();

    expect(result).toEqual(plugins);
    expect(fetch).toHaveBeenCalledWith("http://test/plugins", {
      headers: {},
    });
  });

  it("fetchPlugins returns empty array on failure and does not throw", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    global.fetch = vi
      .fn()
      .mockResolvedValue(mockResponse({ ok: false, status: 500, json: {} }));

    const result = await fetchPlugins();

    expect(result).toEqual([]);
    expect(warnSpy).toHaveBeenCalledWith(
      "[plugin] Failed to fetch plugin list:",
      500,
    );
  });

  it("fetchPluginCatalog returns parsed catalog on success", async () => {
    const catalog = { updated_at: null, plugins: [] };
    global.fetch = vi
      .fn()
      .mockResolvedValue(
        mockResponse({ ok: true, status: 200, json: catalog }),
      );

    const result = await fetchPluginCatalog();

    expect(result).toEqual(catalog);
    expect(getApiUrl).toHaveBeenCalledWith("/plugins/catalog");
  });

  it("fetchPluginCatalog throws with body.detail on failure", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      mockResponse({
        ok: false,
        status: 502,
        json: { detail: "Upstream down" },
      }),
    );

    await expect(fetchPluginCatalog()).rejects.toThrow("Upstream down");
  });

  it("fetchUGSciPluginCatalog keeps channel or UGSci-author rows", async () => {
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).endsWith("/plugins/catalog")) {
        return mockResponse({
          ok: true,
          status: 200,
          json: {
            updated_at: null,
            plugins: [
              {
                plugin_id: "ulit",
                version: "1.0.0",
                channel: "ugsci",
                author: "QwenPaw Team",
              },
              {
                plugin_id: "ugsci",
                version: "2.0.0",
                author: "UGSci Team",
              },
              {
                plugin_id: "other",
                version: "1.0.0",
                author: "Someone Else",
              },
              {
                plugin_id: "community-app",
                version: "1.0.0",
                channel: "community",
                author: "UGSci Team",
              },
            ],
          },
        });
      }
      return mockResponse({ ok: true, status: 200, json: [] });
    });

    const result = await fetchUGSciPluginCatalog();
    expect(result.plugins.map((entry) => entry.plugin_id)).toEqual([
      "ulit",
      "ugsci",
    ]);
  });

  it("fetchPluginCatalog throws fallback message when body has no detail", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValue(mockResponse({ ok: false, status: 503, json: {} }));

    await expect(fetchPluginCatalog()).rejects.toThrow(
      "Failed to load plugin catalog (503)",
    );
  });

  it.each([
    ["2.9.99", "2.0.0", 1],
    ["3.0.0", "2.0.0", 0],
    ["3.0.0b1", "2.0.0", 0],
    ["2.3.0b1", "2.3.0", 1],
    ["2.3.0b1", "2.3.0b2", 0],
    ["2.3.0a1", "2.3.0-alpha.2", 0],
    [" v2.3.0-alpha.3 ", "2.3.0a2", 1],
    ["2.3.0b2", "2.3.0b2", 1],
    ["2.3.0b3", "2.3.0-beta.2", 1],
    ["2.3.0rc1", "2.3.0b2", 1],
    ["2.3.0rc1", "2.3.0rc2", 0],
    ["2.3.0", "2.3.0b2", 1],
  ])(
    "catalog compatibility uses an exclusive 3.0 upper bound for %s",
    async (host, min, count) => {
      global.fetch = vi.fn().mockImplementation(async (url: string) => {
        const path = new URL(String(url)).pathname;
        let json: unknown;
        if (path === "/plugins") json = [];
        else if (path === "/version") json = { version: host };
        else if (path === "/metadata/index.json")
          json = {
            products: {
              plugins: { index_url: "/metadata/plugins/index.json" },
            },
          };
        else
          json = {
            files: {
              probe: {
                plugin_id: "probe",
                id: "probe-1.0.0",
                version: "1.0.0",
                name: "Probe",
                url: "/files/plugins/probe.zip",
                qwenpaw_version: { min, max: "3.0.0" },
              },
            },
          };
        return mockResponse({ ok: true, status: 200, json });
      });
      expect((await fetchQwenPawPluginCatalog()).plugins).toHaveLength(count);
    },
  );

  it("installPlugin posts JSON with force defaulting to false", async () => {
    const res = { id: "p1", name: "n", message: "ok" };
    global.fetch = vi
      .fn()
      .mockResolvedValue(mockResponse({ ok: true, status: 200, json: res }));

    const result = await installPlugin("/local/path");

    expect(result).toEqual(res);
    expect(fetch).toHaveBeenCalledWith("http://test/plugins/install", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "/local/path", force: false }),
    });
  });

  it("installPlugin forwards force when provided and throws detail on failure", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      mockResponse({
        ok: false,
        status: 400,
        json: { detail: "Already installed" },
      }),
    );

    await expect(installPlugin("http://x/y", { force: true })).rejects.toThrow(
      "Already installed",
    );
    const [, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(init.body as string)).toEqual({
      source: "http://x/y",
      force: true,
    });
  });

  it("replaceInstalledPlugin uses the authenticated backend route", async () => {
    const onChanged = vi.fn();
    const unsubscribe = subscribeToPluginChanges(onChanged);
    const res = {
      id: "p1",
      name: "Plugin One",
      version: "2.0.0",
      restart_required: true,
    };
    global.fetch = vi
      .fn()
      .mockResolvedValue(mockResponse({ ok: true, status: 200, json: res }));

    await expect(
      replaceInstalledPlugin({
        source: "https://download.qwenpaw.agentscope.io/p1.zip",
        pluginId: "p1",
        version: "2.0.0",
        sha256: "a".repeat(64),
      }),
    ).resolves.toEqual(res);
    expect(onChanged).toHaveBeenCalledTimes(1);
    unsubscribe();

    expect(fetch).toHaveBeenCalledWith("http://test/plugins/replace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "https://download.qwenpaw.agentscope.io/p1.zip",
        plugin_id: "p1",
        version: "2.0.0",
        sha256: "a".repeat(64),
      }),
    });
  });

  it.each([
    [
      "message",
      { message: "Finish the active run", errors: ["Cleanup pending"] },
      "Finish the active run; Cleanup pending",
    ],
    [
      "validation",
      [{ loc: ["body", "version"], msg: "Invalid version" }],
      "version: Invalid version",
    ],
    ["string", "Upgrade denied", "Upgrade denied"],
    ["fallback", {}, "Plugin upgrade failed (409)"],
  ])(
    "replaceInstalledPlugin displays %s errors",
    async (_, detail, expected) => {
      global.fetch = vi
        .fn()
        .mockResolvedValue(
          mockResponse({ ok: false, status: 409, json: { detail } }),
        );
      await expect(
        replaceInstalledPlugin({
          pluginId: "p1",
          source: "https://download.qwenpaw.agentscope.io/p1.zip",
        }),
      ).rejects.toThrow(expected);
      expect(Modal.confirm).not.toHaveBeenCalled();
    },
  );

  it.each([true, false])(
    "replaceInstalledPlugin interrupts only after confirmation: %s",
    async (confirmed) => {
      const busy = {
        code: "plugin_busy",
        can_interrupt: true,
        message: "Active plugin invocation",
      };
      const updated = { id: "p1", version: "2.0.0", restart_required: true };
      global.fetch = vi
        .fn()
        .mockResolvedValueOnce(
          mockResponse({ ok: false, status: 409, json: { detail: busy } }),
        )
        .mockResolvedValueOnce(
          mockResponse({ ok: true, status: 200, json: updated }),
        );
      const onChanged = vi.fn();
      const unsubscribe = subscribeToPluginChanges(onChanged);
      const options = {
        pluginId: "p1",
        source: "https://download.qwenpaw.agentscope.io/p1.zip",
        version: "2.0.0",
        sha256: "a".repeat(64),
      };
      const pending = replaceInstalledPlugin(options);
      // Attach a rejection handler before a cancellation can settle the request.
      const outcome = pending.then(
        (value) => value,
        (error: Error) => error,
      );
      await vi.waitFor(() => expect(Modal.confirm).toHaveBeenCalledOnce());
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(onChanged).not.toHaveBeenCalled();
      const dialog = vi.mocked(Modal.confirm).mock.calls[0][0];
      if (confirmed) await dialog.onOk?.();
      else dialog.onCancel?.();
      const result = await outcome;
      expect(fetch).toHaveBeenCalledTimes(confirmed ? 2 : 1);
      if (confirmed) {
        expect(result).toEqual(updated);
        const requests = vi.mocked(fetch).mock.calls;
        const first = JSON.parse(String(requests[0][1]?.body));
        const retry = JSON.parse(String(requests[1][1]?.body));
        expect(first).toEqual({
          source: options.source,
          plugin_id: "p1",
          version: options.version,
          sha256: options.sha256,
        });
        expect(retry).toEqual({ ...first, interrupt_tasks: true });
        expect(onChanged).toHaveBeenCalledOnce();
      } else {
        expect(result).toBeInstanceOf(Error);
        expect((result as Error).message).toBe(busy.message);
        expect(onChanged).not.toHaveBeenCalled();
      }
      unsubscribe();
    },
  );

  it("upgradeInstalledUGSciPlugin prefers the signed component updater", async () => {
    hoisted.queueComponentUpdate.mockResolvedValue({
      component: "ugsci",
      queued: true,
    });
    global.fetch = vi.fn();

    await expect(
      upgradeInstalledUGSciPlugin({
        plugin_id: "ugsci",
        version: "2.0.0",
        install_url: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
        upgrade_available: true,
      }),
    ).resolves.toEqual({ method: "queued" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("upgradeInstalledUGSciPlugin falls back to verified replace when not managed", async () => {
    hoisted.queueComponentUpdate.mockRejectedValue(
      new ApiError("component ugsci is not managed", 409),
    );
    global.fetch = vi.fn().mockResolvedValue(
      mockResponse({
        ok: true,
        status: 200,
        json: {
          id: "ugsci",
          name: "UGSci",
          version: "2.0.0",
          restart_required: false,
          loaded: true,
        },
      }),
    );

    await expect(
      upgradeInstalledUGSciPlugin({
        plugin_id: "ugsci",
        version: "2.0.0",
        install_url: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
        sha256: "b".repeat(64),
        upgrade_available: true,
      }),
    ).resolves.toEqual({
      method: "replaced",
      version: "2.0.0",
      loaded: true,
      restart_required: false,
    });

    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe("http://test/plugins/replace");
    expect(JSON.parse(init.body as string)).toEqual({
      source: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
      plugin_id: "ugsci",
      version: "2.0.0",
      sha256: "b".repeat(64),
      defer_if_needed: true,
    });
  });

  it("upgradeInstalledUGSciPlugin reports up-to-date without a catalog upgrade", async () => {
    hoisted.queueComponentUpdate.mockResolvedValue({
      component: "ugsci",
      queued: false,
      reason: "up-to-date",
    });
    global.fetch = vi.fn();

    await expect(
      upgradeInstalledUGSciPlugin({
        plugin_id: "ugsci",
        version: "1.0.0",
        install_url: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
        upgrade_available: false,
      }),
    ).resolves.toEqual({ method: "up-to-date" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("upgradeInstalledUGSciPlugin does not replace when signed path is up-to-date", async () => {
    hoisted.queueComponentUpdate.mockResolvedValue({
      component: "ugsci",
      queued: false,
      reason: "up-to-date",
    });
    global.fetch = vi.fn();

    await expect(
      upgradeInstalledUGSciPlugin({
        plugin_id: "ugsci",
        version: "2.0.0",
        install_url: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
        sha256: "b".repeat(64),
        upgrade_available: true,
      }),
    ).resolves.toEqual({ method: "up-to-date" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("upgradeInstalledUGSciPlugin does not fall back on queue 502", async () => {
    hoisted.queueComponentUpdate.mockRejectedValue(
      new ApiError("Component update queue failed", 502),
    );
    global.fetch = vi.fn();

    await expect(
      upgradeInstalledUGSciPlugin({
        plugin_id: "ugsci",
        version: "2.0.0",
        install_url: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
        sha256: "b".repeat(64),
        upgrade_available: true,
      }),
    ).rejects.toMatchObject({ status: 502 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("upgradeInstalledUGSciPlugin falls back on structured not_managed reason", async () => {
    hoisted.queueComponentUpdate.mockRejectedValue(
      new ApiError("component unavailable", 409, "not_managed"),
    );
    global.fetch = vi.fn().mockResolvedValue(
      mockResponse({
        ok: true,
        status: 200,
        json: {
          id: "ugsci",
          name: "UGSci",
          version: "2.0.0",
          restart_required: false,
          loaded: true,
        },
      }),
    );

    await expect(
      upgradeInstalledUGSciPlugin({
        plugin_id: "ugsci",
        version: "2.0.0",
        install_url: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
        sha256: "b".repeat(64),
        upgrade_available: true,
      }),
    ).resolves.toEqual({
      method: "replaced",
      version: "2.0.0",
      loaded: true,
      restart_required: false,
    });
  });

  it("upgradeInstalledUGSciPlugin maps core_below_minimum to core-update-required", async () => {
    hoisted.queueComponentUpdate.mockRejectedValue(
      new ApiError(
        "core version is below component minimum; install the desktop update first",
        409,
        "core_below_minimum",
      ),
    );
    global.fetch = vi.fn();

    await expect(
      upgradeInstalledUGSciPlugin({
        plugin_id: "ugsci",
        version: "2.0.0",
        install_url: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
        sha256: "a".repeat(64),
        upgrade_available: true,
      }),
    ).resolves.toEqual({ method: "core-update-required" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("upgradeInstalledUGSciPlugin detects legacy core-minimum messages without reason", async () => {
    hoisted.queueComponentUpdate.mockRejectedValue(
      new ApiError(
        "Component update check failed: core version is below component minimum",
        409,
      ),
    );
    global.fetch = vi.fn();

    await expect(
      upgradeInstalledUGSciPlugin({
        plugin_id: "ugsci",
        version: "2.0.0",
        install_url: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
        sha256: "a".repeat(64),
        upgrade_available: true,
      }),
    ).resolves.toEqual({ method: "core-update-required" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("upgradeInstalledUGSciPlugin does not fall back on other 409 reasons", async () => {
    hoisted.queueComponentUpdate.mockRejectedValue(
      new ApiError("component updates are not configured", 409, "conflict"),
    );
    global.fetch = vi.fn();

    await expect(
      upgradeInstalledUGSciPlugin({
        plugin_id: "ugsci",
        version: "2.0.0",
        install_url: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
        sha256: "b".repeat(64),
        upgrade_available: true,
      }),
    ).rejects.toMatchObject({ status: 409, reason: "conflict" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("upgradeInstalledUGSciPlugin requires sha256 on replace fallback", async () => {
    hoisted.queueComponentUpdate.mockRejectedValue(
      new ApiError("component ugsci is not managed", 409, "not_managed"),
    );
    global.fetch = vi.fn();

    await expect(
      upgradeInstalledUGSciPlugin({
        plugin_id: "ugsci",
        version: "2.0.0",
        install_url: "https://ugsci-download.oss-cn-beijing.aliyuncs.com/x.zip",
        upgrade_available: true,
      }),
    ).rejects.toThrow("missing a SHA-256 digest");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uploadPlugin posts FormData and returns json on success", async () => {
    const res = { id: "p1", name: "n" };
    global.fetch = vi
      .fn()
      .mockResolvedValue(mockResponse({ ok: true, status: 200, json: res }));

    const file = new File(["zip"], "p.zip", { type: "application/zip" });
    const result = await uploadPlugin(file);

    expect(result).toEqual(res);
    expect(buildAuthHeaders).toHaveBeenCalled();
    const [url, init] = (fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe("http://test/plugins/upload?force=true");
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get("file")).toBe(file);
  });

  it("uploadPlugin interrupts a busy replacement only after explicit confirmation", async () => {
    const installed = { id: "p1", loaded: true };
    const file = new File(["zip"], "p.zip", { type: "application/zip" });
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        mockResponse({
          ok: false,
          status: 409,
          json: { detail: { code: "plugin_busy", can_interrupt: true } },
        }),
      )
      .mockResolvedValueOnce(
        mockResponse({ ok: true, status: 200, json: installed }),
      );

    const pending = uploadPlugin(file);
    await vi.waitFor(() => expect(Modal.confirm).toHaveBeenCalledOnce());
    expect(fetch).toHaveBeenCalledTimes(1);
    const [firstUrl, firstInit] = vi.mocked(fetch).mock.calls[0];
    expect(firstUrl).toBe("http://test/plugins/upload?force=true");
    expect(firstInit?.body).toBeInstanceOf(FormData);
    expect((firstInit?.body as FormData).get("file")).toBe(file);

    await vi.mocked(Modal.confirm).mock.calls[0][0].onOk?.();
    expect(await pending).toEqual(installed);
    expect(fetch).toHaveBeenCalledTimes(2);
    const [retryUrl, retryInit] = vi.mocked(fetch).mock.calls[1];
    expect(retryUrl).toBe(
      "http://test/plugins/upload?force=true&interrupt_tasks=true",
    );
    expect(retryInit?.body).toBeInstanceOf(FormData);
    expect((retryInit?.body as FormData).get("file")).toBe(file);
  });

  it("uninstallPlugin resolves void on success and DELETEs by id", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValue(mockResponse({ ok: true, status: 204, json: null }));

    await expect(uninstallPlugin("p1")).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith("http://test/plugins/p1", {
      method: "DELETE",
      headers: {},
    });
  });

  it("enables or explicitly repairs a plugin and announces each change", async () => {
    const enabled = { id: "harness/codex", enabled: true, loaded: true };
    const repaired = {
      id: "harness/codex",
      status: "active",
      enabled: true,
      diagnostics: [],
    };
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        mockResponse({ ok: true, status: 200, json: enabled }),
      )
      .mockResolvedValueOnce(
        mockResponse({ ok: true, status: 200, json: repaired }),
      );
    const changed = vi.fn();
    const unsubscribe = subscribeToPluginChanges(changed);
    try {
      await expect(setPluginEnabled("harness/codex", true)).resolves.toEqual(
        enabled,
      );
      await expect(repairPluginDependencies("harness/codex")).resolves.toEqual(
        repaired,
      );
    } finally {
      unsubscribe();
    }
    expect(fetch).toHaveBeenCalledWith(
      "http://test/plugins/harness%2Fcodex/enabled",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ enabled: true }),
      }),
    );
    expect(fetch).toHaveBeenCalledWith(
      "http://test/plugins/harness%2Fcodex/repair-dependencies",
      expect.objectContaining({ method: "POST" }),
    );
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("uninstallPlugin throws fallback message on failure", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValue(mockResponse({ ok: false, status: 500, json: {} }));

    await expect(uninstallPlugin("p1")).rejects.toThrow(
      "Uninstall failed (500)",
    );
  });

  it("uninstallPlugin displays the memory conflict without repeating its cause", async () => {
    const cause = "memory backend is in use by Agent 'default'";
    const message = `Plugin 'powercontext-memory': ${cause}`;
    global.fetch = vi.fn().mockResolvedValue(
      mockResponse({
        ok: false,
        status: 409,
        json: {
          detail: {
            id: "powercontext-memory",
            loaded: true,
            clean: false,
            quiescent: false,
            needs_restart: true,
            message,
            errors: [cause],
          },
        },
      }),
    );

    await expect(uninstallPlugin("powercontext-memory")).rejects.toThrow(
      new Error(message),
    );
  });

  it.each([
    ["string detail", "Permission denied", ["Permission denied"]],
    ["message only", { message: "Still in use" }, ["Still in use"]],
    ["errors only", { errors: ["Save failed"] }, ["Save failed"]],
    [
      "message and distinct errors",
      { message: "Cleanup incomplete", errors: ["Save failed", "Stop failed"] },
      ["Cleanup incomplete", "Save failed", "Stop failed"],
    ],
    [
      "validation errors",
      [{ loc: ["body", "source"], msg: "Field required", type: "missing" }],
      ["Field required"],
    ],
    [
      "unusable detail",
      { message: null, errors: [null, {}] },
      ["Uninstall failed (409)"],
    ],
  ])("uninstallPlugin displays %s", async (_, detail, messages) => {
    global.fetch = vi
      .fn()
      .mockResolvedValue(
        mockResponse({ ok: false, status: 409, json: { detail } }),
      );

    const error = await uninstallPlugin("p1").catch(
      (failure: Error) => failure,
    );

    expect(error).toBeInstanceOf(Error);
    for (const message of messages) {
      expect((error as Error).message).toContain(message);
    }
    expect((error as Error).message).not.toContain("[object Object]");
  });

  it("uninstallPlugin keeps its fallback when the error body is not JSON", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError("Invalid JSON");
      },
    });

    await expect(uninstallPlugin("p1")).rejects.toThrow(
      "Uninstall failed (502)",
    );
  });

  it.each([
    ["catalog", () => fetchPluginCatalog()],
    ["install", () => installPlugin("/local/path")],
    ["upload", () => uploadPlugin(new File(["zip"], "p.zip"))],
    ["status", () => fetchPluginStatus("p1")],
  ])("%s displays structured plugin failures", async (_, request) => {
    global.fetch = vi.fn().mockResolvedValue(
      mockResponse({
        ok: false,
        status: 409,
        json: { detail: { message: "Plugin operation failed" } },
      }),
    );

    await expect(request()).rejects.toThrow("Plugin operation failed");
  });

  it("fetchPluginStatus throws Status fetch failed on non-ok", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValue(mockResponse({ ok: false, status: 404, json: {} }));

    await expect(fetchPluginStatus("missing")).rejects.toThrow(
      "Status fetch failed (404)",
    );
    expect(getApiUrl).toHaveBeenCalledWith("/plugins/missing/status");
  });
});

describe("dependency upgrade protocol", () => {
  const operation = {
    id: "op-review-1",
    plugin_id: "matrix",
    status: "needs_confirmation",
    changes: [
      {
        name: "markdown-it-py",
        current_version: "2.2.0",
        target_version: "3.0.0",
      },
    ],
    affected_instances: [],
    requires_restart: false,
    message: "Review the shared package change",
    error: null,
    retryable: true,
  };

  it.each([
    ["path install", () => installPlugin("/retained/matrix")],
    ["ZIP upload", () => uploadPlugin(new File(["zip"], "matrix.zip"))],
    ["dependency repair", () => repairPluginDependencies("matrix")],
  ])(
    "%s retains machine-readable confirmation and the exact candidate",
    async (_, request) => {
      global.fetch = vi.fn().mockResolvedValue(
        mockResponse({
          ok: false,
          status: 409,
          json: {
            detail: {
              code: "DEPENDENCY_UPGRADE_REQUIRED",
              message: "Review before upgrading",
              operation,
            },
          },
        }),
      );

      const failure = await request().catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(Error);
      expect(failure).toMatchObject({
        status: 409,
        code: "DEPENDENCY_UPGRADE_REQUIRED",
        operation,
        message: "Review before upgrading",
      });
    },
  );
});

describe("dependency upgrade operation transport", () => {
  beforeEach(() => {
    vi.mocked(buildAuthHeaders).mockReturnValue({
      Authorization: "Bearer fixture",
      "X-Agent-Id": "workspace-a",
    });
  });

  it.each([
    ["fetchDependencyUpgrade", "GET", ""],
    ["applyDependencyUpgrade", "POST", "/apply"],
    ["cancelDependencyUpgrade", "DELETE", ""],
  ] as const)(
    "%s addresses only the retained operation with current authentication",
    async (method, verb, suffix) => {
      const operation = {
        id: "a/b ?",
        status: "applying",
        plugin_id: "matrix",
      };
      global.fetch = vi
        .fn()
        .mockResolvedValue(
          mockResponse({ ok: true, status: 200, json: operation }),
        );
      const api = await import("./plugin");
      await expect(api[method]("a/b ?")).resolves.toEqual(operation);
      expect(fetch).toHaveBeenCalledWith(
        `http://test/plugins/dependency-upgrades/a%2Fb%20%3F${suffix}`,
        {
          method: verb,
          headers: {
            Authorization: "Bearer fixture",
            "X-Agent-Id": "workspace-a",
          },
        },
      );
    },
  );

  it("keeps a status refusal actionable without losing its code", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      mockResponse({
        ok: false,
        status: 409,
        json: {
          detail: {
            code: "DEPENDENCY_PLAN_STALE",
            message: "Environment changed",
            instructions: ["Prepare a fresh plan"],
          },
        },
      }),
    );
    const api = await import("./plugin");
    const failure = await api
      .fetchDependencyUpgrade("op")
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({
      status: 409,
      code: "DEPENDENCY_PLAN_STALE",
      instructions: ["Prepare a fresh plan"],
    });
    expect((failure as Error).message).toContain("Environment changed");
    expect((failure as Error).message).toContain("Prepare a fresh plan");
  });

  it("keeps signed update queuing compatible with older backends", async () => {
    const { componentsApi } = await vi.importActual<
      typeof import("./components")
    >("./components");
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        mockResponse({ ok: false, status: 404, json: { detail: "Not found" } }),
      )
      .mockResolvedValueOnce(
        mockResponse({
          ok: true,
          status: 200,
          json: { component: "ugsci", queued: true, restart_required: true },
        }),
      );
    await expect(
      componentsApi.queueComponentUpdate("ugsci", true),
    ).resolves.toEqual({
      component: "ugsci",
      queued: true,
      restart_required: true,
    });
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
      "http://test/components/ugsci/update",
      "http://test/components/ugsci/install",
    ]);
  });

  it.each([409, 500])(
    "preserves signed update endpoint errors (%s)",
    async (status) => {
      const { componentsApi } = await vi.importActual<
        typeof import("./components")
      >("./components");
      global.fetch = vi.fn().mockResolvedValue(
        mockResponse({
          ok: false,
          status,
          json: { detail: "Update rejected" },
        }),
      );
      await expect(
        componentsApi.queueComponentUpdate("ugsci", true),
      ).rejects.toMatchObject({ status });
      expect(fetch).toHaveBeenCalledTimes(1);
    },
  );

  it("preserves a signed shared-dependency operation for the existing confirmation flow", async () => {
    const operation = {
      id: "d".repeat(32),
      plugin_id: "ugsci",
      status: "needs_confirmation",
      message: "Review shared dependencies",
      changes: [],
      affected_instances: [],
      requires_restart: true,
    };
    hoisted.queueComponentUpdate.mockResolvedValue({
      queued: false,
      dependency_operation: operation,
    });
    await expect(
      upgradeInstalledUGSciPlugin({ plugin_id: "ugsci", version: "2.0.0" }),
    ).rejects.toMatchObject({ code: "DEPENDENCY_UPGRADE_REQUIRED", operation });
  });
});
