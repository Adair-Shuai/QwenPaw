import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/common_setup";
import { request } from "@/api/request";
import ApprovalLevelToggle from "@/pages/Chat/components/ApprovalLevelToggle";
import { migrateChatSessionPreferences } from "@/pages/Chat/chatSessionPreferences";
import SessionProjectDirectory from "../project-directory/SessionProjectDirectory";
import { setPendingProjectDirectory } from "../project-directory/pendingProjectDirectory";
import { notifyProjectDirectoryChanged } from "../project-directory/projectDirectoryChangeEvent";
import { SessionThinking } from "../thinking/SessionThinking";
import type { ThinkingView } from "../thinking/types";
import { useProjectSessionPreferences } from "./useProjectSessionPreferences";
import {
  migratePendingSessionSettings,
  withPendingSessionSettings,
} from "./pendingSessionSettings";
import {
  projectPreferenceKey,
  readProjectPreferences,
  updateProjectPreferences,
} from "./projectPreferences";
import { readPendingModel } from "./sessionModel";

vi.mock("@/api/request", async (original) => ({
  ...(await original<typeof import("@/api/request")>()),
  request: vi.fn(),
}));
vi.mock("@/api/modules/projectDirectory", () => ({
  projectDirectoryApi: {
    list: async () => [],
    browseDirs: async () => ({ current: "/", dirs: [] }),
  },
}));

const model = { model: "reasoner", provider_id: "lab" };
const view: ThinkingView = {
  ...model,
  model_key: "lab:reasoner",
  control: { kind: "effort", efforts: ["low", "high"], supports_off: true },
  value: { level: "inherit" },
  effective: { level: "low" },
  source: "model",
  reason: null,
};
const scope = { kind: "session" as const, agentId: "a", sessionId: "new" };
const levelChanged = vi.fn();
// Browser storage keys are derived asynchronously, after the directory read.
const bound = { timeout: 5000 };

function Composer({
  sessionId = "new",
  inline = true,
}: {
  sessionId?: string;
  inline?: boolean;
}) {
  const approvalKey = sessionId === "new" ? "draft:a" : sessionId;
  const settings = useProjectSessionPreferences(
    "a",
    sessionId,
    approvalKey,
    true,
  );
  const chatId = sessionId === "new" ? undefined : sessionId;
  return (
    <>
      <SessionProjectDirectory
        inline={inline}
        compact={!inline}
        scope={{ ...scope, sessionId, chatId }}
        rememberSession={settings}
      />
      <SessionThinking
        agentId="a"
        sessionId={sessionId}
        chatId={chatId}
        projectKey={settings?.projectKey}
      />
      <ApprovalLevelToggle
        sessionId={approvalKey}
        runningConfigApprovalLevel="AUTO"
        onChange={levelChanged}
        projectKey={settings?.projectKey}
      />
    </>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  setPendingProjectDirectory("a", "new", [{ path: "/work", label: null }]);
  vi.mocked(request).mockImplementation(async (url) =>
    url.includes("provider_id=lab")
      ? { ...view }
      : { ...view, model: "default", model_key: "lab:default" },
  );
});

it("restores project choices only to a fresh chat and carries them into the first turn", async () => {
  const key = await projectPreferenceKey("a", ["/work"]);
  updateProjectPreferences(key, {
    model,
    thinking: { level: "high" },
    approval: "STRICT",
  });
  setPendingProjectDirectory("a", "other", [{ path: "/work", label: "Label" }]);
  const existing = renderWithProviders(<Composer sessionId="other" />);
  await screen.findByText("projectDirectory.rememberSettings", {}, bound);
  expect(
    existing.container.querySelectorAll('[data-preference-state="saved"]'),
  ).toHaveLength(3);
  expect(
    existing.container.querySelector('[data-preference-state="applied"]'),
  ).toBeNull();
  expect(readPendingModel("a", "other")).toBeNull();
  expect(localStorage.getItem("approval_level-other")).toBeNull();
  expect(request).not.toHaveBeenCalledWith(
    expect.stringContaining("provider_id=lab"),
    expect.anything(),
  );
  existing.unmount();
  localStorage.setItem("approval_level-draft:a", "OFF");
  renderWithProviders(<Composer />);
  await screen.findByRole("button", { name: /reasoner/ }, bound);
  await waitFor(() => expect(levelChanged).toHaveBeenLastCalledWith("STRICT"));
  expect(
    screen.getAllByText("projectDirectory.preferenceStatus.applied"),
  ).toHaveLength(3);
  migratePendingSessionSettings("a", "new", "allocated");
  migrateChatSessionPreferences("draft:a", "allocated", "qwenpaw");
  expect(localStorage.getItem("approval_level-allocated")).toBe("STRICT");
  expect(localStorage.getItem("approval_level-draft:a")).toBe("OFF");
  expect(sessionStorage.getItem("approval_level-draft:a")).toBeNull();
  expect(withPendingSessionSettings({}, "a", "allocated").requestBody).toEqual({
    request_context: {
      session_project_dirs: [{ path: "/work", label: null }],
      session_model: model,
      session_thinking: { level: "high" },
    },
  });
  expect(readPendingModel("a", "new")).toBeNull();
});

