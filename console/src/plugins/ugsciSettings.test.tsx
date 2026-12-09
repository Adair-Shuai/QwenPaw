import fs from "node:fs";
import path from "node:path";
import React from "react";
import * as antd from "antd";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/common_setup";
import i18n, { i18nReady } from "@/i18n";
import SettingsCenter from "@/pages/SettingsCenter";
import DualSidebarNavigation from "@/layouts/DualSidebarNavigation";
import {
  expertChatModePreference,
  useExpertChatMode,
} from "@/utils/expertChatModePreference";
import { sidebarDensityPreference } from "@/utils/sidebarDensityPreference";
import { ugsciStylePreference } from "@/utils/ugsciStylePreference";
import { menuRegistry, routeRegistry } from "./registry/store";

vi.mock("@/plugins/PluginContext", () => ({
  usePlugins: () => ({ loading: false }),
}));

vi.mock("@number-flow/react", () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
}));

function LocationProbe() {
  return <output data-testid="location">{useLocation().pathname}</output>;
}

describe.each([
  "plugins/bundle/ugsci/ui/dist/index.js",
  "src/qwenpaw/plugins_bundle/ugsci/ui/dist/index.js",
])("UGSci packaged settings: %s", (bundlePath) => {
  let config: {
    enabled: boolean;
    persisted_enabled: boolean;
    overridden: boolean;
    channels: string[];
    allow_html: boolean;
    allow_actions: string[];
  };
  let unavailable: boolean;
  const hostFetch = vi.fn();
  const feedback = { error: vi.fn(), success: vi.fn() };
  const originalPath = window.location.pathname;

  beforeEach(async () => {
    await i18nReady;
    await i18n.changeLanguage("zh");
    menuRegistry.__resetForTests();
    routeRegistry.__resetForTests();
    localStorage.clear();
    ugsciStylePreference.set("default");
    unavailable = false;
    config = {
      enabled: true,
      persisted_enabled: true,
      overridden: false,
      channels: ["response.append"],
      allow_html: false,
      allow_actions: [],
    };
    hostFetch.mockReset().mockImplementation(async (_url, init) => {
      if (unavailable) throw new Error("backend unavailable");
      if (init?.method === "PUT") {
        const { enabled } = JSON.parse(init.body);
        config = { ...config, enabled, persisted_enabled: enabled };
      }
      return new Response(JSON.stringify(config));
    });
    feedback.error.mockClear();
    feedback.success.mockClear();
    Reflect.deleteProperty(window, "__ugsciVisualizationFrontendRegistered");
    Object.defineProperty(window, "QwenPaw", {
      configurable: true,
      value: {
        host: {
          React,
          expertChatMode: expertChatModePreference,
          sidebarDensity: sidebarDensityPreference,
          ugsciStyle: ugsciStylePreference,
          antd: { ...antd, message: feedback },
          antdIcons: {},
          getApiUrl: (value: string) => `/api${value}`,
          getApiToken: () => "",
          fetch: hostFetch,
        },
        menu: menuRegistry,
        route: routeRegistry,
        sidebar: { registerSimpleModeItems: vi.fn() },
      },
    });
  });

  async function loadPlugin() {
    await act(async () => {
      new Function(
        fs.readFileSync(path.resolve(process.cwd(), "..", bundlePath), "utf8"),
      )();
    });
  }

  afterEach(() => {
    cleanup();
    menuRegistry.__resetForTests();
    routeRegistry.__resetForTests();
    Reflect.deleteProperty(window, "QwenPaw");
    Reflect.deleteProperty(window, "__ugsciVisualizationFrontendRegistered");
    window.history.replaceState({}, "", originalPath);
    vi.restoreAllMocks();
  });

  it("opens packaged UGSci settings in Settings Center and persists the GenUI switch", async () => {
    await loadPlugin();
    const view = renderWithProviders(
      <>
        <SettingsCenter />
        <LocationProbe />
      </>,
      { initialEntries: ["/settings/general"] },
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "搜索设置" }),
      "GenUI",
    );
    await userEvent.click(screen.getByRole("button", { name: "UGSci 设置" }));
    expect(screen.getByRole("heading", { name: "UGSci 设置" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "GenUI" })).toBeVisible();
    expect(screen.queryByRole("radio", { name: "专家会话" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "紧凑" })).toBeNull();
    const toggle = await screen.findByRole("switch", { name: "启用 GenUI" });
    expect(toggle).toBeChecked();
    expect(screen.getByTestId("location")).toHaveTextContent("/settings/ugsci");
    expect(menuRegistry.snapshot().map((entry) => entry.id)).not.toContain(
      "ugsci.genui-settings",
    );
    expect(menuRegistry.snapshot().map((entry) => entry.id)).not.toContain(
      "ugsci.settings",
    );

    await userEvent.click(toggle);
    await waitFor(() =>
      expect(hostFetch).toHaveBeenCalledWith(
        "/ugsci/genui/config",
        expect.objectContaining({ method: "PUT", body: '{"enabled":false}' }),
      ),
    );
    expect(toggle).not.toBeChecked();
    expect(await screen.findByText(/GenUI 已全局关闭/)).toBeVisible();
    const published = Reflect.get(Reflect.get(window, "QwenPaw"), "genui");
    expect(published.config.persisted_enabled).toBe(false);
    view.unmount();
    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/ugsci"],
    });
    expect(
      await screen.findByRole("switch", { name: "启用 GenUI" }),
    ).not.toBeChecked();
  });

  it("switches expert chat navigation from General settings and restores classic mode", async () => {
    function PreviewNavigation() {
      return (
        <output data-testid="preview-mode">
          {useExpertChatMode("?previewLayout=experts") ? "experts" : "classic"}
        </output>
      );
    }
    renderWithProviders(
      <>
        <SettingsCenter />
        <PreviewNavigation />
      </>,
      { initialEntries: ["/settings/general"] },
    );
    await userEvent.click(
      await screen.findByRole("tab", { name: "聊天与侧边栏" }),
    );
    await screen.findByRole("radio", { name: "专家会话" });
    expect(screen.getByRole("radio", { name: "经典布局" })).toBeChecked();
    expect(screen.getByTestId("preview-mode")).toHaveTextContent("experts");
    await userEvent.click(screen.getByText("经典布局"));
    expect(screen.getByTestId("preview-mode")).toHaveTextContent("classic");
    await userEvent.click(screen.getByText("专家会话"));
    expect(expertChatModePreference.get()).toBe("experts");
    expect(screen.getByTestId("preview-mode")).toHaveTextContent("experts");
    await userEvent.click(screen.getByText("经典布局"));
    expect(expertChatModePreference.get()).toBe("classic");
    expect(screen.getByTestId("preview-mode")).toHaveTextContent("classic");
  });

  it("switches the Minimax interface style from packaged settings and restores the default", async () => {
    await loadPlugin();
    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/ugsci"],
    });
    await screen.findByRole("radio", { name: "现有样式" });
    expect(screen.getByRole("radio", { name: "现有样式" })).toBeChecked();
    expect(document.documentElement.dataset.ugsciStyle).toBeUndefined();
    await userEvent.click(screen.getByText("Minimax"));
    expect(ugsciStylePreference.get()).toBe("minimax");
    expect(document.documentElement.dataset.ugsciStyle).toBe("minimax");
    expect(localStorage.getItem("ugsci_interface_style")).toBe("minimax");
    await userEvent.click(screen.getByText("现有样式"));
    expect(ugsciStylePreference.get()).toBe("default");
    expect(document.documentElement.dataset.ugsciStyle).toBeUndefined();
  });

  it("changes sidebar density from General settings without remounting navigation", async () => {
    const renderSettings = () =>
      renderWithProviders(
        <>
          <SettingsCenter />
          <DualSidebarNavigation
            entries={[]}
            selectedKey="core.chat"
            footer={<button>Account</button>}
            onHome={vi.fn()}
            onNavigate={vi.fn()}
            onSettings={vi.fn()}
            inboxIcon={null}
          >
            {null}
          </DualSidebarNavigation>
        </>,
        { initialEntries: ["/settings/general"] },
      );
    const view = renderSettings();
    await userEvent.click(
      await screen.findByRole("tab", { name: "聊天与侧边栏" }),
    );
    const navigation = screen.getByRole("navigation", {
      name: "功能导航",
    });
    const account = screen.getByRole("button", {
      name: "Account",
    });
    expect(navigation).toHaveAttribute("data-sidebar-density", "medium");
    expect(screen.getByRole("radio", { name: "中等" })).toBeChecked();
    for (const [label, value] of [
      ["宽松", "comfortable"],
      ["中等", "medium"],
      ["紧凑", "compact"],
    ]) {
      await userEvent.click(
        screen.getByRole("radio", { name: label }).closest("label")!,
      );
      expect(navigation).toHaveAttribute("data-sidebar-density", value);
      expect(localStorage.getItem("ugsci_sidebar_density")).toBe(value);
      expect(screen.getByRole("button", { name: "Account" })).toBe(account);
    }
    localStorage.setItem("ugsci_sidebar_density", "comfortable");
    act(() =>
      window.dispatchEvent(
        new StorageEvent("storage", { key: "ugsci_sidebar_density" }),
      ),
    );
    expect(screen.getByRole("radio", { name: "宽松" })).toBeChecked();
    expect(navigation).toHaveAttribute("data-sidebar-density", "comfortable");
    view.unmount();
    renderSettings();
    await userEvent.click(
      await screen.findByRole("tab", { name: "聊天与侧边栏" }),
    );
    expect(screen.getByRole("radio", { name: "宽松" })).toBeChecked();
    expect(
      screen.getByRole("navigation", { name: "功能导航" }),
    ).toHaveAttribute("data-sidebar-density", "comfortable");
  });

  it("redirects the old GenUI address into UGSci settings", async () => {
    await loadPlugin();
    const LegacyPage = routeRegistry
      .snapshot()
      .find((route) => route.id === "ugsci.genui-settings")!.Component;
    window.history.replaceState({}, "", "/ugsci-genui-settings");
    render(
      <antd.App>
        <BrowserRouter>
          <Routes>
            <Route path="/ugsci-genui-settings" element={<LegacyPage />} />
            <Route path="/settings/*" element={<SettingsCenter />} />
          </Routes>
          <LocationProbe />
        </BrowserRouter>
      </antd.App>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/settings/ugsci",
      ),
    );
    expect(
      await screen.findByRole("switch", { name: "启用 GenUI" }),
    ).toBeChecked();
    expect(screen.getByRole("heading", { name: "UGSci 设置" })).toBeVisible();
  });

  it("keeps GenUI settings disabled when the backend is unavailable", async () => {
    unavailable = true;
    await loadPlugin();
    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/ugsci"],
    });
    expect(
      await screen.findByRole("switch", { name: "启用 GenUI" }),
    ).toBeDisabled();
    expect(screen.getByText(/UGSci 后端当前不可用/)).toBeVisible();
    expect(
      hostFetch.mock.calls.some(([, init]) => init?.method === "PUT"),
    ).toBe(false);
  });

  it("hides the UGSci settings entry when the plugin is absent", async () => {
    await loadPlugin();
    routeRegistry.__resetForTests();
    renderWithProviders(<SettingsCenter />, {
      initialEntries: ["/settings/general"],
    });
    expect(
      screen.queryByRole("button", { name: "UGSci 设置" }),
    ).not.toBeInTheDocument();
  });
});
