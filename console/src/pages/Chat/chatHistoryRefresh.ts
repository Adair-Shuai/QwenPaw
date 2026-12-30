import type { IAgentScopeRuntimeWebUIMessage } from "@agentscope-ai/chat";
import { extractClientMessageId } from "../../utils/clientMessageId";

type Bubble = IAgentScopeRuntimeWebUIMessage & { history?: boolean };

/** Read only a stored message identity, never an SDK display identity. */
export function historyPagingId(bubble?: Bubble): string | undefined {
  if (
    bubble?.role !== "user" ||
    !(bubble as Bubble & { history?: boolean }).history
  )
    return;
  const input = bubble.cards?.find(
    ({ code }) => code === "AgentScopeRuntimeRequestCard",
  )?.data?.input?.[0];
  return typeof input?.id === "string" && input.id ? input.id : undefined;
}

// The server indexes both primary questions and applied follow-ups. A
// follow-up lives inside a response, never at the top-level paging boundary.
export function hasHistoryQuestion(messages: Bubble[], target: string) {
  return messages.some((item) =>
    item.role === "user"
      ? historyPagingId(item) === target
      : item.cards?.some(
          (card) =>
            card.data?.output?.some(
              (part: { role?: string; id?: string }) =>
                part.role === "user" && part.id === target,
            ),
        ),
  );
}

function userReceipt(bubble: Bubble): string | undefined {
  if (bubble.role !== "user") return;
  const card = bubble.cards?.find(
    ({ code }) => code === "AgentScopeRuntimeRequestCard",
  );
  return (
    extractClientMessageId(card?.data?.input?.[0]?.metadata) ??
    (bubble as Bubble & { [submittedUser]?: LiveTurnOwner })[submittedUser]
      ?.receipt
  );
}

/** Match one receipt-bearing user to its adjacent response. */
function isReceiptReply(
  messages: Bubble[],
  receipt: string | undefined,
  reply: Bubble | undefined,
): boolean {
  if (!receipt || !reply) return false;
  const users = messages.filter((message) => userReceipt(message) === receipt);
  if (users.length !== 1) return false;
  const index = messages.indexOf(users[0]);
  const following = messages[index + 2];
  return (
    messages[index + 1] === reply && (!following || following.role === "user")
  );
}

export function latestLocalReceipt(bubbles: Bubble[]): string | undefined {
  const last = bubbles[bubbles.length - 1];
  if (!last || last.history) return;
  if (last.role === "user") return userReceipt(last);
  if (last.role !== "assistant") return;
  const user = bubbles[bubbles.length - 2];
  return user && userReceipt(user);
}

/** Ordinary SDK sends need not register an execution handle. */
export function unfinishedLocalReceipt(bubbles: Bubble[]): string | undefined {
  const last = bubbles[bubbles.length - 1];
  if (last?.role === "assistant" && last.msgStatus !== "generating") return;
  return latestLocalReceipt(bubbles);
}

function findSavedReply(history: Bubble[], receipt: string): Bubble | undefined {
  const index = history.findIndex((user) => userReceipt(user) === receipt);
  if (index < 0) return;
  const reply = history[index + 1];
  if (
    reply?.role === "assistant" &&
    (reply.msgStatus === "finished" || reply.msgStatus === "interrupted") &&
    isReceiptReply(history, receipt, reply)
  )
    return reply;
}

export function hasSavedReply(history: Bubble[], receipt: string): boolean {
  return Boolean(findSavedReply(history, receipt));
}

/** Index the last bubble of each submission, excluding ambiguous receipts. */
export function receiptIndexes(history: Bubble[]) {
  const userByReceipt = new Map<string, number>();
  const conflictingReceipts = new Set<string>();
  history.forEach((bubble, index) => {
    const receipt = userReceipt(bubble);
    // A stored user message can contain multiple bubbles; its reply follows
    // the last one. Keep their existing canonical IDs when already present.
    if (receipt) {
      const prior = userByReceipt.get(receipt);
      if (
        prior !== undefined &&
        (!historyPagingId(bubble) ||
          historyPagingId(bubble) !== historyPagingId(history[prior]))
      )
        conflictingReceipts.add(receipt);
      userByReceipt.set(receipt, index);
    }
  });

  for (const receipt of conflictingReceipts) userByReceipt.delete(receipt);
  return userByReceipt;
}

