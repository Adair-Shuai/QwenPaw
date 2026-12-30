import React from "react";
import { useLayoutEffect, useRef, useState } from "react";
import {
  History,
  MessagesSquare,
  Trash2,
  Check,
  ChevronDown,
} from "lucide-react";
import {
  library,
  historyPage,
  continueThread,
  type Library,
  type Remember,
  type Page,
} from "../../api/modules/threads";
import { ApiError } from "../../api/request";
import type { ConversationState } from "./useUno";
import { useUnoLanguage } from "./text";
import css from "./threads.module.less";

interface Props {
  revision?: string;
  chat: ConversationState;
  enabled: boolean;
  current: () => boolean;
  invalidate: (error: unknown) => boolean;
  acceptRevision: (revision?: string) => boolean;
  onRestore: (agent: string, page?: Page, preserveDraft?: boolean) => void;
  agent: string;
}

export function useThreads({
  revision,
  chat,
  enabled,
  current,
  invalidate,
  acceptRevision,
  onRestore,
  agent,
}: Props) {
  const { say } = useUnoLanguage();
  const [book, setBook] = useState<Library>();
  const [before, setBefore] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [opened, show] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [locked, setLocked] = useState(false);
  const active = useRef<AbortController>();
  const writing = useRef(false);
  const selected = book?.threads.find((t) => t.id === book.active);
  const sealable = chat.turns
    .flatMap((t) =>
      t.result?.history_tag &&
      !t.auto &&
      t.error === undefined &&
      !t.past &&
      (t.request.agent_ids?.[0] ?? "") === agent
        ? [{ request: t.request, result: t.result }]
        : [],
    )
    .slice(-20);
  const trouble = (e: unknown) => {
    if (invalidate(e)) return;
    const cause = e instanceof ApiError ? e.reason : "";
    setProblem(
      cause === "UNO_THREAD_LIMIT"
        ? say(
            "已保留 100 条对话。请先删除不再需要的一条。",
            "The 100 conversation limit was reached. Delete a saved chat first.",
          )
        : cause === "UNO_THREAD_RECEIPT"
        ? say(
            "这批问答的凭据已失效，请重新提问或开始新对话。",
            "These replies can no longer be saved. Ask again or start a new chat.",
          )
        : cause === "UNO_THREAD_CHANGED"
        ? say(
            "其他页面已更改对话。请读取最新记录，刚才的操作不会自动重发。",
            "Another page changed this conversation. Reload its history. Nothing will be sent again.",
          )
        : say(
            "无法核对保存状态。请先重读对话，避免重复提交。",
            "Could not verify the saved conversation. Read the current history before submitting again.",
          ),
    );
    setLocked(cause !== "UNO_THREAD_LIMIT" && cause !== "UNO_THREAD_RECEIPT");
  };
  const sync = async (cmd?: Remember, older = false, done?: () => void) => {
    if (
      !enabled ||
      active.current ||
      writing.current ||
      chat.pending !== undefined ||
      !current()
    )
      return;
    const ctrl = new AbortController();
    active.current = ctrl;
    const live = () =>
      !ctrl.signal.aborted && current() && active.current === ctrl;
    setBusy(true);
    try {
      const latest = await library(
        ctrl.signal,
        cmd && book ? { cmd, book } : undefined,
      );
      if (!live() || !acceptRevision(latest.scope_revision)) return;
      const skip =
        cmd?.operation === "delete" && cmd.thread_id !== book?.active;
      if (
        cmd &&
        book &&
        (latest.version !== book.version + 1 ||
          (cmd.operation === "resume" && latest.active !== cmd.thread_id) ||
          (cmd.operation === "keep" &&
            (!latest.active ||
              book.threads.some((t) => t.id === latest.active))) ||
          (cmd.operation === "detach" && latest.active !== null) ||
          (cmd.operation === "delete" &&
            latest.threads.some((t) => t.id === cmd.thread_id)))
      )
        throw new ApiError(409, "Changed", "UNO_THREAD_CHANGED");
      if (
        older &&
        (latest.version !== book?.version || latest.active !== book.active)
      )
        throw new ApiError(409, "Changed", "UNO_THREAD_CHANGED");
      const item = latest.threads.find((t) => t.id === latest.active);
      if (!skip) {
        if (item && !item.unavailable) {
          const page = await historyPage(
            latest,
            ctrl.signal,
            older ? before : undefined,
          );
          if (!live() || !acceptRevision(page.scope_revision)) return;
          setBefore(page.more ? page.turns[0]?.position : undefined);
          if (older) chat.restore(page, true);
          else
            onRestore(
              item.agent_id,
              page,
              cmd?.operation === "keep" || (!book && item.agent_id === agent),
            );
        } else {
          setBefore(undefined);
          if (book?.active || item) onRestore("");
        }
      }
      setBook(latest);
      setProblem("");
      setLocked(false);
      if (!older && !skip) setUnsaved(false);
      if (cmd) show(false);
      done?.();
    } catch (e) {
      if (live()) trouble(e);
    } finally {
      if (active.current === ctrl) {
        active.current = undefined;
        setBusy(false);
      }
    }
  };
  useLayoutEffect(() => {
    // The local watch card can change the accepted directory revision.
    // An unrelated access change remounts the workspace instead.
    if (revision && acceptRevision(revision))
      setBook((prev) =>
        prev && prev.scope_revision !== revision
          ? { ...prev, scope_revision: revision }
          : prev,
      );
  }, [revision, acceptRevision]);
  useLayoutEffect(() => {
    if (!enabled) return;
    void sync();
    return () => {
      active.current?.abort();
      active.current = undefined;
    };
  }, [enabled]);
  useLayoutEffect(() => {
    if (!enabled || !book?.active) {
      chat.writer.current = undefined;
      return;
    }
    chat.writer.current = async (question, signal) => {
      if (active.current || locked || selected?.unavailable || writing.current)
        throw new ApiError(
          409,
          "Conversation unavailable",
          "UNO_THREAD_CHANGED",
        );
      writing.current = true;
      try {
        const reply = await continueThread(book, question, signal);
        if (
          !signal.aborted &&
          current() &&
          acceptRevision(reply.result.scope_revision)
        ) {
          setUnsaved(!reply.saved);
          if (reply.saved)
            setBook({
              ...book,
              version: reply.version,
              threads: book.threads.map((t) =>
                t.id === book.active
                  ? {
                      ...t,
                      count: t.count + 1,
                      updated_at: reply.result.generated_at,
                      title: t.title || question.question.slice(0, 72),
                    }
                  : t,
              ),
            });
        }
        return reply.result;
      } catch (e) {
        if (
          !signal.aborted &&
          current() &&
          !(e instanceof ApiError && e.reason === "UNO_CONTEXT_CHANGED")
        )
          trouble(e);
        throw e;
      } finally {
        writing.current = false;
      }
    };
    return () => {
      chat.writer.current = undefined;
    };
  }, [book, enabled, locked, selected, current, acceptRevision, chat.writer]);
  const detach = (done: () => void) => {
    if (book?.active)
      void sync({ operation: "detach", thread_id: book.active }, false, done);
    else done();
  };
  return {
    automatic: !!chat.grant,
    book,
    busy,
    problem,
    selected,
    before,
    sync,
    opened,
    show,
    unsaved,
    agent,
    detach,
    sealable,
    blocked: enabled && (locked || !book || !!selected?.unavailable),
    loading: enabled && !book && !problem,
    locked,
  };
}

