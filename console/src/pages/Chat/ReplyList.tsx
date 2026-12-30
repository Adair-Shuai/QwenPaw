import {
  Children,
  isValidElement,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { CheckCheck, ListChecks, Quote, RotateCcw } from "lucide-react";
import type { ComponentProps } from "@ant-design/x-markdown";
import { useTranslation } from "react-i18next";
import { getApiToken, getApiUrl } from "../../api/config";
import { consoleHost } from "../../features/platform-web/context";
import { useWorkspaceQuotes } from "../../features/files-workspace/workspaceQuotes";
import { useAppMessage } from "../../hooks/useAppMessage";
import { getActiveSenderTextarea } from "./utils";
import type { TableSource } from "./TableExplorer";
import styles from "./ReplyList.module.less";

type Node =
  | ComponentProps["domNode"]
  | NonNullable<ComponentProps["domNode"]["next"]>;
type Row = { body: ReactNode; text: string; checked: boolean };

// Preserve the SDK's rendered links and inline formatting. Don't flatten nested
// steps, footnotes, files with previews, math or custom code blocks into tasks.
function plainText(node: Node): string | null {
  if (node.type === "text") return node.data;
  if (!("attribs" in node)) return null;
  if (node.name === "br") return " ";
  if (node.name === "input" && node.attribs.type === "checkbox") return "";
  if (
    !/^(li|p|b|strong|em|i|del|s|a|code)$/.test(node.name) ||
    node.attribs["data-block"] === "true"
  )
    return null;
  let result = "";
  for (const child of node.children) {
    const part = plainText(child);
    if (part === null) return null;
    result += part;
  }
  return result;
}

function listRows(node: Node, children: ReactNode, ordered: boolean) {
  if (!("children" in node) || (node.parent && node.parent.type !== "root"))
    return;
  const items = node.children.filter(
    (child) => "name" in child && child.name === "li",
  );
  if (items.length < 2 || items.length > 100) return;
  const rendered = Children.toArray(children).filter(
    (child) => typeof child !== "string" || child.trim(),
  );
  if (rendered.length !== items.length) return;
  const rows: Row[] = [];
  for (const [i, item] of items.entries()) {
    const li = rendered[i];
    if (!isValidElement(li) || li.type !== "li") return;
    let parts = Children.toArray(li.props.children);
    // Loose Markdown lists wrap their contents in a paragraph followed by a
    // newline. Leave whitespace between inline links and emphasis untouched.
    const blocks = parts.filter(
      (part) => typeof part !== "string" || part.trim(),
    );
    const paragraph = blocks[0];
    if (
      blocks.length === 1 &&
      isValidElement(paragraph) &&
      paragraph.type === "p"
    )
      parts = Children.toArray(paragraph.props.children);
    const first = parts[0];
    const checkbox =
      isValidElement<React.InputHTMLAttributes<HTMLInputElement>>(first) &&
      first.type === "input" &&
      first.props.type === "checkbox" &&
      first.props.disabled
        ? first.props
        : undefined;
    if (!checkbox && !ordered) return;
    if (checkbox) parts.shift();
    if (
      parts.some(
        (child) =>
          isValidElement(child) &&
          (child.type === "input" || child.type === "p"),
      )
    )
      return;
    const text = plainText(item)?.replace(/\s+/g, " ").trim();
    if (!text || text.length > 1000) return;
    rows.push({
      text,
      checked: !!(checkbox?.defaultChecked || checkbox?.checked),
      body: parts,
    });
  }
  return rows;
}

async function progressKey(id: string) {
  if (!globalThis.crypto?.subtle) return;
  const input = JSON.stringify([
    getApiUrl("/chats"),
    consoleHost?.account.id,
    consoleHost?.target.kind,
    consoleHost?.target.id,
    getApiToken(),
    id,
  ]);
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return (
    "qwenpaw:reply-list:v1:" +
    Array.from(new Uint8Array(hash), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("")
  );
}

export function ReplyList({
  children,
  className,
  domNode,
  source,
}: ComponentProps & { source?: TableSource }) {
  const ordered = "attribs" in domNode && domNode.name === "ol";
  const start =
    ordered && domNode.attribs.start
      ? Number(domNode.attribs.start)
      : undefined;
  const original = ordered ? (
    <ol start={start} className={className}>
      {children}
    </ol>
  ) : (
    <ul className={className}>{children}</ul>
  );
  if (!source || !source.messageId) return original;
  const rows = listRows(domNode, children, ordered);
  if (!rows) return original;
  // Repeated identical lists in one reply have independent progress.
  let position = 0;
  for (let prev = domNode.prev; prev; prev = prev.prev)
    if ("name" in prev && (prev.name === "ul" || prev.name === "ol"))
      position++;
  const id = JSON.stringify([
    source.agentId,
    source.sessionId,
    source.chatId,
    source.messageId,
    position,
    ordered,
    start,
    rows.map((r) => [r.text, r.checked]),
  ]);
  return (
    <Checklist
      key={id}
      id={id}
      rows={rows}
      source={source}
      original={ordered ? original : null}
    />
  );
}

function Checklist({
  id,
  rows,
  source,
  original,
}: {
  id: string;
  rows: Row[];
  source: TableSource;
  original: ReactNode;
}) {
  const { t } = useTranslation();
  const { message } = useAppMessage();
  const workspace = useWorkspaceQuotes();
  const initial = rows.map((r) => (r.checked ? "1" : "0")).join("");
  const [snapshot, setSnapshot] = useState<{
    key?: string;
    bits: string | null;
  }>();
  const [filter, setFilter] = useState(false);
  const [expanded, setExpanded] = useState(!original);
  const bits = snapshot?.bits ?? initial;
  const remaining = rows.filter((_, index) => bits[index] === "0");
  const complete = rows.length - remaining.length;
  const canQuote =
    workspace &&
    workspace.scope.agentId === source.agentId &&
    workspace.scope.sessionId === source.sessionId &&
    (!source.chatId || workspace.scope.chatId === source.chatId);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const key =
          source.sessionId && source.sessionId !== "new"
            ? await progressKey(id)
            : undefined;
        if (!alive) return;
        const saved = key ? sessionStorage.getItem(key) : null;
        const bits =
          saved?.length === rows.length && /^[01]+$/.test(saved) ? saved : null;
        setSnapshot({ key, bits });
        if (bits) setExpanded(true);
      } catch {
        if (alive) setSnapshot({ bits: null });
      }
    }
    void load();
    return () => {
      alive = false;
    };
  }, [id, rows.length, source.sessionId]);

  function update(next: string) {
    if (!snapshot) return;
    setSnapshot({ key: snapshot.key, bits: next });
    if (next === initial) setFilter(false);
    if (!snapshot.key) return;
    try {
      if (next === initial) sessionStorage.removeItem(snapshot.key);
      else sessionStorage.setItem(snapshot.key, next);
    } catch {
      message.warning(t("chat.replyList.unsaved"));
    }
  }

  function quote() {
    if (!canQuote || !remaining.length) return;
    const text = remaining.map((item) => "- [ ] " + item.text).join("\n");
    if (workspace.addAnswer(source.messageId, text))
      getActiveSenderTextarea()?.focus();
    else message.warning(t("chat.answerQuote.limit"));
  }

  if (!expanded)
    return (
      <>
        {original}
        <div className={styles.controls} data-answer-quote-ignore="true">
          <button type="button" onClick={() => setExpanded(true)}>
            <ListChecks size={15} aria-hidden />
            {t("chat.replyList.open")}
          </button>
        </div>
      </>
    );

  return (
    <section
      className={styles.card}
      data-reply-checklist="true"
      aria-label={t("chat.replyList.title")}
    >
      <header data-answer-quote-ignore="true">
        <span className={styles.heading}>
          {complete === rows.length ? (
            <CheckCheck size={17} aria-hidden />
          ) : (
            <ListChecks size={17} aria-hidden />
          )}
          {t("chat.replyList.title")}
        </span>
        <progress
          aria-label={t("chat.replyList.progress")}
          value={complete}
          max={rows.length}
        />
        <span role="status">
          {complete} / {rows.length}
        </span>
      </header>
      <div role="list">
        {rows.map((item, i) => {
          const checked = bits[i] === "1";
          if (filter && checked) return null;
          return (
            <div
              role="listitem"
              className={styles.row}
              key={i}
              data-checked={checked}
            >
              <label>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!snapshot}
                  aria-label={item.text}
                  onChange={() =>
                    update(
                      bits.slice(0, i) +
                        (checked ? "0" : "1") +
                        bits.slice(i + 1),
                    )
                  }
                />
                <span>{item.body}</span>
              </label>
            </div>
          );
        })}
        {filter && !remaining.length && (
          <div className={styles.done}>{t("chat.replyList.done")}</div>
        )}
      </div>
      <div className={styles.controls} data-answer-quote-ignore="true">
        <button
          type="button"
          aria-pressed={filter}
          onClick={() => setFilter(!filter)}
        >
          {t("chat.replyList.pending")}
        </button>
        {original && (
          <button type="button" onClick={() => setExpanded(false)}>
            {t("chat.replyList.original")}
          </button>
        )}
        {bits !== initial && (
          <button type="button" onClick={() => update(initial)}>
            <RotateCcw size={13} aria-hidden />
            {t("chat.replyList.reset")}
          </button>
        )}
        {canQuote && (
          <button
            className={styles.quote}
            type="button"
            disabled={!snapshot || !remaining.length}
            onClick={quote}
          >
            <Quote size={14} aria-hidden />
            {t("chat.replyList.quote")} ({remaining.length})
          </button>
        )}
      </div>
    </section>
  );
}