/** Keep the SDK's visible bubble IDs when a live turn becomes history. */
export function preserveLiveBubbleIds(
  previous: Bubble[],
  history: Bubble[],
  reconnecting = false,
): Bubble[] {
  const historyIds = new Set(history.map((bubble) => bubble.id));
  const userByReceipt = receiptIndexes(history);
  const replacements = new Map<number, string>();
  previous.forEach((bubble, index) => {
    const receipt = userReceipt(bubble);
    const savedIndex = receipt ? userByReceipt.get(receipt) : undefined;
    if (savedIndex === undefined) return;
    if (!historyIds.has(bubble.id)) replacements.set(savedIndex, bubble.id);

    const reply = previous[index + 1];
    if (
      reply?.role === "assistant" &&
      history[savedIndex + 1]?.role === "assistant" &&
      !historyIds.has(reply.id)
    ) {
      replacements.set(savedIndex + 1, reply.id);
    }
  });

  // Reconnect may start with just the SDK's empty response behind the
  // history window. Replay will update that ID, including its first delta.
  const live = previous[previous.length - 1];
  const saved = history[history.length - 1];
  if (
    reconnecting &&
    live?.role === "assistant" &&
    !live.history &&
    live.msgStatus === "generating" &&
    !live.cards?.length &&
    saved?.role === "assistant" &&
    saved.msgStatus === "generating" &&
    !historyIds.has(live.id) &&
    !previous.some((item) => !item.history && item.role === "user")
  )
    replacements.set(history.length - 1, live.id);

  // A repeated turn ID on either side cannot identify a unique bubble.
  const uniqueResponses = (messages: Bubble[]) => {
    const byTurn = new Map<string, number | null>();
    messages.forEach((bubble, index) => {
      const turnId = responseTurnId(bubble);
      if (turnId) byTurn.set(turnId, byTurn.has(turnId) ? null : index);
    });
    return byTurn;
  };
  const previousByTurn = uniqueResponses(previous);
  for (const [turnId, index] of uniqueResponses(history)) {
    const prior = previousByTurn.get(turnId);
    if (index != null && prior != null && !historyIds.has(previous[prior].id))
      replacements.set(index, previous[prior].id);
  }

  return history.map((bubble, index) => {
    const id = replacements.get(index);
    return id ? { ...bubble, id } : bubble;
  });
}

// Local ownership travels with SDK bubbles, never with serialized Runtime data.
const liveTurn = Symbol("qwenpawLiveTurn");
const submittedUser = Symbol("qwenpawSubmittedUser");
export interface LiveTurnOwner {
  userId?: string;
  responseId: string;
  receipt?: string;
  visit: object;
  freshUser: boolean;
  unacceptedRewind?: boolean;
}
type OwnedBubble = Bubble & {
  [liveTurn]?: LiveTurnOwner;
  [submittedUser]?: LiveTurnOwner;
};

export function responseTurnId(bubble: Bubble): string | undefined {
  const id = bubble.cards?.find(
    ({ code }) => code === "AgentScopeRuntimeResponseCard",
  )?.data?.metadata?.turn_id;
  return typeof id === "string" && id ? id : undefined;
}

/** Follow a stored reply when a question fragment restores its SDK ID. */
export function historyAnchorId(
  id: string,
  previous: Bubble[],
  next: Bubble[],
): string {
  if (next.some((message) => message.id === id)) return id;
  const before = previous.find((message) => message.id === id);
  const turn = before && responseTurnId(before);
  if (!turn || id !== `history-turn:${turn}`) return id;
  const matches = next.filter((message) => responseTurnId(message) === turn);
  return matches.length === 1 ? matches[0].id : id;
}

/** Before the first event, only the captured writer links a reply to its question. */
export function ownsLiveReply(
  user: Bubble | undefined,
  reply: Bubble,
): boolean {
  const owner = (reply as OwnedBubble)[liveTurn];
  return Boolean(
    user &&
      owner &&
      owner.userId === user.id &&
      owner.responseId === reply.id &&
      owner.receipt &&
      owner.receipt === userReceipt(user),
  );
}

export function captureLiveTurn(
  messages: Bubble[],
  input: unknown,
  receipt: string | undefined,
  visit: object,
): LiveTurnOwner | undefined {
  // The SDK flattens card inputs without cloning them before customFetch.
  const users = messages.filter(
    (message) =>
      message.role === "user" &&
      message.cards?.some(
        (card) =>
          card.code === "AgentScopeRuntimeRequestCard" &&
          card.data?.input?.some((value: unknown) => value === input),
      ),
  );
  const replies = messages.filter(
    (message) =>
      message.role === "assistant" &&
      message.msgStatus === "generating" &&
      !message.cards?.length &&
      !(message as OwnedBubble)[liveTurn],
  );
  if (users.length !== 1 || replies.length !== 1) return;
  const user = users[0] as Bubble & { [submittedUser]?: LiveTurnOwner };
  const owner = {
    userId: user.id,
    responseId: replies[0].id,
    receipt,
    visit,
    freshUser: !historyPagingId(user) && !user[submittedUser],
  };
  user[submittedUser] = owner;
  (replies[0] as OwnedBubble)[liveTurn] = owner;
  return owner;
}