it("shows verified draft choices separately from manual approvals and SSH suggestions", async () => {
  const key = await projectPreferenceKey("a", ["/work"]);
  updateProjectPreferences(key, {
    model,
    thinking: { level: "high" },
    approval: "OFF",
    remoteRunner: "dev-build",
  });
  renderWithProviders(<Composer inline={false} />);
  const folder = await screen.findByRole("button", {
    name: "projectDirectory.sessionTitle",
  });
  await waitFor(
    () =>
      expect(folder.getAttribute("aria-description")).toContain(
        "preferenceStatus.applied",
      ),
    bound,
  );
  expect(folder.getAttribute("aria-description")).toContain("dev-build");
  fireEvent.click(folder);
  const savedModel = await screen.findByText("lab / reasoner", {}, bound);
  const summary = within(savedModel.closest("dl")!);
  expect(savedModel.closest("[data-preference-state]")).toHaveAttribute(
    "data-preference-state",
    "applied",
  );
  expect(
    summary.getByText("thinkingControl.high").closest("[data-preference-state]"),
  ).toHaveAttribute("data-preference-state", "applied");
  expect(
    screen.getByText("OFF").closest("[data-preference-state]"),
  ).toHaveAttribute("data-preference-state", "manual");
  expect(
    screen.getByText("dev-build").closest("[data-preference-state]"),
  ).toHaveAttribute("data-preference-state", "ssh");
  expect(levelChanged).toHaveBeenLastCalledWith(null);
  expect(request).not.toHaveBeenCalledWith(
    expect.stringMatching(/ssh/i),
    expect.anything(),
  );
  fireEvent.click(screen.getByText("projectDirectory.rememberSettings"));
  expect(
    screen.getByText("projectDirectory.preferenceCleared"),
  ).toBeInTheDocument();
  expect(screen.queryByText("dev-build")).toBeNull();
  expect(readProjectPreferences(key)).toEqual({ disabled: true });
  expect(readPendingModel("a", "new")).toEqual(model);
});

it("rebinds saved choices on a same-device login change without copying permissions", async () => {
  if (!globalThis.crypto?.subtle)
    vi.stubGlobal("crypto", (await import("node:crypto")).webcrypto);
  try {
    localStorage.setItem("qwenpaw_auth_token", "first-login");
    const first = await projectPreferenceKey("a", ["/work"]);
    expect(first).toBeTruthy();
    expect(first).not.toContain("first-login");
    updateProjectPreferences(first, {
      model,
      approval: "STRICT",
      remoteRunner: "lab-server",
    });
    renderWithProviders(<Composer />);
    await screen.findByRole("button", { name: /reasoner/ }, bound);
    expect(screen.getByText("lab-server")).toBeInTheDocument();
    act(() => {
      localStorage.setItem("qwenpaw_auth_token", "second-login");
      window.dispatchEvent(new Event("qwenpaw:auth-changed"));
    });
    await waitFor(() => expect(readPendingModel("a", "new")).toBeNull(), bound);
    await waitFor(
      () => expect(levelChanged).toHaveBeenLastCalledWith(null),
      bound,
    );
    expect(screen.queryByText("lab-server")).toBeNull();
    const second = await projectPreferenceKey("a", ["/work"]);
    expect(second).not.toBe(first);
    expect(readProjectPreferences(second)).toEqual({});
    expect(readProjectPreferences(first).approval).toBe("STRICT");
  } finally {
    localStorage.removeItem("qwenpaw_auth_token");
    vi.unstubAllGlobals();
  }
});

