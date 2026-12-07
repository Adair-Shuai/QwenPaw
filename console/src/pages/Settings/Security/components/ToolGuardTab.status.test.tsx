import { fireEvent, screen } from "@testing-library/react";
import { Form } from "antd";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/common_setup";
import { ToolGuardTab } from "./ToolGuardTab";

// The shared design stub omits the form controls on this real settings tab.
vi.mock("@agentscope-ai/design", async () => await import("antd"));
vi.mock("react-i18next", async (load) => ({
  ...(await load<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

it("shows the host probe reason and retries only the sandbox check", () => {
  const probe = vi.fn();
  const noop = () => {};
  function View({ reason }: { reason: string }) {
    const [form] = Form.useForm();
    return (
      <ToolGuardTab
        form={form}
        config={null}
        enabled={false}
        setEnabled={noop}
        sandboxEnabled
        setSandboxEnabled={probe}
        sandboxPlatform="linux"
        sandboxEffective={reason === "unsupported" ? false : undefined}
        sandboxReason={reason}
        sandboxDetail={
          reason === "unsupported"
            ? "Landlock unavailable on host"
            : "Probe offline"
        }
        toolOptions={[]}
        mergedRules={[]}
        toggleRule={noop}
        toggleAutoDeny={noop}
        onPreviewRule={noop}
        onEditRule={noop}
        onDeleteRule={async () => {}}
        openAddRule={noop}
        shellEvasionChecks={{}}
        toggleShellEvasionCheck={noop}
      />
    );
  }
  const view = renderWithProviders(<View reason="unsupported" />);
  expect(screen.getByText("security.sandboxDegradedWarning")).toBeVisible();
  expect(screen.getByText(/Landlock unavailable on host/)).toBeVisible();
  expect(screen.queryByText("security.sandboxElevatedWarning")).toBeNull();
  view.rerender(<View reason="probe_failed" />);
  expect(screen.getByText("Probe offline")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "common.retry" }));
  expect(probe).toHaveBeenCalledExactlyOnceWith(true);
});
