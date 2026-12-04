import { useEffect, useRef, useState } from "react";
import { chatApi } from "../../../api/modules/chat";
import { ApiError } from "../../../api/request";
import type { Message } from "../../../api/types";
import { textContent } from "../../../features/global-search/search";
import type { ExpertChatEntry } from "./ExpertChatNavigation";
import { readOrchestrationPrompt } from "../readOrchestrationPrompt";

function lastText(messages: Message[]) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const item = messages[i];
    if (item.role === "assistant" || item.role === "user") {
      const text = textContent(item.content).trim();
      if (text) {
        const preview = item.role === "user" ? readOrchestrationPrompt(text)?.text ?? text : text;
        return preview.replace(/\s+/g, " ").slice(0, 160);
      }
    }
  }
  return "";
}

function missingPageRoute(error: unknown) {
  // FastAPI's unmatched-route 404 is distinct from "Chat not found: ...",
  // which can also mean an app-owned or inaccessible conversation.
  return (
    error instanceof ApiError &&
    error.status === 404 &&
    /^not found(?:\s*-\s*\{\s*"detail"\s*:\s*"not found"\s*\})?$/i.test(
      error.message.trim(),
    )
  );
}

export class ExpertPreviewCache {
  private values = new Map<string, { text: string; until: number }>();
  private waiting: Array<() => Promise<void>> = [];
  private active = 0;
  private readonly route: { paged?: boolean };

  constructor(route: { paged?: boolean }) {
    this.route = route;
  }

  get(key: string) {
    const value = this.values.get(key);
    if (value && value.until > Date.now()) return value.text;
    return undefined;
  }

  private drain() {
    // Probe once, then reserve bandwidth for the foreground conversation:
    // legacy reads can be much larger than a single-message page.
    while (
      this.active < (this.route.paged === true ? 2 : 1) &&
      this.waiting.length
    ) {
      const job = this.waiting.shift()!;
      this.active++;
      void job().finally(() => {
        this.active--;
        this.drain();
      });
    }
  }

  read(
    entry: ExpertChatEntry,
    key: string,
    signal: AbortSignal,
  ): Promise<string> {
    return new Promise((resolve) => {
      this.waiting.push(async () => {
        let text = this.get(key);
        if (signal.aborted || text !== undefined) {
          resolve(text || "");
          return;
        }
        let lifetime = entry.updatedAt ? Infinity : 30_000;
        const options = {
          agentId: entry.agentId,
          include_app_owned: false,
          signal,
        };
        try {
          if (this.route.paged !== false) {
            try {
              const page = await chatApi.getChatMessages(entry.id, {
                ...options,
                limit: 1,
              });
              this.route.paged = true;
              text = lastText(page.messages);
            } catch (error) {
              if (!missingPageRoute(error) || signal.aborted) throw error;
              this.route.paged = false;
            }
          }
          if (this.route.paged === false && !signal.aborted) {
            const history = await chatApi.getChat(entry.id, { ...options, priority: "low" });
            text = lastText(history.messages);
          }
        } catch {
          // Preserve the title on offline, deleted or unauthorized rows.
          lifetime = 30_000;
        }
        if (!signal.aborted) {
          if (this.values.size >= 150 && !this.values.has(key))
            this.values.delete(this.values.keys().next().value!);
          this.values.set(key, {
            text: text || "",
            until: Date.now() + lifetime,
          });
        }
        resolve(text || "");
      });
      this.drain();
    });
  }
}

export function ExpertMessagePreview({
  entry,
  cache,
}: {
  entry: ExpertChatEntry;
  cache: ExpertPreviewCache;
}) {
  const element = useRef<HTMLElement>(null);
  const { agentId, id, updatedAt, title } = entry;
  const key = JSON.stringify([agentId, id, updatedAt]);
  const [preview, setPreview] = useState<{
    cache: ExpertPreviewCache;
    key: string;
    text: string;
  }>();
  useEffect(() => {
    const node = element.current;
    if (
      !node ||
      cache.get(key) !== undefined ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const controller = new AbortController();
    const observer = new IntersectionObserver(([row]) => {
      if (!row.isIntersecting) return;
      observer.disconnect();
      void cache
        .read({ agentId, id, updatedAt, title }, key, controller.signal)
        .then((text) => {
          if (!controller.signal.aborted) setPreview({ cache, key, text });
        });
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [id, agentId, updatedAt, title, key, cache]);
  return (
    <small ref={element}>
      {cache.get(key) ||
        (preview?.cache === cache && preview.key === key && preview.text) ||
        title}
    </small>
  );
}
