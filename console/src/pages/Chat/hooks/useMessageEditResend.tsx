import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button, Checkbox, Input, Select, Tag, Tooltip } from "antd";
import { SquarePen, Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAppMessage } from "../../../hooks/useAppMessage";
import type { AgentSummary } from "../../../api/types/agents";
import {
  MAX_QUEUE_SIZE,
  useMessageQueueStore,
} from "../../../stores/messageQueueStore";
import type { SessionIdentity } from "../sessionApi";
import { buildSubmissionBizParams } from "../submissionBizParams";
import {
  getRequestEditSnapshot,
  getRequestEditTarget,
  createRequestEditKeyResolver,
  type RequestEditSnapshot,
  type RequestEditTarget,
} from "../requestEditSnapshot";
import type { AgentMentionModesSnapshot } from "../components/agentMentionModes";
import { extractAgentMentions } from "../components/agentMentionUtils";
import { withExpertGroupDispatch } from "../agentMentionSubmission";
import styles from "../components/MessageEditResend.module.less";
import { ANSWER_QUOTES_KEY } from "../answerQuotes";
import { AnswerQuoteSummary } from "../components/AnswerQuoteRequest";
import { useRewindImpact } from "../components/RewindImpact";
import { attachmentLabel, useRewindAttachments } from "./useRewindAttachments";

export const StoppedRequestContext = createContext<
  ((request: unknown) => ReactNode) | null
>(null);

interface Options {
  visit: object;
  queueKey: string;
  agentId: string;
  enabled: boolean;
  allowRewind?: boolean;
  rewindIndexSessionId?: string;
  supportsAttachments: boolean;
  agents: AgentSummary[];
  groupMembers?: readonly string[];
  displayName: (agent: AgentSummary) => string;
  isReady: () => boolean;
  getIdentity: () => SessionIdentity;
  prepareQuery: (text: string) => string;
  captureContext: (
    context: Record<string, unknown> | undefined,
    text: string,
    modes: AgentMentionModesSnapshot,
    originalText?: string,
  ) => Record<string, unknown>;
}

type RequestKey = string | object;

function InlineRequestFrame({
  requestKey,
  editing,
  original,
  editor,
  register,
}: {
  requestKey: RequestKey;
  editing: boolean;
  original: ReactNode;
  editor: ReactNode;
  register: (key: RequestKey) => () => void;
}) {
  useEffect(() => register(requestKey), [register, requestKey]);
  return (
    <div
      data-message-edit-frame
      className={editing ? styles.frameEditing : undefined}
    >
      <div hidden={editing} style={{ display: editing ? "none" : undefined }}>
        {original}
      </div>
      {editing ? editor : null}
    </div>
  );
}

interface Draft {
  requestKey: RequestKey;
  token: object;
  visit: object;
  queueKey: string;
  agentId: string;
  identity: SessionIdentity;
  snapshot: RequestEditSnapshot;
  text: string;
  modes: Record<string, "delegate" | "collaborate">;
  keepOriginal: boolean;
  rewind: boolean;
  target?: RequestEditTarget;
}

function sameIdentity(a: SessionIdentity, b: SessionIdentity): boolean {
  return (
    a.chatId === b.chatId &&
    a.sdkSessionId === b.sdkSessionId &&
    a.sessionId === b.sessionId &&
    a.userId === b.userId &&
    a.channel === b.channel
  );
}

