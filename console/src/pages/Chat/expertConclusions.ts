export interface ExpertConclusionScope {
  agentId: string;
  chatId: string;
}

export interface ExpertConclusion {
  messageId: string;
  text: string;
  createdAt: number;
}

export const CONCLUSIONS_CHANGED = "ugsci:expert-conclusions-changed";

function prefix(scope: ExpertConclusionScope) {
  return (
    "ugsci.conclusion.v1:" + JSON.stringify([scope.agentId, scope.chatId]) + ":"
  );
}

// Each excerpt is an independent key. A second tab saving or deleting a
// different excerpt cannot overwrite this record with an older list.
function key(scope: ExpertConclusionScope, messageId: string, text: string) {
  return prefix(scope) + JSON.stringify([messageId, text]);
}

export function confirmExcerpt(
  scope: ExpertConclusionScope,
  messageId: string,
  text: string,
) {
  const excerpt = text.trim();
  if (!scope.chatId || !scope.agentId || !messageId || !excerpt)
    throw new Error("Missing conclusion source");
  const id = key(scope, messageId, excerpt);
  if (localStorage.getItem(id) !== null) return;
  localStorage.setItem(id, String(Date.now()));
  window.dispatchEvent(new Event(CONCLUSIONS_CHANGED));
}

export function removeExcerpt(
  scope: ExpertConclusionScope,
  excerpt: ExpertConclusion,
) {
  localStorage.removeItem(key(scope, excerpt.messageId, excerpt.text));
  window.dispatchEvent(new Event(CONCLUSIONS_CHANGED));
}

export function readExcerpts(scope: ExpertConclusionScope): ExpertConclusion[] {
  const start = prefix(scope);
  const records: ExpertConclusion[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const id = localStorage.key(i);
    if (!id?.startsWith(start)) continue;
    try {
      const parsed: unknown = JSON.parse(id.slice(start.length));
      if (
        !Array.isArray(parsed) ||
        parsed.length !== 2 ||
        !parsed.every((value) => typeof value === "string" && value)
      )
        continue;
      const raw = localStorage.getItem(id);
      const createdAt = Number(raw);
      if (raw !== null && Number.isFinite(createdAt))
        records.push({ messageId: parsed[0], text: parsed[1], createdAt });
    } catch {
      /* Ignore a malformed individual key. */
    }
  }
  return records.sort((a, b) => b.createdAt - a.createdAt);
}