export function ThreadBar({
  state,
  disabled,
}: {
  state: ReturnType<typeof useThreads>;
  disabled: boolean;
}) {
  const { say } = useUnoLanguage();
  const [confirm, setConfirm] = useState("");
  const [query, search] = useState("");
  const {
    book,
    selected,
    problem,
    busy,
    unsaved,
    sync,
    opened,
    show,
    agent,
    sealable,
  } = state;
  const disabledNow = disabled || busy;
  const rows =
    book?.threads.filter((t) =>
      t.title.toLowerCase().includes(query.trim().toLowerCase()),
    ) ?? [];
  const title = (text: string) => text || say("新对话", "New chat");
  return (
    <section
      className={css.shelf}
      aria-label={say("对话记忆", "Conversation history")}
    >
      <div className={css.line}>
        <button
          type="button"
          aria-expanded={opened}
          onClick={() => {
            show(!opened);
            setConfirm("");
            search("");
          }}
        >
          <History size={15} />
          {say("历史对话", "History")} {book?.threads.length || ""}
          <ChevronDown size={13} />
        </button>
        {selected && !selected.unavailable && (
          <span className={css.current} title={title(selected.title)}>
            <Check size={14} />
            <span>{title(selected.title)}</span> · {selected.count}
            {say(" 轮", " turns")}
          </span>
        )}
        {!selected && book && !state.automatic && (
          <button
            type="button"
            className={css.link}
            disabled={disabledNow || state.locked}
            onClick={() => {
              show(true);
              setConfirm("keep");
            }}
          >
            <MessagesSquare size={15} />
            {say("保留对话", "Keep this chat")}
          </button>
        )}
        {selected && (
          <button
            type="button"
            disabled={disabledNow || state.locked}
            onClick={() =>
              void sync({ operation: "detach", thread_id: selected.id })
            }
          >
            {say("转到临时对话", "Start temporary chat")}
          </button>
        )}
      </div>
      {busy && (
        <p role="status">
          {say("正在核验对话与来源…", "Checking chat and sources…")}
        </p>
      )}
      {selected?.unavailable && (
        <p role="alert">
          {say(
            "专家范围、记忆权限或工作区已变化，旧内容已隐藏。恢复原设置后可重读。",
            "Access has changed. Restore the original settings to read this chat.",
          )}
        </p>
      )}
      {unsaved && (
        <p role="status">
          {say(
            "本轮含即时提醒或委托，仅在本页展示。",
            "This live alert or action stays on this page.",
          )}
        </p>
      )}
      {(problem || selected?.unavailable) && (
        <div className={css.line}>
          {problem && <span role="alert">{problem}</span>}
          <button
            type="button"
            className={css.link}
            disabled={disabledNow}
            onClick={() => void sync()}
          >
            {say("重新读取对话", "Reload history")}
          </button>
        </div>
      )}
      {opened && book && (
        <div className={css.panel}>
          {confirm === "keep" ? (
            <>
              <strong>
                {say(
                  "在这台宿主上保留对话？",
                  "Keep this conversation on this host?",
                )}
              </strong>
              <p>
                {say(
                  "将保存当前可用的 " +
                    sealable.length +
                    " 轮问答（最多 20 轮）和之后的问答，重新打开 Uno 时自动接续。草稿、授权、即时提醒和并行调研卡片不会保存。可随时删除。",
                  "Keep " +
                    sealable.length +
                    " eligible turns (up to 20) and future replies. Uno will reopen this chat. Drafts, permissions, live alerts and parallel research cards stay temporary. Delete at any time.",
                )}
              </p>
              <div className={css.line}>
                <button
                  className={css.primary}
                  type="button"
                  disabled={disabledNow || state.locked}
                  onClick={() =>
                    void sync({
                      operation: "keep",
                      agent_id: agent,
                      turns: sealable,
                    })
                  }
                >
                  {say("确认保留并续聊", "Keep and continue")}
                </button>
                <button type="button" onClick={() => setConfirm("")}>
                  {say("取消", "Cancel")}
                </button>
              </div>
            </>
          ) : (
            <>
              {book.threads.length > 0 ? (
                <input
                  aria-label={say("搜索对话标题", "Search titles")}
                  placeholder={say("搜索对话标题", "Search titles")}
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              ) : (
                <p>
                  {say(
                    "当前是临时对话。点击「保留对话」可在下次打开时继续。",
                    "Temporary chat. Choose Keep this chat to return to it later.",
                  )}
                </p>
              )}
              {book.threads.length > 0 && !rows.length && (
                <p>{say("没有匹配的对话", "No matching chats")}</p>
              )}
              {rows.map((t) => (
                <div className={css.entry} key={t.id}>
                  <button
                    type="button"
                    disabled={disabledNow || t.unavailable || state.locked}
                    aria-current={selected?.id === t.id}
                    onClick={() =>
                      void sync({ operation: "resume", thread_id: t.id })
                    }
                  >
                    <span>
                      {t.unavailable
                        ? say("当前范围不可见", "Outside current access")
                        : title(t.title)}
                    </span>
                    <small>
                      {new Date(t.updated_at * 1000).toLocaleString()} ·{" "}
                      {t.count}
                      {say(" 轮", " turns")}
                    </small>
                  </button>
                  {confirm === t.id ? (
                    <div className={css.line}>
                      <button
                        type="button"
                        disabled={disabledNow || state.locked}
                        onClick={() =>
                          void sync({ operation: "delete", thread_id: t.id })
                        }
                      >
                        {say("永久删除此对话", "Delete permanently")}
                      </button>
                      <button type="button" onClick={() => setConfirm("")}>
                        {say("取消", "Cancel")}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={
                        say("删除对话", "Delete chat") + " " + title(t.title)
                      }
                      disabled={disabledNow}
                      onClick={() => setConfirm(t.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}
