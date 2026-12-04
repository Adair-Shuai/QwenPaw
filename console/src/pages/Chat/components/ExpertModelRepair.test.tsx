import {
  act,
  cleanup,
  fireEvent,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { agentsApi } from "../../../api/modules/agents";
import { providerApi } from "../../../api/modules/provider";
import type { ProviderInfo } from "../../../api/types";
import { useAgentStore } from "../../../stores/agentStore";
import { renderWithProviders } from "../../../test/common_setup";
import { collectExpertReplies } from "../expertReplies";
import { ExpertRetryContext } from "../expertRetry";
import { ExpertGroupReplies } from "./ExpertGroupReplies";
import i18n from "../../../i18n";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAgentStore.setState({ agents: [], selectedAgent: "default" });
});

function renderModelFailure(disableAtSave = false) {
  const disabled = "ERROR: MODEL_PROVIDER_DISABLED\n[SESSION: qa-run]";
  const available = { provider_id: "available", model: "chat" };
  const providers = [
    {
      id: "available",
      name: "Available",
      enabled: true,
      require_api_key: false,
      models: [{ id: "chat", name: "Chat" }],
    },
  ] as ProviderInfo[];
  const list = vi
    .spyOn(providerApi, "listProviders")
    .mockResolvedValue(providers);
  const clear = vi
    .spyOn(agentsApi, "updateModelSettings")
    .mockResolvedValue({} as never);
  const set = vi
    .spyOn(providerApi, "setActiveLlm")
    .mockResolvedValue({ active_llm: available });
  const profile = vi
    .spyOn(agentsApi, "getAgent")
    .mockImplementation(
      async () =>
        ({ active_model: set.mock.calls.length ? available : null }) as Awaited<
          ReturnType<typeof agentsApi.getAgent>
        >,
    );
  const active = vi
    .spyOn(providerApi, "getActiveModels")
    .mockImplementation(async (params) => ({
      active_llm:
        params?.scope === "global" ||
        clear.mock.calls.length ||
        set.mock.calls.length
          ? available
          : { provider_id: "disabled", model: "old" },
    }));
  if (disableAtSave)
    list.mockResolvedValueOnce(providers).mockResolvedValue([]);
  useAgentStore.setState({
    selectedAgent: "default",
    agents: ["qa", "geo", "old", "untrusted"].map((id) => ({
      id,
      name: id,
      enabled: true,
      backend: "qwenpaw",
      description: "",
      workspace_dir: "",
    })),
  });
  const retry = vi.fn().mockResolvedValue(undefined);
  const output = [
    [
      "qa",
      "error",
      disableAtSave ? disabled : disabled + "\n[PROVIDER: opencode]",
    ],
    ["untrusted", "success", disabled],
    ["geo", "success", "[SESSION: geo]\n\n" + disabled],
    ["old", "success", "[SESSION: old]\n\n(No text content in response)"],
  ].flatMap(([id, state, text]) => {
    const tool = { name: "chat_with_agent", call_id: id };
    return [
      {
        id,
        type: "plugin_call",
        role: "assistant",
        status: "completed",
        content: [
          {
            type: "data",
            status: "completed",
            data: {
              ...tool,
              arguments: JSON.stringify({
                to_agent: id,
                text: "audit the original report",
              }),
            },
          },
        ],
      },
      {
        id: id + "-out",
        type: "plugin_call_output",
        role: "tool",
        status: "completed",
        content: [
          {
            type: "data",
            status: "completed",
            data: {
              ...tool,
              state,
              output: JSON.stringify([{ type: "text", text }]),
            },
          },
        ],
      },
    ];
  });
  const results = collectExpertReplies(
    output as Parameters<typeof collectExpertReplies>[0],
  );
  const view = renderWithProviders(
    <ExpertRetryContext.Provider value={retry}>
      {results.map((expert) => (
        <ExpertGroupReplies
          key={expert.agentId}
          expert={expert}
          messageId="audit-turn"
          finished
        />
      ))}
    </ExpertRetryContext.Provider>,
  );
  return {
    retry,
    clear,
    set,
    active,
    list,
    profile,
    view,
    providers,
    available,
  };
}

