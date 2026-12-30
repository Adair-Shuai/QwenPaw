import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Modal } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ACPAgentConfig, ACPConnectionResult } from "@/api/types";
import { useAgentStore } from "@/stores/agentStore";
import ACPPage from "./index";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  modal: { confirm: vi.fn() },
  message: { destroy: vi.fn(), error: vi.fn(), success: vi.fn() },
}));
vi.mock("@agentscope-ai/design", () => import("antd"));
vi.mock("@/api/request", () => ({ request: mocks.request }));
vi.mock("@/api", async () => ({
  default: (await import("@/api/modules/acp")).acpApi,
}));
vi.mock("@/hooks/useAppMessage", () => ({ useAppMessage: () => mocks }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "zh" } }),
}));

const initial: ACPAgentConfig = {
  enabled: true,
  command: "npx",
  args: ["-y", "@zed-industries/codex-acp"],
  env: { HTTPS_PROXY: "http://proxy.test:9000", OTHER: " keep " },
  trusted: false,
  tool_parse_mode: "call_detail",
};
const success: ACPConnectionResult = {
  agent_id: "default",
  runner: "codex",
  code: "ok",
  ok: true,
  stage: "completed",
  proxy_source: "runner",
};
const failure: ACPConnectionResult = {
  ...success,
  ok: false,
  code: "timeout",
  stage: "prompt",
};
let stored: ACPAgentConfig;
const post = vi.fn();
const save = vi.fn();
const verified = vi.fn();

async function openEditor() {
  render(
    <MemoryRouter>
      <ACPPage embedded />
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(screen.getByRole("switch", { name: /codex/ })).toBeChecked(),
  );
  fireEvent.click(screen.getByRole("button", { name: "codex" }));
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "acp.check.start" }),
    ).toBeEnabled(),
  );
}

