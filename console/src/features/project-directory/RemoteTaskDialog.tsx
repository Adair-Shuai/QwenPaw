import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Button, Checkbox, Input, Select, Spin, Typography } from "antd";
import { Quote, RefreshCw, Server, Settings2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { acpApi } from "@/api/modules/acp";
import type { SSHProject, SSHTaskResult } from "@/api/types";
import { SharedModal } from "@/components/interaction/SharedModal";
import { useAgentStore } from "@/stores/agentStore";
import { getActiveSenderTextarea } from "@/pages/Chat/utils";
import { useWorkspaceQuotes } from "../files-workspace/workspaceQuotes";
import {
  readProjectPreferences,
  updateProjectPreferences,
} from "../session-settings/projectPreferences";
import styles from "./RemoteTaskDialog.module.less";

const ACPWorkspace = lazy(() => import("@/pages/Agent/ACP"));

type Attempt = {
  project: SSHProject;
  task: string;
  scope:
    | NonNullable<ReturnType<typeof useWorkspaceQuotes>>["scope"]
    | undefined;
  receipt: SSHTaskResult;
  listing: number;
};

// Only verified pre-dispatch failures can be retried without checking the host.
// Never infer task status from the remote agent's prose or transport errors.
function taskFailure(code: string) {
  switch (code) {
    case "configuration_changed":
    case "disabled":
      return { key: "acp.ssh.changed", stale: true };
    case "busy":
      return { key: "acp.ssh.busy" };
    case "ssh_directory":
    case "ssh_missing":
    case "ssh_command":
    case "ssh_handshake":
    case "mcp_unavailable":
    case "invalid_proxy":
    case "protocol_mismatch":
    case "command_not_found":
      return { key: `acp.check.error.${code}` };
    case "permission_required":
      return { key: "acp.ssh.permission", uncertain: true };
    case "timeout":
    case "empty_response":
    case "auth_required":
    case "internal_error":
    case "ssh_incomplete":
      return { key: `acp.check.error.${code}`, uncertain: true };
    default:
      return { key: "acp.check.error.ssh_unknown", uncertain: true };
  }
}

export default function RemoteTaskDialog({
  agentId,
  projectKey,
  onClose,
}: {
  agentId: string;
  projectKey: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [projects, setProjects] = useState<SSHProject[]>([]);
  const [runner, setRunner] = useState(
    () => readProjectPreferences(projectKey).remoteRunner,
  );
  const [task, setTask] = useState("");
  const [editing, setEditing] = useState<{ runner?: string }>();
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [readFailed, setReadFailed] = useState(false);
  const [attempt, setAttempt] = useState<Attempt>();
  const [confirmed, setConfirmed] = useState(false);
  const [quoteFailed, setQuoteFailed] = useState(false);
  const [listingId, setListingId] = useState(0);
  const workspace = useWorkspaceQuotes();
  const active = useAgentStore((s) => s.selectedAgent === agentId);
  const result = attempt?.receipt;
  const origin = attempt?.scope;
  const sameChat =
    origin &&
    workspace &&
    active &&
    origin.agentId === agentId &&
    workspace.scope.agentId === origin.agentId &&
    workspace.scope.sessionId === origin.sessionId &&
    workspace.scope.chatId === origin.chatId;
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const project = projects.find((item) => item.runner === runner);
  const failure = result && !result.ok ? taskFailure(result.code) : null;
  const stale = failure?.stale && listingId === attempt?.listing;
  const moved =
    attempt &&
    project &&
    (attempt.project.host !== project.host ||
      attempt.project.cwd !== project.cwd);
  const revised =
    failure &&
    attempt &&
    project &&
    !stale &&
    (failure.stale || moved || attempt.project.revision !== project.revision);
  const review = failure?.uncertain || revised;
  const retry = failure && !moved && task === attempt?.task;
  const action = t(retry ? "common.retry" : "acp.ssh.run");
  const blocked =
    !active ||
    busy ||
    loading ||
    !project ||
    !task.trim() ||
    stale ||
    (origin && !sameChat) ||
    (result && result.agent_id !== agentId) ||
    (review && !confirmed) ||
    (result?.ok && task === attempt?.task) ||
    (failure && result?.runner !== project.runner);

  useEffect(() => () => pending.current?.abort(), []);

  useEffect(() => {
    if (editing) return;
    const controller = new AbortController();
    setLoading(true);
    setReadFailed(false);
    setConfirmed(false);
    void acpApi
      .listSSHProjects(agentId, controller.signal)
      .then((listing) => {
        if (controller.signal.aborted) return;
        if (listing.agent_id !== agentId) throw new Error("Agent changed");
        setProjects(listing.projects);
        setListingId((id) => id + 1);
        setRunner(
          (previous) =>
            previous ||
            (listing.projects.length === 1
              ? listing.projects[0].runner
              : undefined),
        );
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setProjects([]);
        setReadFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [agentId, editing, refresh]);

  const quoteReply = () => {
    if (
      !sameChat ||
      !result?.ok ||
      !result.text ||
      useAgentStore.getState().selectedAgent !== agentId
    )
      return;
    // SSH output is an excerpt. It has no local file or terminal to navigate to.
    if (!workspace.addAnswer(`SSH · ${result.runner}`, result.text)) {
      setQuoteFailed(true);
      return;
    }
    onClose();
    getActiveSenderTextarea()?.focus();
  };

  const submit = async () => {
    if (
      !project ||
      pending.current ||
      blocked ||
      useAgentStore.getState().selectedAgent !== agentId
    )
      return;
    const controller = new AbortController();
    const submission = {
      project,
      task,
      scope: workspace?.scope,
      listing: listingId,
    };
    pending.current = controller;
    setBusy(true);
    setConfirmed(false);
    setQuoteFailed(false);
    try {
      const receipt = await acpApi.runSSHTask(
        agentId,
        project,
        task,
        controller.signal,
      );
      if (
        controller.signal.aborted ||
        useAgentStore.getState().selectedAgent !== agentId
      )
        return;
      if (
        receipt.agent_id !== agentId ||
        receipt.runner !== project.runner ||
        receipt.ok !== (receipt.code === "ok") ||
        (receipt.ok && !receipt.text?.trim())
      ) {
        throw new Error("Invalid SSH response");
      }
      if (receipt.ok)
        updateProjectPreferences(projectKey, { remoteRunner: project.runner });
      setAttempt({ ...submission, receipt });
    } catch {
      if (!controller.signal.aborted)
        setAttempt({
          ...submission,
          receipt: {
            ok: false,
            agent_id: agentId,
            runner: project.runner,
            code: "ssh_unknown",
          },
        });
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  return (
    <SharedModal
      open
      title={t("acp.ssh.task")}
      width={editing ? 900 : 560}
      closable={!busy && !editing}
      keyboard={!busy && !editing}
      maskClosable={false}
      onCancel={onClose}
      footer={null}
    >
      {editing ? (
        <div className={styles.editor}>
          <Suspense fallback={<Spin />}>
            <ACPWorkspace
              embedded
              sshProject={{
                agentId,
                runner: editing.runner,
                onReturn: (next) => {
                  if (next && !failure) setRunner(next);
                  setLoading(true);
                  setEditing(undefined);
                },
              }}
            />
          </Suspense>
        </div>
      ) : (
        <div className={styles.body}>
          <div className={styles.toolbar}>
            <Select
              aria-label={t("acp.ssh.remote")}
              placeholder={t("acp.ssh.remote")}
              loading={loading}
              value={project?.runner}
              disabled={busy || loading || !projects.length || !!failure}
              options={projects.map((item) => ({
                label: item.runner,
                value: item.runner,
              }))}
              onChange={(value) => {
                if (failure) return;
                setRunner(value);
                setAttempt(undefined);
                setQuoteFailed(false);
              }}
            />
            <Button
              disabled={busy || loading}
              aria-label={t("common.refresh")}
              title={t("common.refresh")}
              icon={<RefreshCw size={15} />}
              onClick={() => setRefresh((n) => n + 1)}
            />
            <Button
              disabled={busy || loading}
              icon={<Settings2 size={15} />}
              onClick={() =>
                setEditing({ runner: failure ? result?.runner : project?.runner })
              }
            >
              {t(project || failure ? "acp.editTitle" : "acp.create")}
            </Button>
          </div>
          {readFailed ? (
            <span role="alert">{t("acp.loadError")}</span>
          ) : !loading && runner && !project ? (
            <div className={styles.feedback}>
              <span role="alert">{t("acp.ssh.missing", { runner })}</span>
              {!failure && (
                <Button
                  size="small"
                  disabled={busy}
                  onClick={() => setEditing({ runner })}
                >
                  {t("acp.editTitle")} · {runner}
                </Button>
              )}
            </div>
          ) : !loading && !projects.length ? (
            <span>{t("acp.ssh.empty")}</span>
          ) : (
            project && (
              <div className={styles.destination}>
                <strong>
                  <Server size={15} /> {project.host}
                </strong>
                <code>{project.cwd}</code>
              </div>
            )
          )}
          <Input.TextArea
            autoFocus
            aria-label={t("acp.ssh.task")}
            placeholder={t("acp.ssh.placeholder")}
            value={task}
            maxLength={16000}
            disabled={busy}
            autoSize={{ minRows: 4, maxRows: 8 }}
            onChange={(event) => {
              setTask(event.target.value);
              setConfirmed(false);
            }}
          />
          <small>{t("acp.ssh.scope")}</small>
          {!busy &&
            result &&
            attempt &&
            (result.ok ? (
              <div role="status">
                <strong>{t("acp.ssh.reply")}</strong>
                <Typography.Paragraph
                  className={styles.text}
                  copyable={{ text: result.text }}
                >
                  {result.text}
                </Typography.Paragraph>
                {origin && (
                  <Button
                    disabled={!sameChat}
                    icon={<Quote size={14} />}
                    onClick={quoteReply}
                  >
                    {t("acp.ssh.quote")}
                  </Button>
                )}
                {quoteFailed && (
                  <div role="alert">{t("chat.answerQuote.limit")}</div>
                )}
              </div>
            ) : (
              failure && (
                <div className={styles.feedback}>
                  {(!failure.stale || stale) && (
                    <span role="alert">{t(failure.key)}</span>
                  )}
                  {moved && (
                    <code>
                      {t("acp.ssh.previous")} · {attempt.project.host} ·{" "}
                      {attempt.project.cwd}
                    </code>
                  )}
                  {revised && (
                    <span role="status">{t("acp.ssh.reloaded")}</span>
                  )}
                  {failure.uncertain && (
                    <span role="alert">{t("acp.ssh.uncertain")}</span>
                  )}
                  {review && project && !loading && (
                    <Checkbox
                      checked={confirmed}
                      onChange={(event) => setConfirmed(event.target.checked)}
                    >
                      {t(
                        failure.uncertain
                          ? "acp.ssh.confirmRemote"
                          : "acp.ssh.confirmTarget",
                      )}
                    </Checkbox>
                  )}
                  {task !== attempt.task && (
                    <Button
                      size="small"
                      onClick={() => {
                        setTask(attempt.task);
                        setConfirmed(false);
                      }}
                    >
                      {t("acp.ssh.restore")}
                    </Button>
                  )}
                </div>
              )
            ))}
          <div className={styles.actions}>
            <Button disabled={busy} onClick={onClose}>
              {t("common.close")}
            </Button>
            <Button
              type="primary"
              aria-label={action}
              aria-busy={busy}
              loading={busy}
              disabled={!!blocked}
              onClick={() => void submit()}
            >
              {action}
            </Button>
          </div>
        </div>
      )}
    </SharedModal>
  );
}
