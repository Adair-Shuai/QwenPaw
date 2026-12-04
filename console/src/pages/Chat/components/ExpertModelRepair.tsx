import { Button, Modal, Select } from "antd";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getApiToken, getApiUrl } from "../../../api/config";
import { agentsApi } from "../../../api/modules/agents";
import { providerApi } from "../../../api/modules/provider";
import type { ModelSlotConfig } from "../../../api/types";
import { useAgentStore } from "../../../stores/agentStore";
import {
  buildEligibleProviders,
  modelSlotLabel,
} from "../ModelSelector/modelSelectorModels";

async function readModels(agentId: string) {
  const [providers, effective, global] = await Promise.all([
    providerApi.listProviders(),
    providerApi.getActiveModels({ scope: "effective", agent_id: agentId }),
    providerApi.getActiveModels({ scope: "global" }),
  ]);
  const eligible = buildEligibleProviders(providers);
  const choices = eligible.flatMap((provider) =>
    provider.models.map((model) => ({
      slot: { provider_id: provider.id, model: model.id },
      label: provider.name + " / " + (model.name || model.id),
    })),
  );
  const available = (slot: ModelSlotConfig | null) =>
    choices.some(
      (choice) =>
        choice.slot.provider_id === slot?.provider_id &&
        choice.slot.model === slot.model,
    );
  return {
    choices,
    current: effective.active_llm,
    currentLabel: modelSlotLabel(providers, effective.active_llm),
    global: available(global.active_llm) ? global.active_llm : null,
    globalLabel: modelSlotLabel(providers, global.active_llm),
    available,
  };
}

/** Both private and group cards edit the named expert's primary model in place. */
export function ExpertModelRepair({
  agentId,
  name,
  onClose,
  onSaved,
}: {
  agentId: string;
  name: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [models, setModels] =
    useState<Awaited<ReturnType<typeof readModels>>>();
  const [selection, setSelection] = useState<string>();
  const [error, setError] = useState<string>();
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const guard = useRef<() => boolean>(() => false);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const token = getApiToken();
    const api = getApiUrl("/models");
    const route = window.location.href;
    const owner = useAgentStore.getState().selectedAgent;
    let mounted = true;
    const isCurrent = () =>
      mounted &&
      token === getApiToken() &&
      api === getApiUrl("/models") &&
      route === window.location.href &&
      owner === useAgentStore.getState().selectedAgent;
    const invalidate = () => {
      mounted = false;
      close.current();
    };
    const stop = useAgentStore.subscribe((state, previous) => {
      if (state.selectedAgent !== previous.selectedAgent) invalidate();
    });
    const checkSession = () => {
      if (!isCurrent()) invalidate();
    };
    window.addEventListener("qwenpaw:auth-changed", invalidate);
    window.addEventListener("storage", checkSession);
    window.addEventListener("popstate", checkSession);
    guard.current = isCurrent;
    busy.current = false;
    setSaving(false);
    setModels(undefined);
    setSelection(undefined);
    setError(undefined);
    void readModels(agentId)
      .then((result) => {
        if (!isCurrent()) return;
        setModels(result);
        if (result.global) setSelection("global");
      })
      .catch(() => {
        if (isCurrent()) setError("models.agentRuntimeLoadFailed");
      });
    return () => {
      mounted = false;
      stop();
      window.removeEventListener("qwenpaw:auth-changed", invalidate);
      window.removeEventListener("storage", checkSession);
      window.removeEventListener("popstate", checkSession);
    };
  }, [agentId, reload]);

  async function save() {
    const isCurrent = guard.current;
    if (!models || !selection || busy.current || !isCurrent()) return;
    const member = useAgentStore
      .getState()
      .agents.find((agent) => agent.id === agentId);
    if (
      !member?.enabled ||
      member.available_in_chat === false ||
      (member.backend && member.backend !== "qwenpaw")
    ) {
      setError("expertChat.modelTargetUnavailable");
      return;
    }
    const inherit = selection === "global";
    const slot = inherit
      ? models.global
      : models.choices.find(
          (choice) => JSON.stringify(choice.slot) === selection,
        )?.slot;
    if (!slot) return;
    busy.current = true;
    setSaving(true);
    setError(undefined);
    try {
      if (inherit)
        await agentsApi.updateModelSettings(agentId, { active_model: null });
      else
        await providerApi.setActiveLlm({
          scope: "agent",
          agent_id: agentId,
          ...slot,
        });
      if (!isCurrent()) return;
      const [verified, profile] = await Promise.all([
        readModels(agentId),
        agentsApi.getAgent(agentId),
      ]);
      if (!isCurrent()) return;
      setModels(verified);
      const expected = inherit ? verified.global : slot;
      const scopeMatches = inherit
        ? profile.active_model === null
        : profile.active_model?.provider_id === slot.provider_id &&
          profile.active_model?.model === slot.model;
      if (
        !scopeMatches ||
        !expected ||
        !verified.available(verified.current) ||
        verified.current?.provider_id !== expected.provider_id ||
        verified.current.model !== expected.model
      ) {
        setSelection(verified.global ? "global" : undefined);
        setError("expertChat.modelVerificationFailed");
        return;
      }
      useAgentStore
        .getState()
        .updateAgent(agentId, { active_model: inherit ? null : slot });
      onSaved();
    } catch {
      if (isCurrent()) setError("modelSelector.agentSettingsSaveFailed");
    } finally {
      if (isCurrent()) {
        busy.current = false;
        setSaving(false);
      }
    }
  }

  return (
    <Modal
      open
      title={t("expertChat.repairTitle", { name })}
      onCancel={onClose}
      onOk={() => void save()}
      confirmLoading={saving}
      okText={t("common.save")}
      cancelText={t("common.cancel")}
      okButtonProps={{ disabled: !models || !selection || saving }}
    >
      <p>{t("expertChat.repairScope", { name })}</p>
      {models ? (
        <>
          <p>
            {t("expertChat.currentModel", {
              model:
                models.currentLabel || t("modelSelector.noConfiguredModels"),
            })}
          </p>
          <Select
            aria-label={t("models.primaryModel")}
            style={{ width: "100%" }}
            value={selection}
            disabled={saving}
            onChange={setSelection}
            placeholder={t("modelSelector.selectModel")}
            notFoundContent={t("modelSelector.noConfiguredModels")}
            options={[
              ...(models.global
                ? [
                    {
                      value: "global",
                      label: t("expertChat.inheritModel", {
                        model: models.globalLabel,
                      }),
                    },
                  ]
                : []),
              ...models.choices.map((choice) => ({
                value: JSON.stringify(choice.slot),
                label: choice.label,
              })),
            ]}
          />
          {!models.choices.length && (
            <p role="status">{t("expertChat.noRepairModels")}</p>
          )}
        </>
      ) : (
        !error && <p role="status">{t("common.loading")}</p>
      )}
      {error && (
        <div role="alert">
          {t(error)}{" "}
          <Button
            type="link"
            disabled={saving}
            onClick={() => setReload((count) => count + 1)}
          >
            {t("common.retry")}
          </Button>
        </div>
      )}
    </Modal>
  );
}
