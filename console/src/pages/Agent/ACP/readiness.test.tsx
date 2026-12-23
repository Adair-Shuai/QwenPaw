import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ACPPage from "./index";

const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  save: vi.fn(),
  modal: { confirm: vi.fn(() => ({ destroy: vi.fn() })) },
  message: { error: vi.fn(), success: vi.fn() },
}));
// Use the Ant Design controls underlying the SDK, including drawer fields.
vi.mock("@agentscope-ai/design", () => import("antd"));
vi.mock("@/api/request", () => ({ request: mocks.check }));
vi.mock("@/api", () => ({
  default: {
    getACPConfig: async () => ({
      agents: {
        codex: {
          enabled: true,
          command: "codex",
          args: [],
          env: {},
          tool_parse_mode: "call_title",
        },
      },
    }),
    updateACPAgentConfig: mocks.save,
  },
}));
vi.mock("@/hooks/useAppMessage", () => ({ useAppMessage: () => mocks }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "zh" } }),
}));
describe("ACP dependency state", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.check.mockReset();
  });
  it("blocks unavailable ACP switches and restores saved preferences after rechecking the plugin", async () => {
    mocks.check.mockResolvedValue({
      available: false,
      status: "not_installed",
      diagnostics: [],
    });
    render(
      <MemoryRouter>
        <ACPPage />
      </MemoryRouter>,
    );
    const toggle = await screen.findByRole("switch", { name: /codex/ });
    await waitFor(() =>
      expect(screen.getByText("mcpFeature.blocked")).toBeVisible(),
    );
    expect(toggle).toBeDisabled();
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(screen.getByText("mcpFeature.manage")).toBeVisible();
    mocks.check.mockResolvedValue({
      available: true,
      status: "active",
      diagnostics: [],
    });
    fireEvent.click(screen.getByText("mcpFeature.recheck"));
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).toBeChecked();
    expect(mocks.save).not.toHaveBeenCalled();
    expect(screen.queryByText("mcpFeature.blocked")).toBeNull();
  });
  it("tracks MCP removal and catalog recovery without changing saved switches", async () => {
    mocks.check.mockResolvedValue({ available: true, status: "active" });
    render(
      <MemoryRouter>
        <ACPPage />
      </MemoryRouter>,
    );
    const toggle = await screen.findByRole("switch", { name: /codex/ });
    await waitFor(() => expect(toggle).toBeChecked());
    mocks.check.mockResolvedValue({ available: false, status: "disabled" });
    fireEvent(window, new Event("qwenpaw:mcp-plugin-changed"));
    await waitFor(() =>
      expect(screen.getByText("mcpFeature.blocked")).toBeVisible(),
    );
    expect(toggle).toBeDisabled();
    expect(toggle).not.toBeChecked();
    mocks.check.mockResolvedValue({ available: true, status: "active" });
    fireEvent(window, new Event("qwenpaw:plugins-changed"));
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).toBeChecked();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("does not infer a missing dependency from a failed check", async () => {
    mocks.check.mockRejectedValue(new Error("offline"));
    render(
      <MemoryRouter>
        <ACPPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText("mcpFeature.checkFailed")).toBeVisible();
    expect(await screen.findByRole("switch", { name: /codex/ })).toBeDisabled();
    expect(mocks.modal.confirm).not.toHaveBeenCalled();
    expect(screen.queryByText("mcpFeature.manage")).toBeNull();
  });
});
