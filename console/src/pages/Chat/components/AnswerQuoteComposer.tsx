import {
  useEffect,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Popover } from "antd";
import { Quote, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAppMessage } from "../../../hooks/useAppMessage";
import {
  type AnswerQuote,
  addAnswerQuote,
  consumeAnswerQuotes,
  readAnswerQuotes,
  subscribeAnswerQuotes,
} from "../answerQuotes";
import {
  openQuoteSource,
  useWorkspaceQuotes,
} from "../../../features/files-workspace/workspaceQuotes";
import { getActiveSenderTextarea } from "../utils";
import {
  confirmExcerpt,
  type ExpertConclusionScope,
} from "../expertConclusions";
import { useReferenceClick } from "../useReferenceClick";
import { FileReferenceButton } from "./AnswerQuoteRequest";
import styles from "./AnswerQuoteComposer.module.less";

const SOURCE = "[data-answer-quote-source]";
const EXCLUDED =
  'button,input,textarea,select,iframe,header,[contenteditable]:not([contenteditable="false"]),[role="button"],[aria-hidden="true"]';
const CODE_TOOLBAR = 'header[data-answer-quote-ignore="true"]';

export function getAnswerSelection(
  root: HTMLElement,
  selection: Selection | null,
) {
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const element = (node: Node | null) =>
    node instanceof Element ? node : node?.parentElement;
  const start = element(selection.anchorNode),
    end = element(selection.focusNode);
  const source = start?.closest<HTMLElement>(SOURCE);
  if (
    !source ||
    !root.contains(source) ||
    source !== end?.closest(SOURCE) ||
    start?.closest(EXCLUDED) ||
    end?.closest(EXCLUDED)
  )
    return null;
  const range = selection.getRangeAt(0);
  // Host code toolbars use user-select:none. Other interactive content
  // inside a selected range continues to invalidate the selection.
  if (
    Array.from(source.querySelectorAll(EXCLUDED)).some(
      (node) => range.intersectsNode(node) && !node.closest(CODE_TOOLBAR),
    )
  )
    return null;
  const text = selection.toString().replace(/\r\n?/g, "\n");
  if (!text.trim()) return null;
  return {
    messageId: source.dataset.answerQuoteSource || "",
    sourceMessageId: source.closest<HTMLElement>("[data-global-search-message]")
      ?.dataset.globalSearchMessage,
    text,
    range,
  };
}

function PassagePreview({ quote }: { quote: AnswerQuote }) {
  const { t } = useTranslation();
  const { activate, ...pointer } = useReferenceClick(quote.id);
  const [open, setOpen] = useState(false);
  return (
    <Popover
      trigger="click"
      open={open}
      onOpenChange={(next) => {
        if (!next) setOpen(false);
      }}
      content={<div className={styles.preview}>{quote.text}</div>}
    >
      <button
        type="button"
        className={styles.label}
        aria-label={t("chat.answerQuote.view", { text: quote.text })}
        {...pointer}
        onClick={(event) => activate(event, () => setOpen(!open))}
      >
        <Quote size={13} />
        <span>
          {quote.source?.kind === "file" ? quote.messageId : quote.text}
        </span>
      </button>
    </Popover>
  );
}