/** Reconnect reuses a persisted response; an absent user is a valid page edge. */
export function captureResumedTurn(
  messages: Bubble[],
  visit: object,
): LiveTurnOwner | undefined {
  const replies = messages.filter(
    (message) =>
      message.role === "assistant" &&
      responseTurnId(message) &&
      message.cards?.some(
        (card) =>
          card.code === "AgentScopeRuntimeResponseCard" &&
          card.data?.status === "in_progress",
      ),
  );
  if (replies.length !== 1) return;
  const response = replies[0] as OwnedBubble;
  if (response[liveTurn]) return response[liveTurn];
  const turnId = responseTurnId(response);
  const users = messages.filter(
    (message) =>
      message.role === "user" &&
      message.cards?.some(
        (card) =>
          card.code === "AgentScopeRuntimeRequestCard" &&
          card.data?.input?.some(
            (input: {
              metadata?: { qwenpaw_transcript_position?: { turn_id?: string } };
            }) =>
              input.metadata?.qwenpaw_transcript_position?.turn_id === turnId,
          ),
      ),
  );
  const owner = {
    responseId: response.id,
    userId: users[users.length - 1]?.id,
    visit,
    freshUser: false,
  };
  response[liveTurn] = owner;
  return owner;
}

/** A finished SDK-only predecessor may still be visible when a later
 * submission is confirmed. The cached view must not retain writer tokens. */
export function withoutWriter(message: Bubble): Bubble {
  if (
    !(message as OwnedBubble)[liveTurn] &&
    !(message as OwnedBubble)[submittedUser]
  )
    return message;
  const copy: OwnedBubble = { ...message };
  delete copy[liveTurn];
  delete copy[submittedUser];
  return copy;
}

export function hasPendingLiveTurn(messages: Bubble[]): boolean {
  return messages.some((message) =>
    Boolean((message as OwnedBubble)[liveTurn]),
  );
}

/** Project a live writer into an existing history slot without moving it. */
export function projectLiveHistoryResponse(
  stored: Bubble,
  messages: Bubble[],
  visit: object | undefined,
): Bubble {
  if (!visit || stored.role !== "assistant") return stored;
  const turnId = responseTurnId(stored);
  const candidates = messages.filter((message) => {
    const owner = (message as OwnedBubble)[liveTurn];
    return (
      message.role === "assistant" &&
      owner?.visit === visit &&
      (turnId
        ? responseTurnId(message) === turnId
        : message.id === stored.id && owner.responseId === stored.id)
    );
  });
  if (candidates.length !== 1) return stored;
  const live = candidates[0];
  return { ...stored, cards: live.cards, msgStatus: live.msgStatus };
}

/** Retain a confirmed terminal projection after its SDK writer is released. */
export function confirmHistoryResponse(
  stored: Bubble,
  previous: Bubble[],
  snapshot: Bubble[],
  visit: object | undefined,
  disconnectedWriter?: PendingHistoryWriter,
): Bubble {
  const turnId = responseTurnId(stored);
  const owner = disconnectedWriter?.owner;
  const receiptSlot = Boolean(
    disconnectedWriter?.receipt &&
      owner?.freshUser &&
      owner.visit === visit &&
      owner.receipt === disconnectedWriter.receipt &&
      stored.id === owner.responseId &&
      previous.some(
        (message) =>
          message.id === stored.id &&
          (message as OwnedBubble)[liveTurn] === owner,
      ),
  );
  if (
    (!turnId && !receiptSlot) ||
    projectLiveHistoryResponse(stored, previous, visit) === stored
  )
    return stored;
  const matches = snapshot.filter(
    (message) =>
      message.role === "assistant" &&
      (turnId ? responseTurnId(message) === turnId : message.id === stored.id),
  );
  const saved = matches.length === 1 ? matches[0] : undefined;
  if (!turnId && !isReceiptReply(snapshot, disconnectedWriter?.receipt, saved))
    return stored;
  if (!saved || !terminal(saved) || (saved as OwnedBubble)[liveTurn])
    return stored;
  return { ...stored, cards: saved.cards, msgStatus: saved.msgStatus };
}

/** A new SDK allocation must not be replaced before customFetch captures it. */
export function hasUncapturedLiveTurn(
  messages: Bubble[],
  preparing = false,
): boolean {
  return messages.some(
    (message) =>
      (message.role === "assistant" &&
        message.msgStatus === "generating" &&
        !message.cards?.length &&
        !(message as OwnedBubble)[liveTurn]) ||
      (preparing &&
        message.role === "user" &&
        !(message as Bubble & { history?: boolean }).history &&
        !(message as Bubble & { [submittedUser]?: LiveTurnOwner })[
          submittedUser
        ]),
  );
}