describe("ACP connection settings and diagnostics", () => {
  beforeEach(() => {
    useAgentStore.setState({ selectedAgent: "default" });
    stored = initial;
    save.mockReset().mockImplementation((next) => {
      stored = next;
      return next;
    });
    verified
      .mockReset()
      .mockImplementation(() => ({ ...stored, revision: "saved-v1" }));
    post.mockReset().mockResolvedValue(success);
    mocks.request
      .mockReset()
      .mockImplementation(async (path: string, options: RequestInit) => {
        if (path === "/mcp-plugin")
          return { available: true, status: "active" };
        if (path === "/config/acp?with_revision=true")
          return { agents: { codex: stored } };
        if (path === "/config/acp/codex" && options.method === "PUT")
          return save(JSON.parse(String(options.body)), options.headers);
        if (path === "/config/acp/codex?with_revision=true")
          return verified(options.headers);
        if (path === "/config/acp/codex/test" && options.method === "POST")
          return post(options);
        throw new Error("Unexpected request");
      });
  });

  it("saves only this runner's proxy, verifies the saved revision and retries the failed model check once", async () => {
    await openEditor();
    post.mockResolvedValueOnce(failure);
    fireEvent.click(screen.getByText("network.modeCustom"));
    fireEvent.change(await screen.findByLabelText("acp.proxyUrl"), {
      target: { value: "http://127.0.0.1:7897" },
    });
    const test = screen.getByText("acp.check.start");
    fireEvent.click(test);
    fireEvent.click(test);
    expect(await screen.findByText("acp.check.error.timeout")).toBeVisible();
    expect(screen.getByText("acp.check.verified")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "acp.check.stage.prompt",
    );
    expect(screen.queryByText(/acp.check.stage.completed/)).toBeNull();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        ...initial,
        proxy_mode: "custom",
        custom_proxy_url: "http://127.0.0.1:7897",
      }),
      { "X-Agent-Id": "default" },
    );
    expect(verified).toHaveBeenCalledWith({ "X-Agent-Id": "default" });
    expect(save.mock.invocationCallOrder[0]).toBeLessThan(
      verified.mock.invocationCallOrder[0],
    );
    expect(verified.mock.invocationCallOrder[0]).toBeLessThan(
      post.mock.invocationCallOrder[0],
    );
    expect(post).toHaveBeenCalledOnce();
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({
        body: JSON.stringify({ revision: "saved-v1" }),
        headers: { "X-Agent-Id": "default" },
        retries: 0,
      }),
    );
    fireEvent.click(screen.getByText("network.modeDisabled"));
    expect(screen.queryByText("acp.check.error.timeout")).toBeNull();
    fireEvent.click(screen.getByText("acp.check.retry"));
    expect(await screen.findByText(/acp.check.stage.completed/)).toBeVisible();
    expect(stored.proxy_mode).toBe("disabled");
    expect(stored.custom_proxy_url).toBe("http://127.0.0.1:7897");
    expect(stored.env).toEqual(initial.env);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("checks the saved SSH destination and blocks a probe after a host change", async () => {
    stored = {
      ...initial,
      ssh: { host: "dev", cwd: "/srv/example" },
      env: {},
    };
    await openEditor();
    const host = await screen.findByLabelText("acp.ssh.host");
    fireEvent.change(host, { target: { value: "-oConnectTimeout=1" } });
    fireEvent.click(screen.getByText("acp.check.start"));
    await waitFor(() =>
      expect(screen.getByText("acp.ssh.invalidHost")).toBeVisible(),
    );
    expect(await screen.findByText("acp.check.unsaved")).toBeVisible();
    expect(post).not.toHaveBeenCalled();
    fireEvent.change(host, { target: { value: "alice@build" } });
    verified.mockImplementationOnce(() => ({
      ...stored,
      ssh: { host: "other", cwd: "/srv/example" },
      revision: "old",
    }));
    fireEvent.click(screen.getByText("acp.check.retry"));
    expect(await screen.findByText("acp.check.changed")).toBeVisible();
    expect(post).not.toHaveBeenCalled();
    expect(stored.ssh).toEqual({ host: "alice@build", cwd: "/srv/example" });
    post.mockResolvedValueOnce({ ...success, proxy_source: "remote" });
    fireEvent.click(screen.getByText("acp.check.retry"));
    expect(await screen.findByText(/acp.check.source.remote/)).toBeVisible();
    expect(post).toHaveBeenCalledOnce();
  });

  it("prevents probes after invalid input, failed saves and mismatched readback", async () => {
    await openEditor();
    fireEvent.click(screen.getByText("network.modeCustom"));
    const input = await screen.findByLabelText("acp.proxyUrl");
    fireEvent.change(input, { target: { value: "http://127.0.0.1:99999" } });
    fireEvent.click(screen.getByText("acp.check.start"));
    expect(await screen.findByText("acp.check.unsaved")).toBeVisible();
    expect(save).not.toHaveBeenCalled();
    save.mockRejectedValueOnce(new Error("offline"));
    fireEvent.change(input, { target: { value: "http://127.0.0.1:7897" } });
    fireEvent.click(screen.getByText("acp.check.retry"));
    expect(await screen.findByText("acp.check.unsaved")).toBeVisible();
    expect(save).toHaveBeenCalledOnce();
    expect(verified).not.toHaveBeenCalled();
    verified.mockResolvedValueOnce({ ...initial, revision: "other-tab" });
    fireEvent.click(screen.getByText("acp.check.retry"));
    expect(await screen.findByText("acp.check.changed")).toBeVisible();
    expect(post).not.toHaveBeenCalled();
  });

  it("ignores stale results after edits and agent changes and never classifies arbitrary error text", async () => {
    await openEditor();
    let settle!: (value: ACPConnectionResult) => void;
    post.mockReturnValueOnce(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    fireEvent.click(screen.getByText("acp.check.start"));
    await screen.findByText("acp.check.running");
    fireEvent.click(screen.getByText("network.modeDisabled"));
    expect(post.mock.calls[0][0].signal.aborted).toBe(true);
    await act(async () => settle(success));
    expect(screen.queryByText(/acp.check.stage.completed/)).toBeNull();
    post.mockRejectedValueOnce(new Error("timeout auth_required"));
    fireEvent.click(screen.getByText("acp.check.retry"));
    expect(await screen.findByText("acp.check.interrupted")).toBeVisible();
    expect(screen.queryByText("acp.check.error.timeout")).toBeNull();
    post.mockResolvedValueOnce({
      ...failure,
      code: "auth_required",
      stage: "session",
    });
    fireEvent.click(screen.getByText("acp.check.retry"));
    expect(
      await screen.findByText("acp.check.error.codex_auth_required"),
    ).toBeVisible();
    post.mockReturnValueOnce(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    fireEvent.click(screen.getByText("acp.check.retry"));
    await screen.findByText("acp.check.running");
    act(() => useAgentStore.setState({ selectedAgent: "alternate" }));
    await act(async () => settle(failure));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "codex" })).toBeVisible(),
    );
    fireEvent.click(screen.getByRole("button", { name: "codex" }));
    expect(await screen.findByText("acp.check.start")).toBeVisible();
    expect(screen.queryByText("acp.check.error.timeout")).toBeNull();
    expect(post).toHaveBeenCalledTimes(4);
  });

  it("upgrades the legacy Codex command only on request while preserving runner settings", async () => {
    await openEditor();
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("acp.upgradeAdapter"));
    fireEvent.click(screen.getByText("acp.check.start"));
    expect(await screen.findByText(/acp.check.stage.completed/)).toBeVisible();
    expect(stored).toMatchObject({
      ...initial,
      args: ["-y", "@agentclientprotocol/codex-acp"],
    });
    expect(screen.queryByText("acp.upgradeAdapter")).toBeNull();
    fireEvent.change(document.querySelector("textarea#argsText")!, {
      target: { value: "-y\n@zed-industries/codex-acp\n--custom-flag" },
    });
    expect(screen.queryByText("acp.upgradeAdapter")).toBeNull();
  });

  it("pins the profile revision across autosaves and blocks a stale connection test", async () => {
    const regular = mocks.request.getMockImplementation()!;
    mocks.request.mockImplementation(
      async (path: string, options: RequestInit) => {
        if (path === "/config/acp?with_revision=true") {
          return { agents: { codex: stored }, config_revision: "first" };
        }
        return regular(path, options);
      },
    );
    save.mockImplementationOnce((next) => {
      stored = next;
      return { ...next, config_revision: "second" };
    });
    await openEditor();
    fireEvent.click(screen.getByText("network.modeDisabled"));
    fireEvent.click(screen.getByText("acp.check.start"));
    await screen.findByText(/acp.check.stage.completed/);
    expect(save.mock.calls[0][1]["If-Match"]).toBe('"first"');
    stored = { ...stored, command: "other-tab" };
    save.mockRejectedValueOnce(
      Object.assign(new Error("private"), { status: 412 }),
    );
    fireEvent.click(screen.getByText("acp.proxyInherit"));
    fireEvent.click(screen.getByText("acp.check.retry"));
    await screen.findByText("acp.check.unsaved");
    expect(save.mock.calls[1][1]["If-Match"]).toBe('"second"');
    expect(stored.command).toBe("other-tab");
    expect(mocks.message.error).toHaveBeenCalledWith("acp.check.changed");
    expect(post).toHaveBeenCalledOnce();
    expect(verified).toHaveBeenCalledOnce();
    expect(screen.queryByText(/private/)).toBeNull();
  });

  it("uses the reserved runner route and guards toggles and deletion with the latest revision", async () => {
    const key = "node-runtime";
    const runner = "/config/acp/runners/node-runtime";
    let removed = false;
    const remove = vi.fn();
    mocks.request.mockImplementation(
      async (path: string, options: RequestInit) => {
        if (path === "/mcp-plugin")
          return { available: true, status: "active" };
        if (path === "/config/acp?with_revision=true") {
          return {
            agents: removed ? {} : { [key]: stored },
            config_revision: "v1",
          };
        }
        if (path === runner && options.method === "PUT") {
          stored = save(JSON.parse(String(options.body)), options.headers);
          return { ...stored, config_revision: "v2" };
        }
        if (path === "/config/acp" && options.method === "PUT") {
          removed = true;
          remove(JSON.parse(String(options.body)), options.headers);
          return { agents: {}, config_revision: "v3" };
        }
        throw new Error("Unexpected route " + path);
      },
    );
    render(
      <MemoryRouter>
        <ACPPage embedded />
      </MemoryRouter>,
    );
    const toggle = await screen.findByRole("switch", { name: /node-runtime/ });
    await waitFor(() => expect(toggle).toBeChecked());
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).not.toBeChecked());
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false }),
      { "X-Agent-Id": "default", "If-Match": '"v1"' },
    );
    fireEvent.click(screen.getByRole("button", { name: key }));
    const confirm = vi.spyOn(Modal, "confirm").mockImplementation(() => ({
      destroy: vi.fn(),
      update: vi.fn(),
    }));
    try {
      fireEvent.click(await screen.findByText("common.delete"));
      const onOk = confirm.mock.calls[0][0].onOk!;
      await act(async () => {
        await onOk();
      });
      expect(remove).toHaveBeenCalledWith(
        { agents: {} },
        { "X-Agent-Id": "default", "If-Match": '"v2"' },
      );
      expect(screen.queryByRole("button", { name: key })).toBeNull();
      expect(
        mocks.request.mock.calls.some(
          ([path]) => path === "/config/acp/node-runtime",
        ),
      ).toBe(false);
    } finally {
      confirm.mockRestore();
    }
  });
});
