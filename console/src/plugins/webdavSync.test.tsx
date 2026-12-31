import fs from "node:fs";
import path from "node:path";
import React from "react";
import * as antd from "antd";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsCenter from "@/pages/SettingsCenter";
import { renderWithProviders } from "@/test/common_setup";
import i18n, { i18nReady } from "@/i18n";
import { useRoutes } from "./registry/hooks";
import { menuRegistry, routeRegistry } from "./registry/store";
import { settingsSearchRegistry } from "./settingsSearch";

vi.mock("@/plugins/PluginContext", () => ({
  usePlugins: () => ({ loading: false }),
}));

function SettingsRoute() {
  const Page = useRoutes().find(
    (route) => route.id === "core.settings-center",
  )!.Component;
  return <Page />;
}

function load(id: string) {
  act(() => {
    const file = path.resolve(
      process.cwd(),
      "../plugins/bundle",
      id,
      "ui/dist/index.js",
    );
    new Function(fs.readFileSync(file, "utf8"))();
  });
}

function mount(withUgsci = true) {
  load("webdav_sync");
  if (withUgsci) load("ugsci");
  renderWithProviders(<SettingsRoute />, {
    initialEntries: ["/settings/ugsci"],
  });
}

function defaults() {
  return {
    config: {
      url: "https://dav.jianguoyun.com/dav/",
      folder: "QwenPaw",
      username: "",
      agent_ids: [] as string[],
      scopes: ["memory"],
      interval_minutes: 0,
      has_password: false,
      has_passphrase: false,
      revision: "",
    },
    agents: [
      { id: "lab", name: "地质专家" },
      { id: "office", name: "秘书" },
    ],
    running: false,
    last: null,
  };
}

const conflict = {
  agent_id: "lab",
  path: "MEMORY.md",
  action: "conflict",
  token: "conflict-id",
};
const failed = {
  agent_id: "office",
  path: "WebDAV/报告.pdf",
  action: "error",
  token: "error-id",
  detail: "文件正在使用，请关闭后重试。",
};
const report = {
  at: "2026-12-18T09:52:00Z",
  items: [conflict, failed],
  unchanged: 2,
};
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status });
const getBody = (init: RequestInit) => JSON.parse(String(init.body));