/** Queue an independent edit; the backend commits the selected history policy. */
export function useMessageEditResend(options: Options) {
  const { t } = useTranslation();
  const { message } = useAppMessage();
  const current = useRef(options);
  current.current = options;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string>();
  const queuedRetry = useRef<{ key: RequestKey; itemId: string } | null>(null);
  const admitted = useRef(false);
  const activeEdit = useRef<object | null>(null);
  const visit = options.visit;
  const resolveRequestKey = useMemo(() => {
    // Preserve explicit invalidation when the surrounding owner or registry changes.
    void visit;
    return createRequestEditKeyResolver();
  }, [visit]);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const presentRequests = useRef(new Map<RequestKey, number>());
  const trigger = useRef<HTMLElement | null>(null);
  const register = useCallback((key: RequestKey) => {
    const present = presentRequests.current;
    present.set(key, (present.get(key) ?? 0) + 1);
    return () => {
      const count = (present.get(key) ?? 1) - 1;
      if (count) present.set(key, count);
      else present.delete(key);
      // A refreshed card with the same durable identity mounts in this commit.
      // A vanished legacy object must never move its editor to another row.
      queueMicrotask(() => {
        // A bottom composer with a durable target can outlive a virtualized
        // history row. The server validates the target again at execution.
        if (
          !present.has(key) &&
          draftRef.current?.requestKey === key &&
          !draftRef.current.rewind
        ) {
          activeEdit.current = null;
          setDraft(null);
          setError(undefined);
        }
      });
    };
  }, []);

  useEffect(() => {
    activeEdit.current = null;
    setDraft(null);
    setError(undefined);
    return () => {
      activeEdit.current = null;
    };
  }, [visit, options.enabled]);

  const open = useCallback(
    (
      data: unknown,
      button: HTMLElement,
      intent: "edit" | "resend" | "rewind" = "edit",
    ) => {
      const now = current.current;
      if (now.visit !== visit || !now.enabled || !now.isReady()) return;
      const rewind = intent === "rewind";
      const target = getRequestEditTarget(data);
      if (rewind && (!now.allowRewind || !target)) return;
      if (draftRef.current && (draftRef.current.rewind || rewind)) {
        message.info(t("chat.editResend.finishEditing"));
        return;
      }
      const snapshot = getRequestEditSnapshot(data);
      if (snapshot?.legacyGroupTarget && now.groupMembers?.length)
        snapshot.retryAgentId = snapshot.legacyGroupTarget;
      if (
        !snapshot ||
        snapshot.unsupported ||
        (snapshot.attachments.length > 0 && !now.supportsAttachments)
      )
        return;
      const identity = now.getIdentity();
      if (!identity.sessionId || !(identity.chatId || identity.sdkSessionId))
        return;
      admitted.current = false;
      const token = {};
      activeEdit.current = token;
      trigger.current = button;
      setError(undefined);
      const nextDraft: Draft = {
        requestKey: resolveRequestKey(data),
        token,
        visit,
        queueKey: now.queueKey,
        agentId: now.agentId,
        identity: { ...identity },
        snapshot,
        text: snapshot.text,
        keepOriginal: intent === "resend",
        rewind,
        target,
        // Never inherit the unrelated composer/global mention preferences.
        modes: { ...snapshot.mentionModes },
      };
      setDraft(nextDraft);
      return nextDraft;
    },
    [visit, resolveRequestKey, message, t],
  );

  const cancel = () => {
    activeEdit.current = null;
    setDraft(null);
    setError(undefined);
    const button = trigger.current;
    requestAnimationFrame(() => {
      if (button?.isConnected) button.focus({ preventScroll: true });
    });
  };

  const activeDraft = options.enabled && draft?.visit === visit ? draft : null;
  const rewinding = Boolean(activeDraft?.rewind);
  const rewindImpact = useRewindImpact(
    options.rewindIndexSessionId,
    rewinding ? activeDraft?.target : undefined,
  );
  const attachments = useRewindAttachments(
    activeDraft?.rewind ? activeDraft.snapshot.attachments : undefined,
    activeDraft?.agentId,
    activeDraft?.identity.chatId,
  );
  const attachmentsBlocked = attachments.pending || Boolean(attachments.failed);

  const submitDraft = (draft: Draft | null) => {
    if (!draft || admitted.current || activeEdit.current !== draft.token)
      return;
    if (draft.rewind && attachmentsBlocked) return;
    const now = current.current;
    if (
      !now.enabled ||
      (draft.rewind && !now.allowRewind) ||
      !now.isReady() ||
      now.visit !== draft.visit ||
      now.queueKey !== draft.queueKey ||
      now.agentId !== draft.agentId ||
      !sameIdentity(now.getIdentity(), draft.identity)
    ) {
      activeEdit.current = null;
      setDraft(null);
      return;
    }
    if (draft.snapshot.attachments.length > 0 && !now.supportsAttachments) {
      setError(t("chat.editResend.unsupported"));
      return;
    }
    if (!draft.keepOriginal && !draft.target) {
      setError(t("chat.editResend.missingTarget"));
      return;
    }
    const text = draft.text.trim();
    if (!text && draft.snapshot.attachments.length === 0) return;
    const store = useMessageQueueStore.getState();
    if (store.getQueue(draft.queueKey).length >= MAX_QUEUE_SIZE) {
      setError(t("chat.queue.queueFull", { max: MAX_QUEUE_SIZE }));
      return;
    }
    const query = now.prepareQuery(text);
    const retryAgent = draft.snapshot.retryAgentId;
    if (
      retryAgent &&
      ((now.groupMembers && !now.groupMembers.includes(retryAgent)) ||
        !now.agents.some(
          (agent) =>
            agent.id === retryAgent &&
            agent.enabled &&
            agent.available_in_chat !== false,
        ))
    ) {
      const missingAgent = now.agents.find((agent) => agent.id === retryAgent);
      setError(
        t("expertChat.missingMembers", {
          names: missingAgent ? now.displayName(missingAgent) : retryAgent,
        }),
      );
      return;
    }
    admitted.current = true;
    try {
      store.enqueue(draft.queueKey, {
        text: query,
        attachments: draft.snapshot.attachments.length
          ? draft.snapshot.attachments.map((file) => ({ ...file }))
          : undefined,
        agentId: draft.agentId,
        backendSessionId: draft.identity.sessionId,
        userId: draft.identity.userId,
        channel: draft.identity.channel,
        requestContext: {
          ...(retryAgent
            ? withExpertGroupDispatch(
                now.captureContext(undefined, query, {}, text),
                text,
                [retryAgent],
                query.endsWith(text)
                  ? query.slice(0, query.length - text.length)
                  : "",
                text === draft.snapshot.text.trim()
                  ? draft.snapshot.retryTask ?? text
                  : text,
              )
            : now.captureContext(undefined, query, { ...draft.modes }, text)),
          ...(draft.snapshot.answerQuotes?.length
            ? { [ANSWER_QUOTES_KEY]: draft.snapshot.answerQuotes }
            : {}),
          qwenpaw_edit_resend: {
            keep_original: draft.keepOriginal,
            ...(draft.target ? { target: draft.target } : {}),
          },
        },
        bizParams: buildSubmissionBizParams(draft.identity),
      });
      activeEdit.current = null;
      setDraft(null);
      message.success(t("chat.editResend.queued"));
      const queued = store.getQueue(draft.queueKey);
      return queued[queued.length - 1]?.id;
    } catch {
      admitted.current = false;
      setError(t("chat.editResend.failed"));
    }
  };

  const send = () => submitDraft(draft);
  const mentioned =
    activeDraft && !activeDraft.snapshot.retryAgentId
      ? extractAgentMentions(
          activeDraft.text,
          options.agents,
          options.displayName,
        ).agentIds
      : [];

  const renderAction = useCallback(
    ({ data }: { data: unknown }) => {
      const snapshot = getRequestEditSnapshot(data);
      const unsupported =
        !snapshot ||
        snapshot.unsupported ||
        (snapshot.attachments.length > 0 && !options.supportsAttachments);
      const canRewind = options.allowRewind && getRequestEditTarget(data);
      return (
        <>
          <Tooltip
            title={t(
              unsupported
                ? "chat.editResend.unsupported"
                : "chat.editResend.action",
            )}
          >
            <span>
              <Button
                type="text"
                size="small"
                aria-label={t("chat.editResend.action")}
                disabled={!options.enabled || unsupported}
                icon={<SquarePen size={16} />}
                onClick={(event) => open(data, event.currentTarget)}
              />
            </span>
          </Tooltip>
          {canRewind && (
            <Tooltip
              title={t(
                unsupported
                  ? "chat.editResend.rewindIncomplete"
                  : "chat.editResend.rewind",
              )}
            >
              <span>
                <Button
                  type="text"
                  size="small"
                  aria-label={t("chat.editResend.rewind")}
                  disabled={!options.enabled || unsupported}
                  icon={<Undo2 size={16} />}
                  onClick={(event) => open(data, event.currentTarget, "rewind")}
                />
              </span>
            </Tooltip>
          )}
        </>
      );
    },
    [
      open,
      options.allowRewind,
      options.enabled,
      options.supportsAttachments,
      t,
    ],
  );

  const editor = (
    <div
      data-message-edit-resend
      data-composer-rewind={rewinding || undefined}
      role="group"
      aria-label={t(
        rewinding ? "chat.editResend.rewind" : "chat.editResend.action",
      )}
      className={styles.editor}
    >
      {rewinding && (
        <div className={styles.rewindTitle}>
          <Undo2 size={15} />
          {t("chat.editResend.rewind")}
        </div>
      )}
      {rewindImpact}
      <AnswerQuoteSummary quotes={activeDraft?.snapshot.answerQuotes ?? []} />
      {activeDraft?.snapshot.retryAgentId && (
        <Tag>
          @
          {options.agents.find(
            (agent) => agent.id === activeDraft.snapshot.retryAgentId,
          )?.name || activeDraft.snapshot.retryAgentId}
        </Tag>
      )}
      <Input.TextArea
        aria-label={t("chat.editResend.message")}
        variant="borderless"
        autoFocus
        value={activeDraft?.text ?? ""}
        autoSize={{ minRows: rewinding ? 3 : 4, maxRows: rewinding ? 8 : 20 }}
        onChange={(event) => {
          setDraft((value) => value && { ...value, text: event.target.value });
          setError(undefined);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            cancel();
            return;
          }
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            event.stopPropagation();
            send();
          }
        }}
      />
      {Boolean(activeDraft?.snapshot.attachments.length) && (
        <div
          style={{ marginTop: 12 }}
          aria-label={t("chat.editResend.attachments")}
        >
          {activeDraft?.snapshot.attachments.map((file, index) => (
            <Tag
              key={index}
              style={{
                maxWidth: "100%",
                overflow: "hidden",
                textOverflow: "ellipsis",
                verticalAlign: "bottom",
              }}
            >
              {attachmentLabel(file, index)}
            </Tag>
          ))}
        </div>
      )}
      {attachments.pending && (
        <span className={styles.hint} role="status">
          {t("chat.editResend.rewindChecking")}
        </span>
      )}
      {attachments.failed && (
        <div role="alert" className={styles.attachmentError}>
          {t(
            attachments.missing
              ? "chat.editResend.rewindMissing"
              : "chat.editResend.rewindUnavailable",
            { file: attachments.failed },
          )}
          <Button size="small" onClick={attachments.retry}>
            {t("chat.editResend.rewindRecheck")}
          </Button>
        </div>
      )}
      {mentioned.map((id) => {
        const agent = options.agents.find((item) => item.id === id)!;
        const label = t("chat.editResend.mentionMode", {
          agent: options.displayName(agent),
        });
        return (
          <div
            key={id}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 12,
              alignItems: "center",
              marginTop: 12,
            }}
          >
            <span>@{options.displayName(agent)}</span>
            <Select
              aria-label={label}
              value={activeDraft?.modes[id] ?? "delegate"}
              options={[
                { value: "delegate", label: t("chat.editResend.delegate") },
                {
                  value: "collaborate",
                  label: t("chat.editResend.collaborate"),
                },
              ]}
              onChange={(mode: "delegate" | "collaborate") =>
                setDraft(
                  (value) =>
                    value && {
                      ...value,
                      modes: { ...value.modes, [id]: mode },
                    },
                )
              }
            />
          </div>
        );
      })}
      {error && (
        <p
          role="alert"
          style={{ color: "var(--app-error-text)", marginBottom: 0 }}
        >
          {error}
        </p>
      )}

      <div className={styles.footer}>
        <div className={styles.historyOption}>
          {!rewinding && (
            <Checkbox
              checked={activeDraft?.keepOriginal ?? false}
              onChange={(event) => {
                setDraft(
                  (value) =>
                    value && { ...value, keepOriginal: event.target.checked },
                );
                setError(undefined);
              }}
            >
              {t("chat.editResend.keepOriginal")}
            </Checkbox>
          )}
          <span className={styles.hint}>
            {t(
              rewinding
                ? "chat.editResend.rewindDescription"
                : activeDraft?.keepOriginal
                ? "chat.editResend.description"
                : "chat.editResend.replaceDescription",
            )}
          </span>
        </div>
        <div className={styles.actions}>
          <Button onClick={cancel}>
            {t(rewinding ? "chat.editResend.rewindCancel" : "common.cancel")}
          </Button>
          <Button
            type="primary"
            onClick={send}
            disabled={
              !activeDraft ||
              attachmentsBlocked ||
              (!activeDraft.text.trim() &&
                !activeDraft.snapshot.attachments.length)
            }
          >
            {t(
              rewinding ? "chat.editResend.rewindSend" : "chat.editResend.send",
            )}
          </Button>
        </div>
      </div>
    </div>
  );

  const renderRequest = ({
    data,
    fallback,
  }: {
    data: unknown;
    fallback: () => ReactNode;
  }) => {
    const key = resolveRequestKey(data);
    return (
      <InlineRequestFrame
        requestKey={key}
        editing={!rewinding && activeDraft?.requestKey === key}
        original={fallback()}
        editor={editor}
        register={register}
      />
    );
  };

  const renderStoppedActions = (request: unknown) => {
    const snapshot = getRequestEditSnapshot(request);
    if (
      !snapshot ||
      snapshot.unsupported ||
      rewinding ||
      !options.enabled ||
      (snapshot.attachments.length && !options.supportsAttachments)
    )
      return null;
    const key = resolveRequestKey(request);
    return (
      <>
        {options.groupMembers?.length &&
        !snapshot.retryAgentId &&
        !snapshot.legacyGroupTarget ? (
          <span>{t("workspaceFix.groupResend")}</span>
        ) : null}
        <Button
          size="small"
          onClick={(event) => {
            const queued = queuedRetry.current;
            if (
              queued?.key === key &&
              useMessageQueueStore
                .getState()
                .getQueue(options.queueKey)
                .some((item) => item.id === queued.itemId)
            )
              return;
            const next = open(request, event.currentTarget, "resend");
            const itemId = next && submitDraft(next);
            if (itemId) queuedRetry.current = { key, itemId };
          }}
        >
          {t("workspaceFix.resend")}
        </Button>
        <Button
          size="small"
          onClick={(event) => open(request, event.currentTarget, "resend")}
        >
          {t("chat.editResend.action")}
        </Button>
      </>
    );
  };
  return {
    renderAction,
    renderRequest,
    renderStoppedActions,
    rewindEditor: rewinding ? editor : undefined,
  };
}
