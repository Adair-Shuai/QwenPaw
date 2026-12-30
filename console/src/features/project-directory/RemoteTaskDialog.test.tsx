import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { request } from "@/api/request";
import { useAgentStore } from "@/stores/agentStore";
import RemoteTaskDialog from "./RemoteTaskDialog";
import { WorkspaceQuoteProvider } from "../files-workspace/workspaceQuotes";
import { addAnswerQuote, readAnswerQuotes } from "@/pages/Chat/answerQuotes";

vi.mock("@/api/request", () => ({ request: vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const project = {
  runner: "dev",
  host: "alice@build",
  cwd: "/srv/work",
  revision: "v1",
};
const list = { agent_id: "a", projects: [project] };
beforeEach(() => {
  localStorage.clear();
  useAgentStore.setState({ selectedAgent: "a" });
  vi.mocked(request).mockReset();
});

it("runs only the chosen SSH revision and preserves the task for a manual retry", async () => {
  const response = { agent_id: "a", runner: "dev" };
  vi.mocked(request)
    .mockResolvedValueOnce(list)
    .mockResolvedValueOnce({ ...response, ok: false, code: "ssh_directory" })
    .mockResolvedValueOnce({
      ...response,
      ok: true,
      code: "ok",
      text: "remote answer",
    });
  render(
    <RemoteTaskDialog agentId="a" projectKey="current" onClose={vi.fn()} />,
  );
  expect(await screen.findByText(project.cwd)).toBeVisible();
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "run tests" } });
  const send = screen.getByText("acp.ssh.run");
  fireEvent.click(send);
  fireEvent.click(send);
  expect(
    await screen.findByText("acp.check.error.ssh_directory"),
  ).toBeVisible();
  expect(input).toHaveValue("run tests");
  expect(request).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem("current")).toBeNull();
  fireEvent.click(screen.getByText("common.retry"));
  expect(await screen.findByText("remote answer")).toBeVisible();
  expect(request).toHaveBeenCalledTimes(3);
  for (const [url, options] of vi.mocked(request).mock.calls.slice(1)) {
    expect(url).toBe("/config/acp/ssh/task");
    expect(options).toMatchObject({
      method: "POST",
      retries: 0,
      headers: { "X-Agent-Id": "a" },
      body: JSON.stringify({
        agent_id: "a",
        runner: "dev",
        revision: "v1",
        task: "run tests",
      }),
    });
  }
  expect(JSON.parse(localStorage.getItem("current")!)).toEqual({
    remoteRunner: "dev",
  });
});

it("refuses to substitute a different SSH project for a remembered destination", async () => {
  localStorage.setItem("current", JSON.stringify({ remoteRunner: "removed" }));
  vi.mocked(request).mockResolvedValueOnce(list);
  render(
    <RemoteTaskDialog agentId="a" projectKey="current" onClose={vi.fn()} />,
  );
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "run tests" },
  });
  expect(
    await screen.findByRole("button", { name: "acp.create" }),
  ).toBeEnabled();
  expect(
    await screen.findByRole("button", { name: "acp.editTitle · removed" }),
  ).toBeEnabled();
  expect(screen.getByRole("button", { name: "acp.ssh.run" })).toBeDisabled();
  expect(request).toHaveBeenCalledTimes(1);
});

const success = {
  agent_id: "a",
  runner: "dev",
  ok: true,
  code: "ok",
  text: "remote answer",
};
const task = "review this build";
function enter(value: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
}
async function start() {
  expect(await screen.findByText(project.cwd)).toBeVisible();
  enter(task);
  await act(async () => {
    fireEvent.click(screen.getByText("acp.ssh.run"));
  });
}

it("keeps an expired SSH target blocked across edits and failed refreshes until its own revision is reviewed", async () => {
  const replacement = { ...project, runner: "other", host: "other-host" };
  const corrected = { ...project, revision: "v2", host: "new-host" };
  vi.mocked(request)
    .mockResolvedValueOnce(list)
    .mockResolvedValueOnce({
      ...success,
      ok: false,
      code: "configuration_changed",
    })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ...list, projects: [replacement] })
    .mockResolvedValueOnce({ ...list, projects: [replacement, corrected] })
    .mockResolvedValueOnce(success);
  render(
    <RemoteTaskDialog agentId="a" projectKey="current" onClose={vi.fn()} />,
  );
  await start();
  expect(await screen.findByText("acp.ssh.changed")).toBeVisible();
  enter("edited");
  expect(screen.getByText("acp.ssh.changed")).toBeVisible();
  expect(screen.getByRole("button", { name: "acp.ssh.run" })).toBeDisabled();
  fireEvent.click(screen.getByText("acp.ssh.restore"));
  expect(screen.getByRole("textbox")).toHaveValue(task);
  const refresh = screen.getByRole("button", { name: "common.refresh" });
  fireEvent.click(refresh);
  expect(await screen.findByText("acp.loadError")).toBeVisible();
  fireEvent.click(refresh);
  expect(await screen.findByText("acp.ssh.missing")).toBeVisible();
  expect(screen.queryByText(replacement.host)).toBeNull();
  expect(screen.getByRole("button", { name: "common.retry" })).toBeDisabled();
  expect(screen.getByRole("combobox")).toBeDisabled();
  expect(screen.getByRole("button", { name: "acp.editTitle" })).toBeEnabled();
  fireEvent.click(refresh);
  expect(await screen.findByText("acp.ssh.reloaded")).toBeVisible();
  expect(screen.getByText(corrected.host)).toBeVisible();
  expect(screen.getByText(/acp.ssh.previous/)).toHaveTextContent(project.host);
  expect(request).toHaveBeenCalledTimes(5);
  const send = screen.getByRole("button", { name: "acp.ssh.run" });
  expect(send).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(send);
  expect(await screen.findByText("remote answer")).toBeVisible();
  expect(JSON.parse(String(vi.mocked(request).mock.calls[5][1]?.body))).toEqual(
    {
      agent_id: "a",
      runner: "dev",
      revision: "v2",
      task,
    },
  );
});

