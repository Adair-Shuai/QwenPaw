import { request, ApiError } from "../request";
import { isAction, type UnoAnswer, type UnoQuestion } from "./uno";

export interface Thread {
  id: string;
  title: string;
  count: number;
  agent_id: string;
  updated_at: number;
  unavailable: boolean;
}
export interface Library {
  threads: Thread[];
  active: string | null;
  version: number;
  scope_revision: string;
}

export interface Past {
  position: number;
  request: UnoQuestion;
  result: UnoAnswer | null;
  generated_at: number;
}
export interface Page {
  turns: Past[];
  more: boolean;
  id: string;
  scope_revision: string;
  version: number;
  server_time: number;
}

export type Remember =
  | {
      operation: "keep";
      agent_id: string;
      turns: { request: UnoQuestion; result: UnoAnswer }[];
    }
  | {
      operation: "delete" | "resume" | "detach";
      thread_id: string;
    };
const path = "/uno/threads";
const valid = (id: string) => /^[a-f0-9]{32}$/.test(id);
const invalid = () => new ApiError(502, "Invalid Uno history receipt");
const stamp = (book: Library) => ({
  expected: book.version,
  scope_revision: book.scope_revision,
});
const post = (body: object) => ({
  method: "POST",
  body: JSON.stringify(body),
  retries: 0 as const,
});

export async function library(
  signal: AbortSignal,
  change?: { book: Library; cmd: Remember },
) {
  const data = await request<Library>(path, {
    signal,
    ...(change ? post({ ...stamp(change.book), ...change.cmd }) : {}),
  });
  if (
    !data?.scope_revision ||
    !Number.isSafeInteger(data.version) ||
    !Array.isArray(data.threads) ||
    !data.threads.every(
      (t) =>
        valid(t.id) &&
        typeof t.title === "string" &&
        Number.isSafeInteger(t.count) &&
        typeof t.agent_id === "string",
    ) ||
    (data.active !== null && !data.threads.some((t) => t.id === data.active))
  )
    throw invalid();
  return data;
}

export async function historyPage(
  book: Library,
  signal: AbortSignal,
  before?: number,
) {
  const query = new URLSearchParams({ version: String(book.version) });
  if (before) query.set("before", String(before));
  const page = await request<Page>(path + "/" + book.active + "?" + query, {
    signal,
    timeout: 60000,
  });
  const summary = book.threads.find((t) => t.id === book.active);
  const end = before ? before - 1 : summary?.count;
  if (
    !summary ||
    end === undefined ||
    page?.id !== book.active ||
    page.version !== book.version ||
    page.scope_revision !== book.scope_revision ||
    !Array.isArray(page.turns) ||
    page.turns.length !== Math.min(8, end) ||
    !page.turns.every(
      (t, i) =>
        t.position === end - page.turns.length + 1 + i &&
        typeof t.request?.question === "string" &&
        !t.request.use_model &&
        (t.request.agent_ids?.[0] || "") === summary.agent_id &&
        (t.result === null ||
          (!t.result.action &&
            t.result.scope_revision === book.scope_revision &&
            Array.isArray(t.result.items) &&
            Array.isArray(t.result.issues) &&
            typeof t.result.answer === "string")),
    )
  )
    throw invalid();
  return page;
}

export async function continueThread(
  book: Library,
  question: UnoQuestion,
  signal: AbortSignal,
) {
  const reply = await request<{
    version: number;
    result: UnoAnswer;
    saved: boolean;
  }>(path + "/" + book.active + "/ask", {
    signal,
    ...post({ ...stamp(book), request: question }),
    timeout: 70000,
  });
  if (
    !reply?.result ||
    typeof reply.result.answer !== "string" ||
    (reply.result.action != null &&
      (reply.result.mode !== "local" || !isAction(reply.result.action))) ||
    reply.version !== book.version + (reply.saved ? 1 : 0) ||
    reply.result.scope_revision !== book.scope_revision ||
    !Array.isArray(reply.result.items) ||
    !Array.isArray(reply.result.issues)
  )
    throw invalid();
  return reply;
}
