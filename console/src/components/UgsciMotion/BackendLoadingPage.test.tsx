import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BackendLoadingPage from "../../tauri/BackendLoadingPage";
import BackendReadyGate from "../../tauri/BackendReadyGate";
import { initRuntimeApiBaseUrl } from "../../tauri/backendRuntime";

vi.mock("../../tauri/backendRuntime", () => ({
  shouldUseTauriStartupGate: () => true,
  initRuntimeApiBaseUrl: vi.fn(),
  getBackendStartupError: async () => "",
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (_key: string, fallback: unknown) =>
      typeof fallback === "string" ? fallback : "Startup timed out",
  }),
}));

describe("UGSci startup motion", () => {
  it("keeps the launch clock and wait hint live while the native port is pending", async () => {
    vi.useFakeTimers();
    vi.mocked(initRuntimeApiBaseUrl).mockReturnValue(new Promise(() => {}));
    const view = render(<BackendReadyGate>{null}</BackendReadyGate>);
    try {
      await act(() => vi.advanceTimersByTimeAsync(9000));
      expect(screen.queryByText(/30 seconds/)).not.toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(20000));
      expect(screen.getByRole("timer")).toHaveTextContent("29s");
      expect(screen.getByText(/30 seconds/)).toBeInTheDocument();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(1771000));
      expect(screen.getByRole("alert")).toHaveTextContent("Startup timed out");
      expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it("shows a transition to the console when the service is ready", () => {
    render(<BackendLoadingPage status="ready" elapsed={29} totalSec={60} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading...");
    expect(screen.queryByText("Startup timed out")).not.toBeInTheDocument();
  });

  it("shows a timeout instead of a stale startup phase", () => {
    render(
      <BackendLoadingPage
        status="timeout"
        elapsed={60}
        totalSec={60}
        startup={{
          stage: "tools",
          message: "Starting tools",
          progress: 35,
          ready: false,
        }}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Startup timed out");
    expect(screen.queryByText("Starting tools")).not.toBeInTheDocument();
    expect(screen.queryByText(/30 seconds/)).not.toBeInTheDocument();
  });

  it("uses the startup mark with actual progress and stops on failure while preserving retry", () => {
    const onRetry = vi.fn();
    const view = render(
      <BackendLoadingPage
        status="checking"
        elapsed={12}
        totalSec={60}
        startup={{
          ready: false,
          stage: "tools",
          progress: 35,
          message: "Starting tools",
        }}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("img", { name: "UGSci" })).toHaveAttribute(
      "data-ugsci-motion",
      "startup",
    );
    expect(screen.getByText("Starting tools")).toBeInTheDocument();
    expect(screen.getByText("12s")).toBeInTheDocument();
    view.rerender(
      <BackendLoadingPage
        status="error"
        elapsed={13}
        totalSec={60}
        errorMessage="Backend unavailable"
        onRetry={onRetry}
      />,
    );
    expect(
      screen.getByRole("img", { name: "UGSci" }).getAttribute("src"),
    ).toContain("startup-static.svg");
    expect(screen.getByText("Backend unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
