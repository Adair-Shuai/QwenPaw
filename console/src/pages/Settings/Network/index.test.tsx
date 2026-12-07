import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "../../../test/common_setup";
import NetworkPage from ".";
import { networkApi } from "../../../api/modules/network";
import i18n from "../../../i18n";

vi.mock("../../../api/modules/network", () => ({
  networkApi: {
    getConfig: vi.fn(),
    updateConfig: vi.fn(),
    testConnection: vi.fn(),
  },
}));

it("tests the saved backend proxy after applying an edited URL", async () => {
  const config = {
    proxy_mode: "custom" as const,
    custom_proxy_url: "http://localhost:8888",
    no_proxy_hosts: ["localhost"],
  };
  vi.mocked(networkApi.getConfig).mockResolvedValue(config);
  vi.mocked(networkApi.updateConfig).mockImplementation(async (body) => body);
  vi.mocked(networkApi.testConnection).mockResolvedValue({ ok: true });
  renderWithProviders(<NetworkPage />);
  const url = await screen.findByDisplayValue(config.custom_proxy_url);
  fireEvent.change(url, { target: { value: "http://localhost:8080" } });
  const test = screen.getByRole("button", {
    name: i18n.t("workspaceFix.testNetwork"),
  });
  expect(test).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: i18n.t("common.save") }));
  await waitFor(() => expect(test).toBeEnabled());
  expect(networkApi.updateConfig).toHaveBeenCalledWith({
    ...config,
    custom_proxy_url: "http://localhost:8080",
  });
  fireEvent.click(test);
  await waitFor(() => expect(networkApi.testConnection).toHaveBeenCalledOnce());
});