describe("WebDAV sync settings in the packaged extension", () => {
  let saved: ReturnType<typeof defaults>;
  let token: string;
  const request = vi.fn();
  const pick = (endpoint: string) =>
    request.mock.calls.filter(([url]) => url === "/webdav-sync/" + endpoint);

  function configure() {
    Object.assign(saved.config, {
      revision: "a",
      username: "user",
      has_password: true,
      has_passphrase: true,
      agent_ids: ["lab", "office"],
      scopes: ["memory", "files"],
    });
  }
  beforeEach(async () => {
    await i18nReady;
    await i18n.changeLanguage("zh");
    token = "account-1";
    saved = defaults();
    routeRegistry.__resetForTests();
    menuRegistry.__resetForTests();
    routeRegistry.addBuiltin([
      {
        id: "core.settings-center",
        path: "/settings/*",
        component: SettingsCenter,
      },
    ]);
    request
      .mockReset()
      .mockImplementation(async (url: string, init: RequestInit) => {
        if (url === "/ugsci/genui/config")
          return json({
            enabled: true,
            persisted_enabled: true,
            overridden: false,
            channels: [],
            allow_html: false,
            allow_actions: [],
          });
        if (url === "/webdav-sync/settings") {
          if (init.method === "PUT") {
            const {
              url,
              username,
              folder,
              agent_ids,
              scopes,
              interval_minutes,
            } = getBody(init);
            saved.config = {
              url,
              username,
              folder,
              agent_ids,
              scopes,
              interval_minutes,
              revision: "b",
              has_password: true,
              has_passphrase: true,
            };
          }
          return json(saved);
        }
        if (url === "/webdav-sync/disconnect") {
          saved = defaults();
          return json(saved);
        }
        if (url === "/webdav-sync/test") return json({ ok: true });
        if (url === "/webdav-sync/preview" || url === "/webdav-sync/sync")
          return json(report);
        if (url === "/webdav-sync/resolve") {
          const entry = getBody(init);
          return json({
            ...report,
            items: [{ ...entry, action: "upload" }],
            unchanged: 0,
          });
        }
        return json({}, 404);
      });
    Object.defineProperty(window, "QwenPaw", {
      configurable: true,
      value: {
        host: {
          React,
          antd,
          antdIcons: {},
          getApiUrl: (p: string) => "/api" + p,
          getApiToken: () => token,
          fetch: request,
          useLocation,
        },
        menu: menuRegistry,
        route: routeRegistry,
        settingsSearch: settingsSearchRegistry,
        sidebar: { registerSimpleModeItems: vi.fn() },
      },
    });
  });
  afterEach(() => {
    cleanup();
    settingsSearchRegistry.removeBySource("webdav_sync");
    routeRegistry.__resetForTests();
    menuRegistry.__resetForTests();
    Reflect.deleteProperty(window, "QwenPaw");
    Reflect.deleteProperty(window, "__ugsciVisualizationFrontendRegistered");
  });

  it("mounts beside GenUI, tests connection without the sync key and reads back saved settings", async () => {
    mount();
    await userEvent.click(
      await screen.findByRole("button", { name: "配置同步" }),
    );
    expect(screen.getByRole("heading", { name: "GenUI" })).toBeVisible();
    expect(
      menuRegistry.snapshot().some((entry) => entry.id.startsWith("webdav")),
    ).toBe(false);
    expect(screen.getByLabelText("WebDAV 服务器地址")).toHaveValue(
      "https://dav.jianguoyun.com/dav/",
    );
    await userEvent.type(screen.getByLabelText("账号"), "user");
    await userEvent.type(screen.getByLabelText("应用密码"), "test-secret");
    await userEvent.type(
      screen.getByLabelText("同步加密口令"),
      "test-different-phrase",
    );
    await userEvent.click(screen.getByRole("checkbox", { name: /地质专家/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /共享文档/ }));
    await userEvent.selectOptions(screen.getByLabelText("自动同步"), "15");
    await userEvent.click(screen.getByRole("button", { name: "测试连接" }));
    expect(await screen.findByText("连接测试通过。")).toBeVisible();
    expect(getBody(pick("test")[0][1])).not.toHaveProperty("passphrase");
    await userEvent.click(screen.getByRole("button", { name: "保存设置" }));
    expect(await screen.findByText("设置已生效。")).toBeVisible();
    expect(pick("settings").map(([, init]) => init.method)).toEqual([
      "GET",
      "PUT",
      "GET",
    ]);
    expect(getBody(pick("settings")[1][1])).toEqual({
      username: "user",
      url: saved.config.url,
      password: "test-secret",
      passphrase: "test-different-phrase",
      folder: "QwenPaw",
      agent_ids: ["lab"],
      scopes: ["memory", "files"],
      interval_minutes: 15,
      revision: "",
    });
    expect(pick("sync")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "编辑设置" }));
    expect(screen.getByLabelText("应用密码")).toHaveValue("");
    expect(screen.getByLabelText("同步加密口令")).toHaveValue("");
    await userEvent.type(screen.getByLabelText("远端目录"), "2");
    expect(screen.getByRole("button", { name: "立即同步" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "预览变更" })).toBeDisabled();
  });

  it("requires confirmation for a conflict and retries only the failed file", async () => {
    configure();
    mount(false);
    await userEvent.click(
      await screen.findByRole("button", { name: "预览变更" }),
    );
    expect(await screen.findByText("变更预览")).toBeVisible();
    expect(pick("sync")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "立即同步" }));
    expect(getBody(pick("sync")[0][1])).toEqual({ revision: "a" });
    await userEvent.click(
      await screen.findByRole("button", { name: "采用本地" }),
    );
    expect(pick("resolve")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "确认处理" }));
    expect(await screen.findByText(/已处理 lab/)).toBeVisible();
    expect(screen.getByText(failed.detail)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "仅重试此项" }));
    expect(await screen.findByText(/已处理 office/)).toBeVisible();
    expect(pick("resolve").map(([, init]) => getBody(init))).toEqual([
      {
        revision: "a",
        path: conflict.path,
        agent_id: "lab",
        token: conflict.token,
        choice: "local",
      },
      {
        revision: "a",
        path: failed.path,
        agent_id: "office",
        token: failed.token,
        choice: "retry",
      },
    ]);
    expect(pick("sync")).toHaveLength(1);
  });

  it("only rereads a preview error and reports an explicitly confirmed transfer separately", async () => {
    configure();
    mount(false);
    await userEvent.click(
      await screen.findByRole("button", { name: "预览变更" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "重新预览" }),
    );
    expect(pick("preview")).toHaveLength(2);
    expect(pick("resolve")).toHaveLength(0);
    expect(pick("sync")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "采用本地" }));
    expect(screen.getByText(/立即上传本地版本/)).toBeVisible();
    expect(pick("resolve")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "确认处理" }));
    expect(await screen.findByText("已执行 1")).toBeVisible();
    expect(screen.getByText("已上传")).toBeVisible();
    expect(screen.getByText("未变 2")).toBeVisible();
    expect(screen.getByText("待上传 0")).toBeVisible();
    expect(pick("resolve")).toHaveLength(1);
  });

  it("clears the previous owner, settings and file list when the same token loses access", async () => {
    configure();
    mount(false);
    await userEvent.click(
      await screen.findByRole("button", { name: "立即同步" }),
    );
    expect(await screen.findByText(failed.detail)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "编辑设置" }));
    expect(screen.getByLabelText("账号")).toHaveValue("user");
    request.mockImplementationOnce(() =>
      json(
        {
          detail: {
            code: "owner",
            message: "仅控制台所有者可管理 WebDAV 同步。",
          },
        },
        403,
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "刷新状态" }));
    expect(await screen.findByText(/仅控制台所有者/)).toBeVisible();
    expect(screen.queryByLabelText("账号")).toBeNull();
    expect(screen.queryByText(failed.detail)).toBeNull();
    expect(screen.queryByRole("button", { name: "立即同步" })).toBeNull();
    expect(screen.getByRole("button", { name: "重新读取设置" })).toBeEnabled();
  });

  it("rechecks an observed background job until it completes and preserves later edits", async () => {
    configure();
    saved.running = true;
    mount(false);
    expect(
      await screen.findByRole("button", { name: "立即同步" }),
    ).toBeDisabled();
    saved.running = false;
    await waitFor(
      () =>
        expect(screen.getByRole("button", { name: "立即同步" })).toBeEnabled(),
      { timeout: 4500 },
    );
    expect(pick("settings")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "编辑设置" }));
    fireEvent.change(screen.getByLabelText("同步加密口令"), {
      target: { value: "replacement" },
    });
    expect(screen.getByText(/旧文件不会自动重新加密/)).toBeVisible();
    expect(screen.getByRole("button", { name: "刷新状态" })).toBeDisabled();
    expect(screen.getByLabelText("同步加密口令")).toHaveValue("replacement");
    expect(pick("settings")).toHaveLength(2);
  });

  it("locates rejected credentials, ignores duplicate clicks and drops edits on account change", async () => {
    configure();
    mount(false);
    await userEvent.click(
      await screen.findByRole("button", { name: "编辑设置" }),
    );
    let finish!: (value: Response) => void;
    request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const test = screen.getByRole("button", { name: "测试连接" });
    fireEvent.click(test);
    fireEvent.click(test);
    expect(pick("test")).toHaveLength(1);
    finish(
      json(
        {
          detail: {
            code: "unauthorized",
            message: "凭据无效",
            field: "password",
          },
        },
        401,
      ),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("应用密码")).toHaveFocus(),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("凭据无效");
    await userEvent.type(screen.getByLabelText("应用密码"), "corrected");
    token = "account-2";
    await userEvent.click(screen.getByRole("button", { name: "保存设置" }));
    expect(await screen.findByText(/账号已切换/)).toBeVisible();
    expect(screen.queryByLabelText("应用密码")).toBeNull();
    expect(pick("settings")).toHaveLength(1);
  });

  it("rechecks saved credentials and retries the original item only on explicit request", async () => {
    configure();
    mount(false);
    await userEvent.click(
      await screen.findByRole("button", { name: "立即同步" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "编辑设置" }),
    );
    await userEvent.type(screen.getByLabelText("应用密码"), "new-password");
    await userEvent.click(screen.getByRole("button", { name: "保存设置" }));
    expect(await screen.findByText("设置已生效。")).toBeVisible();
    expect(pick("resolve")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "仅重试此项" }));
    expect(await screen.findByText(/已处理 office/)).toBeVisible();
    expect(getBody(pick("resolve")[0][1])).toEqual({
      revision: "b",
      path: failed.path,
      agent_id: "office",
      token: failed.token,
      choice: "retry",
    });
    await userEvent.click(screen.getByRole("button", { name: "编辑设置" }));
    await userEvent.type(screen.getByLabelText("远端目录"), "-second");
    await userEvent.click(screen.getByRole("button", { name: "保存设置" }));
    expect(await screen.findByText("设置已生效。")).toBeVisible();
    expect(screen.queryByRole("button", { name: "采用云端" })).toBeNull();
  });

  it("does not resubmit the password after a failed verification read", async () => {
    configure();
    mount(false);
    await userEvent.click(
      await screen.findByRole("button", { name: "编辑设置" }),
    );
    await userEvent.type(screen.getByLabelText("应用密码"), "new-password");
    request
      .mockImplementationOnce(() => json(saved))
      .mockRejectedValueOnce(new Error("network"));
    await userEvent.click(screen.getByRole("button", { name: "保存设置" }));
    expect(await screen.findByText(/暂时无法确认是否生效/)).toBeVisible();
    expect(screen.queryByLabelText("应用密码")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "重新读取设置" }));
    expect(await screen.findByText("设置已生效。")).toBeVisible();
    expect(pick("settings").map(([, init]) => init.method)).toEqual([
      "GET",
      "PUT",
      "GET",
      "GET",
    ]);
  });

  it("confirms a disconnect, sends only the saved revision and verifies the cleared settings", async () => {
    configure();
    saved.config.interval_minutes = 30;
    mount(false);
    await userEvent.click(
      await screen.findByRole("button", { name: "编辑设置" }),
    );
    await userEvent.type(screen.getByLabelText("远端目录"), "2");
    expect(screen.queryByRole("button", { name: "断开连接" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "取消" }));
    await userEvent.click(screen.getByRole("button", { name: "断开连接" }));
    expect(
      screen.getByText(/两端文件、同步记录和本地副本均会保留/),
    ).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "取消断开" }));
    expect(pick("disconnect")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "断开连接" }));
    await userEvent.click(screen.getByRole("button", { name: "确认断开" }));
    expect(
      await screen.findByText("已断开本机连接并关闭定时同步。"),
    ).toBeVisible();
    expect(pick("disconnect")).toHaveLength(1);
    expect(pick("disconnect")[0][1].method).toBe("POST");
    expect(getBody(pick("disconnect")[0][1])).toEqual({ revision: "a" });
    expect(pick("settings").map(([, init]) => init.method)).toEqual([
      "GET",
      "GET",
    ]);
    expect(screen.queryByRole("button", { name: "断开连接" })).toBeNull();
    expect(screen.getByRole("button", { name: "配置同步" })).toBeEnabled();
  });

  it("never replays a disconnect after a failed read or confirms it against a different account", async () => {
    configure();
    mount(false);
    await userEvent.click(
      await screen.findByRole("button", { name: "断开连接" }),
    );
    request
      .mockImplementationOnce(() => json(defaults()))
      .mockRejectedValueOnce(new Error("network"));
    await userEvent.click(screen.getByRole("button", { name: "确认断开" }));
    expect(await screen.findByText(/已提交断开请求/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "重新读取设置" }));
    expect(await screen.findByText(/未能确认连接已断开/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "断开连接" }));
    token = "account-2";
    await userEvent.click(screen.getByRole("button", { name: "确认断开" }));
    expect(await screen.findByText(/账号已切换/)).toBeVisible();
    expect(pick("disconnect")).toHaveLength(1);
  });

  it("keeps the extension reachable on late registration and removes its controls on unload", async () => {
    mount(false);
    expect(
      await screen.findByRole("button", { name: "配置同步" }),
    ).toBeVisible();
    load("ugsci");
    expect(await screen.findByRole("heading", { name: "GenUI" })).toBeVisible();
    const region = await screen.findByRole("region", { name: "WebDAV 云同步" });
    expect(
      await within(region).findByRole("button", { name: "配置同步" }),
    ).toBeVisible();
    act(() => routeRegistry.removeBySource("webdav_sync"));
    expect(screen.queryByRole("region", { name: "WebDAV 云同步" })).toBeNull();
    expect(
      await screen.findByRole("switch", { name: "启用 GenUI" }),
    ).toBeChecked();
  });

  it("serves the direct settings link alongside Uno without claiming a route", async () => {
    load("webdav_sync");
    load("uno");
    renderWithProviders(<SettingsRoute />, {
      initialEntries: ["/settings/ugsci/webdav"],
    });
    expect(
      await screen.findByRole("button", { name: "配置同步" }),
    ).toBeVisible();
    expect(routeRegistry.snapshot().map((route) => route.id)).toEqual([
      "core.settings-center",
      "uno.assistant",
    ]);
  });
});
