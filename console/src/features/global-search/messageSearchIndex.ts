import type { ChatHistory, ChatSpec } from "../../api/types";
import { visibleUserContent } from "../../pages/Chat/readOrchestrationPrompt";

export function textContent(value: unknown, user = false): string {
  if (user) return visibleUserContent(value);
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value
    .filter((v) => v?.type === "text" && typeof v.text === "string")
    .map((v) => v.text)
    .join("\n");
}

export function indexMessages(history: ChatHistory) {
  return (history.messages || [])
    .flatMap((msg, ordinal) => {
      if (msg.role !== "user" && msg.role !== "assistant") return [];
      const text = textContent(msg.content, msg.role === "user");
      return text
        ? [
            {
              ordinal,
              role: msg.role as "user" | "assistant",
              id: typeof msg.id === "string" ? msg.id : undefined,
              text,
              folded: text.toLocaleLowerCase(),
            },
          ]
        : [];
    })
    .reverse();
}

type IndexedMessages = ReturnType<typeof indexMessages>;
const INDEX_TTL_MS = 60_000;

/** UGSci merge guard: reuse text on a new query only after a fresh,
 * authorized owner catalog lists the same topic revision.
 */
export class MessageSearchIndex {
  private entries = new Map<
    string,
    {
      revision: string;
      expires: number;
      size: number;
      messages: IndexedMessages;
    }
  >();
  private size = 0;
  private eviction?: ReturnType<typeof setTimeout>;

  // Only one timer per search index. Expired message bodies must not stay
  // resident just because the user stopped searching and kept Chat open.
  private scheduleEviction(delay: number) {
    if (this.eviction !== undefined) return;
    this.eviction = setTimeout(() => {
      this.eviction = undefined;
      const now = Date.now();
      let next = Infinity;
      for (const [key, entry] of this.entries) {
        if (entry.expires <= now) {
          this.entries.delete(key);
          this.size -= entry.size;
        } else next = Math.min(next, entry.expires);
      }
      if (next !== Infinity) this.scheduleEviction(next - now);
    }, delay);
  }

  private revision(chat: ChatSpec) {
    if (
      chat.status === "running" ||
      !(chat.updated_at || chat.last_finished_at)
    )
      return;
    return JSON.stringify([
      chat.session_id,
      chat.user_id,
      chat.updated_at,
      chat.last_finished_at,
    ]);
  }

  get(owner: string, chat: ChatSpec) {
    const key = JSON.stringify([owner, chat.id]);
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    if (entry.revision === this.revision(chat) && entry.expires > Date.now()) {
      this.entries.set(key, entry);
      return entry.messages;
    }
    this.size -= entry.size;
  }

  set(owner: string, chat: ChatSpec, messages: IndexedMessages) {
    const revision = this.revision(chat);
    if (!revision) return;
    // Budget both original and lower-cased text plus per-message metadata.
    const size = messages.reduce(
      (n, m) => n + m.text.length + m.folded.length + 64,
      0,
    );
    const budget = 8 * 1024 * 1024;
    const key = JSON.stringify([owner, chat.id]);
    const prior = this.entries.get(key);
    if (prior) {
      this.entries.delete(key);
      this.size -= prior.size;
    }
    if (size > budget) return;
    while (this.entries.size >= 512 || this.size + size > budget) {
      const oldest = this.entries.entries().next().value;
      if (!oldest) break;
      this.entries.delete(oldest[0]);
      this.size -= oldest[1].size;
    }
    this.entries.set(key, {
      revision,
      expires: Date.now() + INDEX_TTL_MS,
      size,
      messages,
    });
    this.size += size;
    this.scheduleEviction(INDEX_TTL_MS);
  }

  clear() {
    clearTimeout(this.eviction);
    this.eviction = undefined;
    this.entries.clear();
    this.size = 0;
  }
}
