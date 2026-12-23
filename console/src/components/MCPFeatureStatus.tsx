import { useEffect, useRef, useState } from "react";
import { Alert, Button, Space } from "antd";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { request } from "@/api/request";
import { useAppMessage } from "@/hooks/useAppMessage";
import { subscribeToMCPPluginChanges } from "@/utils/pluginChangeEvents";

const OFFICIAL_PLUGINS = "/market?tab=plugins&view=official";

export type MCPReadiness = "checking" | "ready" | "blocked" | "unknown";

/** Read-only recovery UI. Only the official page can initiate an online install. */
export function MCPFeatureStatus({
  agentId,
  active = true,
  refreshKey,
  onReadinessChange,
}: {
  agentId: string;
  active?: boolean;
  refreshKey?: unknown;
  onReadinessChange?: (state: MCPReadiness) => void;
}) {
  const { t } = useTranslation();
  const { modal } = useAppMessage();
  const navigate = useNavigate();
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<MCPReadiness>("checking");
  const lastFailure = useRef("");
  const title = t("mcpFeature.required");
  const description = t("mcpFeature.unavailable");
  const okText = t("mcpFeature.openOfficial");
  const cancelText = t("mcpFeature.later");

  useEffect(
    () => subscribeToMCPPluginChanges(() => setRevision((n) => n + 1)),
    [],
  );
  useEffect(() => {
    if (!active) return;
    const update = (next: MCPReadiness) => {
      setState(next);
      onReadinessChange?.(next);
    };
    const controller = new AbortController();
    let dialog: { destroy: () => void } | undefined;
    update("checking");
    request<{ available: boolean; status: string; diagnostics: string[] }>(
      "/mcp-plugin",
      {
        headers: { "X-Agent-Id": agentId },
        signal: controller.signal,
      },
    )
      .then((state) => {
        if (controller.signal.aborted) return;
        if (typeof state?.available !== "boolean") {
          update("unknown");
          return;
        }
        update(state.available ? "ready" : "blocked");
        if (state.available) {
          lastFailure.current = "";
          return;
        }
        const key = JSON.stringify([agentId, state.status, state.diagnostics]);
        if (lastFailure.current === key) return;
        lastFailure.current = key;
        dialog = modal.confirm({
          title,
          content: description,
          okText,
          cancelText,
          onOk: () => navigate(OFFICIAL_PLUGINS),
        });
      })
      .catch(() => {
        // A failed request does not prove that a plugin needs reinstalling.
        if (!controller.signal.aborted) update("unknown");
      });
    return () => {
      controller.abort();
      dialog?.destroy();
    };
  }, [
    active,
    agentId,
    revision,
    refreshKey,
    onReadinessChange,
    modal,
    navigate,
    title,
    description,
    okText,
    cancelText,
  ]);

  if (!active || (state !== "blocked" && state !== "unknown")) return null;
  return (
    <Alert
      showIcon
      type="warning"
      message={state === "blocked" ? description : t("mcpFeature.checkFailed")}
      action={
        <Space wrap>
          {state === "blocked" && (
            <Button size="small" onClick={() => navigate(OFFICIAL_PLUGINS)}>
              {t("mcpFeature.manage")}
            </Button>
          )}
          <Button size="small" onClick={() => setRevision((n) => n + 1)}>
            {t("mcpFeature.recheck")}
          </Button>
        </Space>
      }
    />
  );
}