it("repairs only a correlated disabled-provider expert and waits for an explicit scoped retry", async () => {
  const model = renderModelFailure();
  expect(
    screen.getAllByRole("button", { name: i18n.t("expertChat.repairModel") }),
  ).toHaveLength(1);
  const qa = within(screen.getByRole("region", { name: "qa" }));
  expect(
    qa.getByText(
      i18n.t("expertChat.providerDisabledNamed", { provider: "opencode" }),
    ),
  ).toBeVisible();
  expect(
    within(screen.getByRole("region", { name: "old" })).getByText(
      i18n.t("expertChat.emptyReply"),
    ),
  ).toBeVisible();
  expect(model.list).not.toHaveBeenCalled();
  fireEvent.click(
    qa.getByRole("button", { name: i18n.t("expertChat.repairModel") }),
  );
  const modal = within(await screen.findByRole("dialog"));
  expect(
    await modal.findByText(
      i18n.t("expertChat.inheritModel", { model: "Available / Chat" }),
    ),
  ).toHaveAttribute(
    "title",
    i18n.t("expertChat.inheritModel", { model: "Available / Chat" }),
  );
  expect(model.clear).not.toHaveBeenCalled();
  fireEvent.click(modal.getByRole("button", { name: i18n.t("common.save") }));
  expect(await qa.findByText(i18n.t("expertChat.modelSaved"))).toBeVisible();
  expect(model.clear).toHaveBeenCalledExactlyOnceWith("qa", {
    active_model: null,
  });
  expect(model.set).not.toHaveBeenCalled();
  expect(model.retry).not.toHaveBeenCalled();
  fireEvent.click(
    qa.getByRole("button", { name: i18n.t("expertChat.retryExpert") }),
  );
  expect(model.retry).toHaveBeenCalledExactlyOnceWith(
    "qa",
    "audit the original report",
    "audit-turn",
  );
});

it("keeps model repair open when the saved expert model is no longer available", async () => {
  const model = renderModelFailure(true);
  expect(
    screen.getByText(i18n.t("expertChat.providerDisabledReason")),
  ).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: i18n.t("expertChat.repairModel") }),
  );
  const modal = within(await screen.findByRole("dialog"));
  await modal.findByText(
    i18n.t("expertChat.inheritModel", { model: "Available / Chat" }),
  );
  fireEvent.click(modal.getByRole("button", { name: i18n.t("common.save") }));
  expect(await modal.findByRole("alert")).toHaveTextContent(
    i18n.t("expertChat.modelVerificationFailed"),
  );
  expect(screen.queryByText(i18n.t("expertChat.modelSaved"))).toBeNull();
  expect(model.retry).not.toHaveBeenCalled();
});

it("can select an available model when the global model is disabled", async () => {
  const model = renderModelFailure();
  model.active.mockImplementation(async (params) => ({
    active_llm:
      params?.scope === "global" || !model.set.mock.calls.length
        ? { provider_id: "disabled", model: "old" }
        : model.available,
  }));
  fireEvent.click(
    screen.getByRole("button", { name: i18n.t("expertChat.repairModel") }),
  );
  const modal = within(await screen.findByRole("dialog"));
  const choice = await modal.findByRole("combobox");
  expect(
    modal.getByRole("button", { name: i18n.t("common.save") }),
  ).toBeDisabled();
  fireEvent.mouseDown(choice);
  fireEvent.click(await screen.findByText("Available / Chat"));
  fireEvent.click(modal.getByRole("button", { name: i18n.t("common.save") }));
  expect(
    await screen.findByText(i18n.t("expertChat.modelSaved")),
  ).toBeVisible();
  expect(model.set).toHaveBeenCalledExactlyOnceWith({
    scope: "agent",
    agent_id: "qa",
    ...model.available,
  });
  expect(model.clear).not.toHaveBeenCalled();
  expect(model.retry).not.toHaveBeenCalled();
});

it("verifies inheritance even if a concurrent expert override selects the same model", async () => {
  const model = renderModelFailure();
  model.profile.mockResolvedValue({ active_model: model.available } as Awaited<
    ReturnType<typeof agentsApi.getAgent>
  >);
  fireEvent.click(
    screen.getByRole("button", { name: i18n.t("expertChat.repairModel") }),
  );
  const modal = within(await screen.findByRole("dialog"));
  await modal.findByText(
    i18n.t("expertChat.inheritModel", { model: "Available / Chat" }),
  );
  fireEvent.click(modal.getByRole("button", { name: i18n.t("common.save") }));
  expect(await modal.findByRole("alert")).toHaveTextContent(
    i18n.t("expertChat.modelVerificationFailed"),
  );
  expect(model.profile).toHaveBeenCalledExactlyOnceWith("qa");
  expect(screen.queryByText(i18n.t("expertChat.modelSaved"))).toBeNull();
});

it("discards a late model save acknowledgement after the active owner changes", async () => {
  const model = renderModelFailure();
  let finish!: () => void;
  model.clear.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({} as never);
      }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: i18n.t("expertChat.repairModel") }),
  );
  const modal = within(await screen.findByRole("dialog"));
  await modal.findByText(
    i18n.t("expertChat.inheritModel", { model: "Available / Chat" }),
  );
  fireEvent.click(modal.getByRole("button", { name: i18n.t("common.save") }));
  expect(model.clear).toHaveBeenCalledTimes(1);
  act(() => {
    useAgentStore.setState({ selectedAgent: "elsewhere" });
  });
  await act(async () => finish());
  expect(model.list).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(i18n.t("expertChat.modelSaved"))).toBeNull();
  expect(model.retry).not.toHaveBeenCalled();
});
