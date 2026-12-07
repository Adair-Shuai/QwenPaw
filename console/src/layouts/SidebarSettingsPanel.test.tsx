import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ThemeProvider } from "@/contexts/ThemeContext";
import { renderWithProviders } from "@/test/common_setup";

const mocks = vi.hoisted(() => ({
  openExternalLink: vi.fn(),
  updateLanguage: vi.fn(() => Promise.resolve()),
  mobile: false,
}));

vi.mock("../hooks/useIsMobile", () => ({ useIsMobile: () => mocks.mobile }));

vi.mock("../utils/openExternalLink", () => ({
  openExternalLink: mocks.openExternalLink,
}));

vi.mock("../api/modules/language", () => ({
  settingsApi: { updateLanguage: mocks.updateLanguage },
}));

import SidebarSettingsPanel from "./SidebarSettingsPanel";

function last<T>(items: T[]): T {
  return items[items.length - 1];
}

describe("SidebarSettingsPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mobile = false;
    localStorage.removeItem("qwenpaw-interface-style");
    localStorage.removeItem("qwenpaw-page-style");
    localStorage.removeItem("qwenpaw_tool_display_mode");
    localStorage.removeItem("qwenpaw_assistant_message_display_mode");
    localStorage.removeItem("qwenpaw_show_thinking");
    localStorage.removeItem("qwenpaw_chat_wide_mode");
  });

  it("focuses its first action when opened", () => {
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );
    expect(
      screen.getByRole("button", { name: "platformAccess.account" }),
    ).toHaveFocus();
  });

  it("keeps mobile appearance navigation in one panel with Back and persists a style choice", async () => {
    mocks.mobile = true;
    const onClose = vi.fn();
    const { container } = renderWithProviders(
      <ThemeProvider syncRemote={false}>
        <SidebarSettingsPanel
          onClose={onClose}
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Appearance" }));
    await userEvent.click(screen.getByRole("button", { name: "Theme" }));
    expect(container.querySelectorAll(".ant-popover")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Back" })).toHaveFocus();
    expect(
      screen.getByRole("button", { name: "Cool workspace" }),
    ).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "Theme" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "Settings" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Appearance" }));
    await userEvent.click(screen.getByRole("button", { name: "Theme" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Cool workspace" }),
    );
    expect(localStorage.getItem("qwenpaw-interface-style")).toBe(
      "cool-workspace",
    );
    expect(onClose).toHaveBeenCalledOnce();
  });

  it.each([
    ["Yanjing warm white", "warm-minimal", "#ffffff"],
    ["Cool workspace", "cool-workspace", "#ffffff"],
    ["Soft focus", "soft-focus", "#ffffff"],
  ])(
    "persists %s from the actual appearance flyout and restores it on reopen",
    async (label, style, surface) => {
      const onClose = vi.fn();
      const content = (
        <ThemeProvider syncRemote={false}>
          <SidebarSettingsPanel
            onClose={onClose}
            onOpenDesktopMode={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </ThemeProvider>
      );
      const first = renderWithProviders(content);
      await userEvent.click(screen.getByRole("button", { name: "Appearance" }));
      await userEvent.click(
        await screen.findByRole("button", { name: "Theme" }),
      );
      const paletteOrder = [
        "Yanjing warm white",
        "Original",
        "Cool workspace",
        "Soft focus",
      ];
      await screen.findByRole("button", { name: label });
      expect(
        screen
          .getAllByRole("button")
          .map((button) => button.textContent)
          .filter((name) => paletteOrder.includes(name ?? "")),
      ).toEqual(paletteOrder);
      await userEvent.click(screen.getByRole("button", { name: label }));
      expect(document.documentElement).toHaveAttribute(
        "data-interface-style",
        style,
      );
      expect(
        document.documentElement.style.getPropertyValue("--app-surface"),
      ).toBe(surface);
      expect(localStorage.getItem("qwenpaw-interface-style")).toBe(style);
      expect(onClose).toHaveBeenCalledOnce();
      first.unmount();
      renderWithProviders(content);
      expect(document.documentElement).toHaveAttribute(
        "data-interface-style",
        style,
      );
      await userEvent.click(screen.getByRole("button", { name: "Appearance" }));
      await userEvent.click(
        await screen.findByRole("button", { name: "Theme" }),
      );
      expect(
        await screen.findByRole("button", { name: label }),
      ).toHaveAttribute("aria-current", "true");
      await userEvent.click(screen.getByRole("button", { name: "Original" }));
      expect(document.documentElement).toHaveAttribute(
        "data-interface-style",
        "classic",
      );
      expect(
        document.documentElement.style.getPropertyValue("--app-shell-bg"),
      ).toBe("");
    },
  );

  it.each(["deepseek", "classic", "dual-sidebar"])(
    "selects %s layout from Page style without changing the theme",
    async (style) => {
      localStorage.setItem("qwenpaw-interface-style", "warm-minimal");
      const content = (
        <ThemeProvider syncRemote={false}>
          <SidebarSettingsPanel
            onOpenDesktopMode={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </ThemeProvider>
      );
      const first = renderWithProviders(content);
      await userEvent.click(screen.getByRole("button", { name: "Appearance" }));
      await userEvent.click(
        await screen.findByRole("button", { name: "Page style" }),
      );
      const layoutOrder = [
        "UGSci Yanjing layout",
        "Original layout",
        "Simple style",
      ];
      await screen.findByRole("button", { name: "UGSci Yanjing layout" });
      expect(
        screen
          .getAllByRole("button")
          .map((button) => button.textContent)
          .filter((name) => layoutOrder.includes(name ?? "")),
      ).toEqual(layoutOrder);
      await userEvent.click(
        await screen.findByRole("button", {
          name:
            style === "deepseek"
              ? "Simple style"
              : style === "dual-sidebar"
              ? "UGSci Yanjing layout"
              : "Original layout",
        }),
      );
      expect(document.documentElement).toHaveAttribute(
        "data-page-style",
        style,
      );
      expect(document.documentElement).toHaveAttribute(
        "data-interface-style",
        "warm-minimal",
      );
      expect(localStorage.getItem("qwenpaw-page-style")).toBe(style);
      first.unmount();
      renderWithProviders(content);
      expect(document.documentElement).toHaveAttribute(
        "data-page-style",
        style,
      );
      await userEvent.click(screen.getByRole("button", { name: "Appearance" }));
      await userEvent.click(
        await screen.findByRole("button", { name: "Theme" }),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Soft focus" }),
      );
      expect(document.documentElement).toHaveAttribute(
        "data-page-style",
        style,
      );
      expect(document.documentElement).toHaveAttribute(
        "data-interface-style",
        "soft-focus",
      );
    },
  );

  it("keeps Settings as an action alongside the About version", async () => {
    const onClose = vi.fn();
    const onOpenSettings = vi.fn();
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          version="2.2.0b3"
          onClose={onClose}
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={onOpenSettings}
        />
      </ThemeProvider>,
    );

    expect(screen.getByText("v2.2.0b3")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onOpenSettings).toHaveBeenCalledOnce();

    expect(mocks.openExternalLink).not.toHaveBeenCalled();
  });

  it("uses cascading appearance controls without dropdowns", async () => {
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          version="2.2.0b3"
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    const appearanceButton = screen.getByRole("button", {
      name: "Appearance",
    });
    expect(appearanceButton).toHaveAttribute("aria-haspopup", "menu");
    expect(appearanceButton).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(appearanceButton);
    expect(appearanceButton).toHaveClass("ant-popover-open");
    expect(appearanceButton).toHaveAttribute("aria-expanded", "true");
    const language = last(await screen.findAllByText("Language"));
    const appearance = within(language.closest(".ant-popover")!);
    expect(appearance.getByText("Language")).toBeInTheDocument();
    expect(appearance.getByText("Theme")).toBeInTheDocument();
    expect(appearance.queryByText("Message width")).not.toBeInTheDocument();
    expect(appearance.getByText("Desktop mode")).toBeInTheDocument();
    expect(document.querySelector(".ant-select")).not.toBeInTheDocument();
    expect(document.querySelector(".ant-segmented")).not.toBeInTheDocument();

    await userEvent.click(appearance.getByRole("button", { name: "Language" }));
    expect(appearanceButton).toHaveClass("ant-popover-open");
    const english = last(await screen.findAllByText("English"));
    const languages = within(english.closest(".ant-popover")!);
    expect(languages.getByText("简体中文")).toBeInTheDocument();
    expect(languages.getByText("Português (Brasil)")).toBeInTheDocument();
  });

  it("opens cascading controls on hover", async () => {
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    await userEvent.hover(screen.getByRole("button", { name: "Appearance" }));
    const language = last(
      await screen.findAllByRole("button", { name: "Language" }),
    );
    await userEvent.hover(language);

    const simplifiedChinese = last(await screen.findAllByText("简体中文"));
    expect(simplifiedChinese.closest(".ant-popover")).not.toHaveClass(
      "ant-popover-hidden",
    );
  });

  it("opens desktop mode from appearance", async () => {
    const onClose = vi.fn();
    const onOpenDesktopMode = vi.fn();
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onClose={onClose}
          onOpenDesktopMode={onOpenDesktopMode}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Appearance" }));
    await userEvent.click(
      last(await screen.findAllByRole("button", { name: "Desktop mode" })),
    );

    expect(onOpenDesktopMode).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("exposes the four message display controls", async () => {
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Message display" }),
    );
    const thinking = last(
      await screen.findAllByRole("button", { name: "Show thinking" }),
    );
    const messageDisplay = within(thinking.closest(".ant-popover")!);

    expect(messageDisplay.getByText("Message width")).toBeInTheDocument();
    expect(messageDisplay.getByText("Tool display")).toBeInTheDocument();
    expect(
      messageDisplay.getByText("Assistant message collapse"),
    ).toBeInTheDocument();
  });

  it.each([
    ["Chat navigation", "Expert chats", "ugsci_expert_chat_mode", "experts"],
    ["Sidebar spacing", "Compact", "ugsci_sidebar_density", "compact"],
  ])(
    "saves %s directly from the sidebar settings menu",
    async (label, option, key, value) => {
      localStorage.removeItem(key);
      const onClose = vi.fn();
      renderWithProviders(
        <ThemeProvider>
          <SidebarSettingsPanel
            onClose={onClose}
            onOpenDesktopMode={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        </ThemeProvider>,
      );
      await userEvent.hover(screen.getByRole("button", { name: label }));
      await userEvent.click(
        last(await screen.findAllByRole("button", { name: option })),
      );
      expect(localStorage.getItem(key)).toBe(value);
      expect(onClose).toHaveBeenCalledOnce();
    },
  );

  it("persists message width changes from quick settings", async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onClose={onClose}
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    await userEvent.hover(
      screen.getByRole("button", { name: "Message display" }),
    );
    const messageWidth = last(
      await screen.findAllByRole("button", { name: "Message width" }),
    );
    await userEvent.hover(messageWidth);
    await userEvent.click(last(await screen.findAllByText("Wide")));

    expect(localStorage.getItem("qwenpaw_chat_wide_mode")).toBe("true");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("restores Manual and About links to UGSci while keeping settings available", async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          version="2.2.0b3"
          onClose={onClose}
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Manual" }));
    expect(mocks.openExternalLink).toHaveBeenLastCalledWith(
      "https://www.ugsci.cn/",
    );
    await userEvent.click(screen.getByRole("button", { name: /About UGSci/ }));
    expect(mocks.openExternalLink).toHaveBeenLastCalledWith(
      "https://www.ugsci.cn/",
    );
    expect(mocks.openExternalLink).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(
      screen.queryByRole("button", { name: "Changelog" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "FAQ" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Settings" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Feature demos" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "GitHub" }),
    ).not.toBeInTheDocument();
  });

  it("shows account actions only when authentication is enabled", async () => {
    const onClose = vi.fn();
    const onOpenAccount = vi.fn();
    const onLogout = vi.fn();
    const { rerender } = renderWithProviders(
      <ThemeProvider>
        <SidebarSettingsPanel
          onClose={onClose}
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </ThemeProvider>,
    );

    expect(
      screen.queryByRole("button", { name: "Account" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Logout" }),
    ).not.toBeInTheDocument();

    rerender(
      <ThemeProvider>
        <SidebarSettingsPanel
          authEnabled
          onClose={onClose}
          onOpenDesktopMode={vi.fn()}
          onOpenSettings={vi.fn()}
          onOpenAccount={onOpenAccount}
          onLogout={onLogout}
        />
      </ThemeProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Account" }));
    expect(onOpenAccount).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole("button", { name: "Logout" }));
    expect(onLogout).toHaveBeenCalledOnce();
  });
});
