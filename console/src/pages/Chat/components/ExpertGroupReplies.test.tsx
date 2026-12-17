import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ugsciStylePreference } from "../../../utils/ugsciStylePreference";
import type { ExpertReplies } from "../expertReplies";
import { ExpertRetryContext } from "../expertRetry";
import { ExpertGroupReplies } from "./ExpertGroupReplies";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: unknown) =>
      typeof fallback === "string" ? fallback : key,
  }),
}));

vi.mock("../../../components/AgentAvatar", () => ({
  AgentAvatar: () => <span data-testid="expert-avatar" />,
}));

vi.mock("../../../api/modules/toolCalls", () => ({ toolCallsApi: {} }));
vi.mock("../../../utils/resolveBackendSessionId", () => ({
  resolveBackendSessionId: (id: string) => id,
}));

vi.mock("../../../stores/agentStore", () => ({
  useAgentStore: (selector: (state: unknown) => unknown) =>
    selector({ agents: [{ id: "qa", name: "QA" }] }),
}));

vi.mock("../../../utils/agentDisplayName", () => ({
  getAgentDisplayName: (agent: { name?: string }) => agent.name ?? "agent",
}));

vi.mock("./ChatModelRepairAction", () => ({
  ChatModelRepairAction: () => <button type="button">repair-model</button>,
}));

function expert(overrides: Partial<ExpertReplies> = {}): ExpertReplies {
  return {
    agentId: "qa",
    attempts: [
      {
        callId: "call-1",
        task: "检查日期与单位",
        status: "reply",
        text: "日期连续，单位为 t/d。",
        sourceVerified: true,
      },
    ],
    ...overrides,
  };
}

afterEach(() => {
  ugsciStylePreference.set("default");
});

describe("ExpertGroupReplies", () => {
  it("keeps the default card free of Minimax extras", () => {
    render(
      <ExpertGroupReplies expert={expert()} messageId="turn-1" finished />,
    );
    const region = screen.getByRole("region", { name: "QA" });
    expect(region.querySelector("[data-status]")).toBeNull();
    expect(within(region).queryByText("expertChat.attemptCount")).toBeNull();
    expect(within(region).queryByText("expertChat.sourceVerified")).toBeNull();
    expect(within(region).queryByText("expertChat.assignedTask")).toBeNull();
    expect(within(region).getByText("日期连续，单位为 t/d。")).toBeVisible();
  });

  it("keeps the default attempt count for repeated calls", () => {
    render(
      <ExpertGroupReplies
        expert={expert({
          attempts: [
            {
              callId: "call-1",
              task: "检查日期与单位",
              status: "reply",
              text: "第一次返回",
              sourceVerified: true,
            },
            {
              callId: "call-2",
              task: "检查日期与单位",
              status: "reply",
              text: "第二次返回",
              sourceVerified: true,
            },
          ],
        })}
        messageId="turn-1"
        finished
      />,
    );
    const region = screen.getByRole("region", { name: "QA" });
    expect(within(region).getByText("expertChat.attemptCount")).toBeVisible();
    expect(region.querySelector("[data-status]")).toBeNull();
  });

  describe("Minimax style", () => {
    beforeEach(() => {
      ugsciStylePreference.set("minimax");
    });

    it("shows the attempt count, verified source and reply status for one expert reply", () => {
      render(
        <ExpertGroupReplies expert={expert()} messageId="turn-1" finished />,
      );
      const region = screen.getByRole("region", { name: "QA" });
      expect(within(region).getByText("expertChat.attemptCount")).toBeVisible();
      expect(
        within(region).getByText("expertChat.sourceVerified"),
      ).toBeVisible();
      expect(region.querySelector('[data-status="reply"]')).not.toBeNull();
      expect(region.textContent).not.toMatch(/SESSION/);
    });

    it("keeps the assigned task available without exposing the coordination envelope", () => {
      render(
        <ExpertGroupReplies expert={expert()} messageId="turn-1" finished />,
      );
      const region = screen.getByRole("region", { name: "QA" });
      const summary = within(region).getByText("expertChat.assignedTask");
      expect(summary.closest("details")).not.toHaveAttribute("open");
      fireEvent.click(summary);
      expect(within(region).getByText("检查日期与单位")).toBeVisible();
    });

    it("marks an unverified empty reply and retries only that expert", async () => {
      const retry = vi.fn().mockResolvedValue(undefined);
      render(
        <ExpertRetryContext.Provider value={retry}>
          <ExpertGroupReplies
            expert={expert({
              attempts: [
                {
                  callId: "call-1",
                  task: "introduce yourself",
                  status: "empty",
                  text: "",
                },
              ],
            })}
            messageId="turn-card"
            finished
          />
        </ExpertRetryContext.Provider>,
      );
      const region = screen.getByRole("region", { name: "QA" });
      expect(region.querySelector('[data-status="empty"]')).not.toBeNull();
      expect(
        within(region).queryByText("expertChat.sourceVerified"),
      ).toBeNull();
      expect(within(region).getByText("expertChat.emptyReply")).toBeVisible();
      fireEvent.click(
        within(region).getByRole("button", { name: "expertChat.retryExpert" }),
      );
      await waitFor(() =>
        expect(retry).toHaveBeenCalledWith(
          "qa",
          "introduce yourself",
          "turn-card",
        ),
      );
      expect(
        within(region).getByRole("button", { name: "expertChat.retrySent" }),
      ).toBeDisabled();
    });

    it("marks a disabled provider reply and offers the model repair action", () => {
      render(
        <ExpertRetryContext.Provider
          value={vi.fn().mockResolvedValue(undefined)}
        >
          <ExpertGroupReplies
            expert={expert({
              attempts: [
                {
                  callId: "call-1",
                  task: "review",
                  status: "failed",
                  text: "",
                  providerDisabled: true,
                  disabledProviderId: "vendor-a",
                  sourceVerified: true,
                },
              ],
            })}
            messageId="turn-1"
            finished
          />
        </ExpertRetryContext.Provider>,
      );
      const region = screen.getByRole("region", { name: "QA" });
      expect(region.querySelector('[data-status="provider"]')).not.toBeNull();
      expect(
        within(region).getByText("expertChat.providerDisabledNamed"),
      ).toBeVisible();
      expect(
        within(region).getByRole("button", { name: "repair-model" }),
      ).toBeVisible();
    });
  });
});