function terminal(bubble: Bubble): boolean {
  const status = bubble.cards?.find(
    ({ code }) => code === "AgentScopeRuntimeResponseCard",
  )?.data?.status;
  return ["completed", "failed", "canceled", "cancelled"].includes(status);
}

export interface PendingHistoryWriter {
  owner: LiveTurnOwner;
  turnId?: string;
  receipt?: string;
}

/** Identify one writer without inferring its transport state from its bubble. */
export function getPendingHistoryWriter(
  messages: Bubble[],
  visit: object,
): PendingHistoryWriter | undefined {
  const candidates = messages.filter(
    (message) =>
      message.role === "assistant" &&
      message.msgStatus === "generating" &&
      (message as OwnedBubble)[liveTurn]?.visit === visit,
  );
  if (candidates.length !== 1) return;
  const response = candidates[0];
  const owner = (response as OwnedBubble)[liveTurn]!;
  const turnId = responseTurnId(response);
  if (turnId) return { owner, turnId };
  const user = messages[messages.indexOf(response) - 1];
  if (
    owner.freshUser &&
    owner.receipt &&
    user?.id === owner.userId &&
    response.id === owner.responseId &&
    isReceiptReply(messages, owner.receipt, response)
  )
    return { owner, receipt: owner.receipt };
}

/** Replace complete snapshots; carry only explicitly owned, unconfirmed turns. */
export function reconcileHistorySnapshot(
  previous: Bubble[],
  snapshot: Bubble[],
  confirm = true,
  disconnectedWriter?: PendingHistoryWriter,
): Bubble[] {
  const result = preserveLiveBubbleIds(previous, snapshot);
  for (const response of previous) {
    const owner = (response as OwnedBubble)[liveTurn];
    if (!owner || response.role !== "assistant") continue;
    const user = previous.find((message) => message.id === owner.userId);
    const turnId = responseTurnId(response);
    // Each retry uses a new SDK bubble but the same queue receipt. Once the
    // server confirms that exact resend, retire just its rejected attempts.
    if (
      confirm &&
      owner.unacceptedRewind &&
      owner.freshUser &&
      owner.receipt &&
      !turnId &&
      response.msgStatus !== "generating" &&
      findSavedReply(snapshot, owner.receipt)?.cards?.some(
        (card) =>
          card.code === "AgentScopeRuntimeResponseCard" &&
          card.data?.status === "completed",
      )
    )
      continue;
    const savedResponses = result.filter(
      (message) =>
        message.role === "assistant" &&
        (turnId
          ? responseTurnId(message) === turnId
          : message.id === response.id),
    );
    const saved = savedResponses.length === 1 ? savedResponses[0] : undefined;
    const receiptMatches =
      owner.receipt &&
      result.filter((message) => userReceipt(message) === owner.receipt)
        .length === 1;
    if (
      confirm &&
      saved &&
      terminal(saved) &&
      (response.msgStatus !== "generating" ||
        (owner === disconnectedWriter?.owner &&
          (turnId
            ? turnId === disconnectedWriter.turnId
            : Boolean(
                disconnectedWriter.receipt &&
                  owner.freshUser &&
                  owner.receipt === disconnectedWriter.receipt &&
                  response.id === owner.responseId &&
                  isReceiptReply(result, disconnectedWriter.receipt, saved),
              )))) &&
      (turnId || (owner.freshUser && receiptMatches))
    )
      continue;

    const userIndex = result.findIndex(
      (message) => message.id === owner.userId,
    );
    const responseIndex = saved
      ? result.indexOf(saved)
      : result.findIndex((message) => message.id === owner.responseId);
    const pair = user ? [user, response] : [response];
    if (responseIndex >= 0) result.splice(responseIndex, 1);
    if (userIndex >= 0) {
      const index = result.findIndex((message) => message.id === owner.userId);
      // Retain the stored input/cursor while the SDK owns the response.
      result.splice(index + 1, 0, response);
    } else if (responseIndex >= 0) {
      result.splice(responseIndex, 0, ...pair);
    } else {
      const following = previous.slice(previous.indexOf(response) + 1);
      const anchor = following.find((message) =>
        result.some(
          (savedMessage) =>
            savedMessage.id === message.id ||
            (userReceipt(message) &&
              userReceipt(message) === userReceipt(savedMessage)),
        ),
      );
      const index = anchor
        ? result.findIndex(
            (message) =>
              message.id === anchor.id ||
              (userReceipt(anchor) &&
                userReceipt(anchor) === userReceipt(message)),
          )
        : result.length;
      result.splice(index, 0, ...pair);
    }
  }
  return result;
}
