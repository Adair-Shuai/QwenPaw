import { useLayoutEffect, useRef, useState } from "react";
import { Button, type FormInstance } from "antd";
import { Activity } from "lucide-react";
import { useTranslation } from "react-i18next";
import { acpApi } from "@/api/modules/acp";
import type { ACPConnectionResult } from "@/api/types";
import { useAgentStore } from "@/stores/agentStore";
import { matchesACPForm } from "./acpFormValues";
import styles from "./ACPDrawer.module.less";

type CheckStatus =
  | "saving"
  | "unsaved"
  | "readError"
  | "changed"
  | "running"
  | "interrupted"
  | "edited"
  | ACPConnectionResult;

interface ACPConnectionTestProps {
  agentId: string;
  runner: string;
  disabled: boolean;
  form: FormInstance<Record<string, unknown>>;
  flush: () => Promise<boolean>;
  formRevision: number;
}

export function ACPConnectionTest({
  agentId,
  runner,
  disabled,
  form,
  flush,
  formRevision,
}: ACPConnectionTestProps) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<CheckStatus | null>(null);
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    setStatus((previous) => (previous ? "edited" : null));
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [formRevision]);

  const check = async () => {
    const isCurrent = () =>
      useAgentStore.getState().selectedAgent === agentId &&
      form.getFieldValue("agentKey") === runner;
    if (disabled || pending.current || !isCurrent()) return;
    const controller = new AbortController();
    pending.current = controller;
    const current = () => !controller.signal.aborted && isCurrent();
    let verified = false;
    setStatus("saving");
    try {
      const saved = await flush();
      if (!current()) return;
      if (!saved) {
        setStatus("unsaved");
        return;
      }
      const effective = await acpApi.getACPTestConfig(runner, agentId);
      if (!current()) return;
      if (
        typeof effective.revision !== "string" ||
        !effective.revision ||
        !matchesACPForm(effective, form.getFieldsValue(true))
      ) {
        setStatus("changed");
        return;
      }
      verified = true;
      setStatus("running");
      const result = await acpApi.testACPConnection(
        runner,
        agentId,
        effective.revision,
        controller.signal,
      );
      if (!current()) return;
      if (
        result?.runner !== runner ||
        result.agent_id !== agentId ||
        typeof result.ok !== "boolean" ||
        result.ok !== (result.code === "ok") ||
        result.ok !== (result.stage === "completed")
      ) {
        setStatus("interrupted");
      } else if (result.code === "configuration_changed") {
        setStatus("changed");
      } else {
        setStatus(result);
      }
    } catch {
      if (current()) setStatus(verified ? "interrupted" : "readError");
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  };

  const busy = status === "saving" || status === "running";
  const result = typeof status === "object" ? status : null;
  const failed = Boolean(status && !busy && status !== "edited" && !result?.ok);
  const errorCode =
    runner === "codex" &&
    result?.proxy_source !== "remote" &&
    result?.code === "auth_required"
      ? "codex_auth_required"
      : result?.code;
  return (
    <section className={styles.test}>
      <div className={styles.testHeader}>
        <Button
          icon={<Activity size={16} />}
          disabled={disabled}
          loading={busy}
          onClick={() => void check()}
        >
          {t(status && !busy ? "acp.check.retry" : "acp.check.start", {
            runner,
          })}
        </Button>
        <span>{t("acp.check.scope", { agent: agentId, runner })}</span>
      </div>
      {status && (
        <div
          className={styles.testStatus}
          role={failed ? "alert" : "status"}
          data-state={failed ? "error" : result?.ok ? "success" : "pending"}
        >
          {(result || status === "running" || status === "interrupted") && (
            <span>{t("acp.check.verified")}</span>
          )}
          {typeof status === "string" && (
            <strong>{t(`acp.check.${status}`)}</strong>
          )}
          {result && (
            <>
              <strong>
                {t(`acp.check.stage.${result.stage}`)} ·{" "}
                {t(`acp.check.source.${result.proxy_source}`)}
              </strong>
              {!result.ok && (
                <span>
                  {t(`acp.check.error.${errorCode}`, {
                    defaultValue: t("acp.check.error.failed"),
                  })}
                </span>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