it("only remembers deliberate edits and never automatically disables approvals", async () => {
  const key = await projectPreferenceKey("a", ["/work"]);
  updateProjectPreferences(key, { approval: "OFF", remoteRunner: "dev" });
  renderWithProviders(<Composer />);
  await screen.findByText("projectDirectory.rememberSettings", {}, bound);
  expect(levelChanged).toHaveBeenLastCalledWith(null);
  fireEvent.click(
    screen.getByRole("button", { name: /agentConfig.toolExecutionLevelTitle/ }),
  );
  await screen.findByText(/projectDirectory.lastApproval/);
  fireEvent.click(screen.getByText("STRICT"));
  expect(readProjectPreferences(key)).toEqual({
    approval: "STRICT",
    remoteRunner: "dev",
  });
  fireEvent.click(
    screen.getByRole("button", { name: /default.*thinkingControl/ }),
  );
  const slider = await screen.findByRole("slider");
  await waitFor(() =>
    expect(slider).not.toHaveAttribute("aria-disabled", "true"),
  );
  fireEvent.keyDown(slider, { key: "End", keyCode: 35 });
  fireEvent.keyUp(slider, { key: "End", keyCode: 35 });
  await waitFor(() =>
    expect(readProjectPreferences(key)).toMatchObject({
      model: { provider_id: "lab", model: "default" },
      thinking: { level: "high" },
      approval: "STRICT",
    }),
  );
  fireEvent.click(screen.getByText("projectDirectory.rememberSettings"));
  expect(readProjectPreferences(key)).toEqual({ disabled: true });
  expect(updateProjectPreferences(key, { remoteRunner: "dev" })).toBe(false);
});

it("discards late model validation after a project switch and isolates agents and ordered roots", async () => {
  const key = await projectPreferenceKey("a", ["/work"]);
  updateProjectPreferences(key, { model, approval: "STRICT" });
  expect(await projectPreferenceKey("b", ["/work"])).not.toBe(key);
  expect(await projectPreferenceKey("a", ["/Work"])).not.toBe(key);
  expect(await projectPreferenceKey("a", ["/work", "/src"])).not.toBe(
    await projectPreferenceKey("a", ["/src", "/work"]),
  );
  let finish!: (data: ThinkingView) => void;
  vi.mocked(request).mockImplementation(async (url) =>
    url.includes("provider_id=lab")
      ? new Promise<ThinkingView>((resolve) => {
          finish = resolve;
        })
      : { ...view, model: "default" },
  );
  renderWithProviders(<Composer />);
  await waitFor(() => expect(finish).toBeTypeOf("function"), bound);
  await screen.findByText(
    "projectDirectory.preferenceStatus.checking",
    {},
    bound,
  );
  expect(sessionStorage.getItem("approval_level-draft:a")).toBe("STRICT");
  act(() => {
    setPendingProjectDirectory("a", "new", [{ path: "/src", label: null }]);
    notifyProjectDirectoryChanged(scope);
  });
  await waitFor(
    () => expect(sessionStorage.getItem("approval_level-draft:a")).toBe(""),
    bound,
  );
  await act(async () => finish(view));
  expect(readPendingModel("a", "new")).toBeNull();
  expect(screen.queryByText("lab / reasoner")).toBeNull();
  expect(levelChanged).toHaveBeenLastCalledWith(null);
});

it("skips unavailable models and obsolete reasoning controls", async () => {
  const key = await projectPreferenceKey("a", ["/work"]);
  updateProjectPreferences(key, { model, thinking: { level: "max" } });
  const first = renderWithProviders(<Composer />);
  await screen.findByRole("button", { name: /reasoner/ }, bound);
  expect(
    screen.getByText("thinkingControl.max").closest("[data-preference-state]"),
  ).toHaveAttribute("data-preference-state", "inactive");
  expect(
    withPendingSessionSettings({}, "a", "new").requestBody.request_context,
  ).not.toHaveProperty("session_thinking");
  first.unmount();
  sessionStorage.clear();
  setPendingProjectDirectory("a", "new", [{ path: "/work", label: null }]);
  vi.mocked(request).mockResolvedValue({ ...view, model: "default" });
  renderWithProviders(<Composer />);
  await screen.findByText("projectDirectory.rememberUnavailable", {}, bound);
  expect(readPendingModel("a", "new")).toBeNull();
});