export function AnswerQuoteComposer({
  scope,
  rootRef,
  enabled,
  expertConclusionScope,
}: {
  scope: string;
  rootRef: RefObject<HTMLDivElement>;
  enabled: boolean;
  expertConclusionScope?: ExpertConclusionScope;
}) {
  const { t } = useTranslation();
  const workspace = useWorkspaceQuotes();
  const { message } = useAppMessage();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const quotes = useSyncExternalStore(subscribeAnswerQuotes, () =>
    readAnswerQuotes(scope),
  );
  const [selection, setSelection] = useState<null | {
    messageId: string;
    sourceMessageId?: string;
    text: string;
    x: number;
    y: number;
    scope: string;
  }>(null);
  const current = enabled && selection?.scope === scope ? selection : null;
  const quoteSelection = useCallback(() => {
    if (!current) return;
    if (!addAnswerQuote(scope, current)) {
      message.warning(t("chat.answerQuote.limit"));
      return;
    }
    setSelection(null);
    window.getSelection()?.removeAllRanges();
    getActiveSenderTextarea()?.focus();
  }, [current, message, scope, t]);
  useEffect(() => {
    if (!current) return;
    const keydown = (event: KeyboardEvent) => {
      if (
        !event.isComposing &&
        event.altKey &&
        event.shiftKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        (event.code === "KeyQ" || event.key.toLowerCase() === "q")
      ) {
        event.preventDefault();
        quoteSelection();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [current, quoteSelection]);
  useEffect(() => {
    setSelection(null);
    if (!enabled) return;
    let activeSelection: { messageId: string; text: string } | null = null;
    const dismiss = () => {
      activeSelection = null;
      setSelection(null);
    };
    const update = (scrollTarget?: EventTarget | null) => {
      const root = rootRef.current;
      const nativeSelection = window.getSelection();
      const selected = root && getAnswerSelection(root, nativeSelection);
      if (
        !selected ||
        (scrollTarget &&
          (selected.messageId !== activeSelection?.messageId ||
            selected.text !== activeSelection?.text))
      ) {
        dismiss();
        return;
      }
      const scrollContainer =
        scrollTarget instanceof Element ? scrollTarget : null;
      if (
        scrollContainer &&
        !scrollContainer.contains(nativeSelection?.anchorNode ?? null)
      )
        return;
      const rect = selected.range.getBoundingClientRect();
      const viewport = scrollContainer?.getBoundingClientRect();
      const left = Math.max(rect.left, viewport?.left ?? 0, 0);
      const right = Math.min(
        rect.right,
        viewport?.right ?? window.innerWidth,
        window.innerWidth,
      );
      const top = Math.max(rect.top, viewport?.top ?? 0, 0);
      const bottom = Math.min(
        rect.bottom,
        viewport?.bottom ?? window.innerHeight,
        window.innerHeight,
      );
      if (scrollTarget && (left >= right || top >= bottom)) {
        dismiss();
        return;
      }
      activeSelection = selected;
      setSelection({
        ...selected,
        scope,
        x: Math.max(8, Math.min(left, window.innerWidth - 210)),
        y: Math.max(
          8,
          top > 46 ? top - 42 : Math.min(bottom + 6, window.innerHeight - 48),
        ),
      });
    };
    const selectionChanged = () => {
      if (
        document.activeElement === buttonRef.current ||
        document.activeElement?.closest("[data-conclusion-toolbar]")
      )
        return;
      update();
    };
    const scroll = (event: Event) => {
      if (activeSelection) update(event.target);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    document.addEventListener("selectionchange", selectionChanged);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("selectionchange", selectionChanged);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [enabled, rootRef, scope]);
  if (!enabled) return null;
  return (
    <>
      {quotes.length > 0 && (
        <div
          className={styles.bar}
          data-answer-quotes
          aria-label={t("chat.answerQuote.selected")}
        >
          {quotes.map((quote) => {
            const source = quote.source;
            return (
              <div key={quote.id} className={styles.chip}>
                {source?.kind === "file-reference" ? (
                  <FileReferenceButton source={source} />
                ) : (
                  <>
                    <PassagePreview quote={quote} />
                    {source && (
                      <button
                        type="button"
                        aria-label={t("workbench.quotes.locate", {
                          name: quote.messageId,
                        })}
                        onClick={() =>
                          openQuoteSource(source, workspace?.scope)
                        }
                      >
                        <Quote size={13} />
                        {t("workbench.quotes.source")}
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  aria-label={t("chat.answerQuote.remove", {
                    text: quote.text,
                  })}
                  onClick={() => consumeAnswerQuotes(scope, [quote])}
                >
                  <X size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {current &&
        createPortal(
          <div
            className={styles.selectionToolbar}
            data-conclusion-toolbar={expertConclusionScope ? "" : undefined}
            style={{ left: current.x, top: current.y }}
          >
            <button
              ref={buttonRef}
              type="button"
              className={styles.selection}
              aria-keyshortcuts="Alt+Shift+Q"
              onPointerDown={(event) => event.preventDefault()}
              onClick={quoteSelection}
            >
              <Quote size={14} />
              {t("chat.answerQuote.action")}
            </button>
            {expertConclusionScope && current.sourceMessageId && (
              <button
                type="button"
                className={styles.selection}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => {
                  try {
                    confirmExcerpt(
                      expertConclusionScope,
                      current.sourceMessageId!,
                      current.text,
                    );
                    message.success(
                      t(
                        "expertChat.conclusionSaved",
                        "Conclusion saved on this device",
                      ),
                    );
                    setSelection(null);
                    window.getSelection()?.removeAllRanges();
                  } catch {
                    message.error(
                      t(
                        "expertChat.conclusionStorageError",
                        "Local storage is unavailable.",
                      ),
                    );
                  }
                }}
              >
                {t("expertChat.saveConclusion", "Save conclusion")}
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
