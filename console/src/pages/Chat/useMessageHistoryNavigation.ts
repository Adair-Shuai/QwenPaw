import { useEffect, useRef, type RefObject } from "react";
import type { IAgentScopeRuntimeWebUIRef } from "@agentscope-ai/chat";
import sessionApi from "./sessionApi";
import { InputMessageRecall } from "./inputMessageRecall";
import { getInputHistoryTexts } from "./inputMessageHistory";
import { visibleUserText } from "./readOrchestrationPrompt";
import { historyMessageWindow } from "./historyMessageWindowStore";
import { getSenderTextareaFromTarget, setTextareaValue } from "./utils";

export function useMessageHistoryNavigation(
  chatRef: RefObject<IAgentScopeRuntimeWebUIRef | null>,
  isChatActive: () => boolean,
  composing: RefObject<boolean>,
  sessionId: string | undefined,
) {
  const state = useRef<{
    recall?: InputMessageRecall;
    displayed: string;
    busy: boolean;
    abort: AbortController;
  }>({ displayed: "", busy: false, abort: new AbortController() });
  useEffect(() => {
    let applying = false;
    const reset = () => {
      state.current.abort.abort();
      state.current = {
        displayed: "",
        busy: false,
        abort: new AbortController(),
      };
    };
    reset();
    const endRecall = (event: Event) => {
      // Even an edit followed by Undo turns the recalled text into a draft.
      if (
        !applying &&
        state.current.recall &&
        getSenderTextareaFromTarget(event.target)
      )
        reset();
    };
    const keydown = (event: KeyboardEvent) => {
      if (!isChatActive() || !["ArrowUp", "ArrowDown"].includes(event.key))
        return;
      const input = getSenderTextareaFromTarget(event.target);
      if (
        !input ||
        composing.current ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const current = state.current;
      if (input.value !== current.displayed) {
        if (current.recall) reset();
        return;
      }
      const older = event.key === "ArrowUp";
      if (
        input.selectionStart !== input.value.length ||
        input.selectionEnd !== input.value.length ||
        input.dataset.agentMentionActive === "true" ||
        input.value.startsWith("/") ||
        input.disabled ||
        input.readOnly
      )
        return;
      if (!older && !current.recall) return;
      // Keep the caret at the end while the next history page loads.
      if (current.displayed) event.preventDefault();
      if (current.busy) return;
      if (!current.recall) {
        const messages = chatRef.current?.messages?.getMessages?.() ?? [];
        const fallback = getInputHistoryTexts(
          messages,
          historyMessageWindow.getSnapshot(),
        );
        current.recall = new InputMessageRecall(
          (before) =>
            sessionId
              ? sessionApi.loadUserMessageIndexPage(
                  sessionId,
                  before,
                  current.abort.signal,
                )
              : Promise.resolve({ items: [] }),
          (id) =>
            sessionApi
              .loadUserMessageText(sessionId!, id, current.abort.signal)
              .then(visibleUserText),
          fallback,
        );
      }
      current.busy = true;
      const before = input.value;
      void current.recall
        .move(older)
        .then((text) => {
          if (
            current !== state.current ||
            current.abort.signal.aborted ||
            input.value !== before ||
            !input.isConnected
          )
            return;
          if (text === undefined) return;
          current.displayed = text ?? "";
          applying = true;
          try {
            setTextareaValue(input, current.displayed);
          } finally {
            applying = false;
          }
          if (text === null) reset();
        })
        .catch(() => {
          // Leave the draft intact; another key press can retry the read.
        })
        .finally(() => {
          current.busy = false;
        });
    };
    document.addEventListener("keydown", keydown, true);
    document.addEventListener("focusin", endRecall, true);
    document.addEventListener("input", endRecall, true);
    return () => {
      reset();
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("focusin", endRecall, true);
      document.removeEventListener("input", endRecall, true);
    };
  }, [sessionId, chatRef, isChatActive, composing]);
}