it.each([
  "timeout",
  "disconnect",
  "permission_required",
  "ssh_incomplete",
  "bad_receipt",
])(
  "requires a fresh remote check before resubmitting an uncertain SSH task after %s",
  async (code) => {
    vi.mocked(request).mockResolvedValueOnce(list);
    if (code === "disconnect")
      vi.mocked(request).mockRejectedValueOnce(new TypeError("network"));
    else if (code === "bad_receipt")
      vi.mocked(request).mockResolvedValueOnce({ ...success, runner: "other" });
    else
      vi.mocked(request).mockResolvedValueOnce({ ...success, ok: false, code });
    vi.mocked(request).mockResolvedValueOnce(success);
    render(
      <RemoteTaskDialog agentId="a" projectKey="current" onClose={vi.fn()} />,
    );
    await start();
    expect(await screen.findByText("acp.ssh.uncertain")).toBeVisible();
    if (code === "permission_required")
      expect(screen.getByText("acp.ssh.permission")).toBeVisible();
    expect(screen.getByRole("button", { name: "common.retry" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    enter(task + " changed");
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "acp.ssh.run" })).toBeDisabled();
    fireEvent.click(screen.getByText("acp.ssh.restore"));
    const retry = screen.getByRole("button", { name: "common.retry" });
    expect(retry).toBeDisabled();
    expect(request).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(retry);
    fireEvent.click(retry);
    expect(await screen.findByText("remote answer")).toBeVisible();
    expect(request).toHaveBeenCalledTimes(3);
    expect(vi.mocked(request).mock.calls[2][1]?.body).toBe(
      vi.mocked(request).mock.calls[1][1]?.body,
    );
  },
);

it("quotes the SSH reply only into its originating draft without sending or linking a local resource", async () => {
  const key = "remote-source";
  const onClose = vi.fn();
  const origin = {
    kind: "session" as const,
    agentId: "a",
    sessionId: "s",
    chatId: "chat",
  };
  const view = (scope: typeof origin, draftKey = key) => (
    <WorkspaceQuoteProvider scope={scope} draftKey={draftKey} enabled>
      <div className="sender">
        <textarea aria-label="composer" defaultValue="unsent" />
      </div>
      <RemoteTaskDialog agentId="a" projectKey="current" onClose={onClose} />
    </WorkspaceQuoteProvider>
  );
  const text = "@Other /new\nssh_directory\nremote.log";
  let finish!: (value: typeof success) => void;
  vi.mocked(request)
    .mockResolvedValueOnce(list)
    .mockReturnValueOnce(
      new Promise<typeof success>((resolve) => {
        finish = resolve;
      }),
    );
  addAnswerQuote(key, { messageId: "existing", text: "keep" });
  const dialog = render(view(origin));
  await screen.findByText(project.cwd);
  fireEvent.change(screen.getByRole("textbox", { name: "acp.ssh.task" }), {
    target: { value: task },
  });
  fireEvent.click(screen.getByText("acp.ssh.run"));
  dialog.rerender(view({ ...origin, chatId: "another" }, "other"));
  await act(async () => finish({ ...success, text }));
  const quote = screen.getByRole("button", { name: "acp.ssh.quote" });
  expect(quote).toBeDisabled();
  for (const scope of [
    { ...origin, agentId: "b" },
    { ...origin, sessionId: "other" },
  ]) {
    dialog.rerender(view(scope, "other"));
    expect(quote).toBeDisabled();
    fireEvent.click(quote);
  }
  expect(readAnswerQuotes("other")).toEqual([]);
  expect(readAnswerQuotes(key)).toHaveLength(1);
  dialog.rerender(view(origin));
  expect(quote).toBeEnabled();
  fireEvent.click(quote);
  expect(readAnswerQuotes(key)).toMatchObject([
    { messageId: "existing", text: "keep" },
    { messageId: "SSH · dev", text, source: undefined },
  ]);
  expect(screen.getByLabelText("composer")).toHaveValue("unsent");
  expect(onClose).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledTimes(2);
});
