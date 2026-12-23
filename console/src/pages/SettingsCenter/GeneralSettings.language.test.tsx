import { screen, fireEvent, waitFor } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "@/test/common_setup";

const mocks = vi.hoisted(() => ({
  updateLanguage: vi.fn(),
  changeLanguage: vi.fn(),
}));

vi.mock("@/api/modules/language", () => ({
  settingsApi: { updateLanguage: mocks.updateLanguage },
}));

vi.mock("@/hooks/useIsMobile", () => ({
  useIsMobile: () => true,
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({
    i18n: {
      language: "en",
      resolvedLanguage: "en",
      changeLanguage: mocks.changeLanguage,
    },
    t: (key: string) => (key === "sidebar.settings.language" ? "语言" : key),
  }),
}));

import GeneralSettings from "./GeneralSettings";

describe("GeneralSettings language persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.removeItem("language");
  });

  it("uses vertical segmented controls on mobile widths", async () => {
    const { container } = renderWithProviders(<GeneralSettings />);

    expect(container.querySelectorAll(".ant-segmented-vertical")).toHaveLength(
      3,
    );
    fireEvent.click(
      screen.getByRole("tab", { name: "settingsCenter.chatAndSidebar" }),
    );
    for (const label of [
      "settingsCenter.chatNavigation",
      "settingsCenter.sidebarDensity",
    ]) {
      const control = await screen.findByLabelText(label);
      expect(control).toBeVisible();
      expect(control).toHaveClass("ant-segmented-vertical");
    }
  });

  it("opens the legacy notification link and preserves return navigation on tab changes", () => {
    function LocationDetails() {
      const { search, state } = useLocation();
      return (
        <output data-testid="location">
          {search} {state?.settingsReturnTo}
        </output>
      );
    }
    renderWithProviders(
      <>
        <GeneralSettings />
        <LocationDetails />
      </>,
      {
        initialEntries: [
          {
            pathname: "/settings/general",
            search: "?section=notifications&from=inbox",
            state: { settingsReturnTo: "/inbox" },
          },
        ],
      },
    );
    expect(
      screen.getByRole("tab", { name: "systemNotifications.heading" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("heading", { name: "systemNotifications.heading" }),
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("tab", { name: "settingsCenter.desktopApplication" }),
    );
    expect(
      screen.getByRole("tabpanel", {
        name: "settingsCenter.desktopApplication",
      }),
    ).toBeVisible();
    expect(screen.getByTestId("location")).toHaveTextContent(
      "?section=desktop&from=inbox /inbox",
    );
  });

  it("reflects stored message width and font size in the mounted reading preview", () => {
    localStorage.removeItem("qwenpaw_chat_wide_mode");
    renderWithProviders(<GeneralSettings />);
    const preview = screen.getByRole("complementary", {
      name: "settingsCenter.effectPreview",
    });
    expect(preview.querySelector("[data-wide]")).toHaveAttribute(
      "data-wide",
      "false",
    );
    fireEvent.click(screen.getByText("settingsCenter.contentWidthWide"));
    expect(preview.querySelector("[data-wide]")).toHaveAttribute(
      "data-wide",
      "true",
    );
    expect(localStorage.getItem("qwenpaw_chat_wide_mode")).toBe("true");
    const font = screen.getByRole("spinbutton", {
      name: "settingsCenter.uiFontSize",
    });
    fireEvent.change(font, { target: { value: "17" } });
    fireEvent.blur(font);
    expect(preview).toHaveTextContent("17 px");
    fireEvent.click(screen.getByText("settingsCenter.contentWidthStandard"));
    fireEvent.click(screen.getByRole("radio", { name: "nav.tools" }));
    fireEvent.click(
      screen.getByRole("radio", { name: "settingsCenter.toolDisplayRaw" }),
    );
    expect(
      JSON.parse(preview.querySelector("pre")!.textContent!),
    ).toMatchObject({
      toolDisplayMode: "raw-input-output",
    });
    expect(localStorage.getItem("qwenpaw_tool_display_mode")).toBe(
      "raw-input-output",
    );
    fireEvent.click(
      screen.getByRole("radio", { name: "settingsCenter.toolDisplayCurrent" }),
    );
    expect(preview.querySelector("pre")).not.toBeInTheDocument();
  });

  it("names the language selector from its visible heading", () => {
    renderWithProviders(<GeneralSettings />);

    expect(screen.getByRole("combobox", { name: "语言" })).toBeInTheDocument();
  });

  it("surfaces a rejected remote write to the user", async () => {
    mocks.updateLanguage.mockRejectedValue(new Error("HTTP 400"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    renderWithProviders(<GeneralSettings />);

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "语言" }));
    fireEvent.click(await screen.findByText("Tiếng Việt"));

    expect(mocks.changeLanguage).toHaveBeenCalledWith("vi");
    expect(mocks.updateLanguage).toHaveBeenCalledWith("vi");
    // The selector still switched locally, so without this toast the
    // user has no way to learn the server kept the old preference.
    expect(localStorage.getItem("language")).toBe("vi");
    // Assert on the rendered notice rather than spying on a message
    // instance: the component takes message from App.useApp(), so a
    // spy on the statically imported one would miss it.
    await waitFor(() =>
      expect(
        screen.getByText("agentConfig.languageSaveFailed"),
      ).toBeInTheDocument(),
    );
  });
});
