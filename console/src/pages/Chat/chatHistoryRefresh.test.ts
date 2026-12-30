import type { IAgentScopeRuntimeWebUIMessage } from "@agentscope-ai/chat";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ForegroundReplyRecovery,
  type SavedChatSession,
} from "./foregroundReplyRecovery";
import {
  historyPagingId,
  hasSavedReply,
  latestLocalReceipt,
  preserveLiveBubbleIds,
  unfinishedLocalReceipt,
} from "./chatHistoryRefresh";

type Bubble = IAgentScopeRuntimeWebUIMessage;

function user(
  id: string,
  receipt: string,
  fromHistory = false,
  storedId = id,
): Bubble {
  const metadata = { qwenpaw_client_message_id: receipt };
  return {
    id,
    role: "user",
    ...(fromHistory ? { history: true } : {}),
    cards: [
      {
        code: "AgentScopeRuntimeRequestCard",
        data: {
          input: [
            {
              ...(fromHistory ? { id: storedId } : {}),
              metadata: fromHistory ? { metadata } : metadata,
            },
          ],
        },
      },
    ],
  };
}

const assistant = (id: string): Bubble => ({ id, role: "assistant" });

describe("foreground stream recovery", () => {
  afterEach(() => vi.restoreAllMocks());
  const request = user("user", "receipt");
  const streaming = { ...assistant("reply"), msgStatus: "generating" as const };
  const finished = { ...streaming, msgStatus: "finished" as const };
  it("backs off idle history checks and detaches only the exact silent transport with a saved reply", async () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const recovery = new ForegroundReplyRecovery();
    const activity = recovery.begin("receipt", "agent");
    const detach = (activity.detach = vi.fn());
    const snapshot = (receipt: string, generating = false) =>
      ({
        messages: [user("saved", receipt, true), finished],
        generating,
      }) as SavedChatSession;
    const read = vi
      .fn()
      .mockResolvedValueOnce(snapshot("another"))
      .mockResolvedValueOnce(snapshot("receipt", true))
      .mockResolvedValueOnce(snapshot("receipt"));
    const check = () =>
      recovery.checkIdle("receipt", "agent", read, () => true);
    await check();
    now = 10_000;
    await recovery.checkIdle("receipt", "other-agent", read, () => true);
    expect(read).not.toHaveBeenCalled();
    await check();
    await check();
    expect(read).toHaveBeenCalledTimes(1);
    now += 10_000;
    await check();
    now += 19_999;
    await check();
    expect(read).toHaveBeenCalledTimes(2);
    expect(detach).not.toHaveBeenCalled();
    now++;
    expect(await check()).toEqual(snapshot("receipt"));
    expect(detach).toHaveBeenCalledOnce();
  });

  it.each(["new frame", "switch", "new turn", "closed"])(
    "keeps a late saved answer from detaching a changed stream (%s)",
    async (change) => {
      let now = 0;
      vi.spyOn(performance, "now").mockImplementation(() => now);
      const recovery = new ForegroundReplyRecovery();
      const activity = recovery.begin("receipt", "agent");
      const detach = (activity.detach = vi.fn());
      now = 10_000;
      let current = true;
      let finish!: (session: SavedChatSession) => void;
      const check = recovery.checkIdle(
        "receipt",
        "agent",
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
        () => current,
      );
      if (change === "new frame") activity.revision++;
      if (change === "switch") current = false;
      if (change === "new turn") recovery.begin("next", "agent");
      if (change === "closed") activity.detach = undefined;
      finish({
        messages: [request, finished],
        generating: false,
      } as SavedChatSession);
      expect(await check).toBeUndefined();
      expect(detach).not.toHaveBeenCalled();
    },
  );
  it("recovers only an unfinished live turn with a known receipt", () => {
    expect(unfinishedLocalReceipt([request])).toBe("receipt");
    expect(unfinishedLocalReceipt([request, streaming])).toBe("receipt");
    expect(unfinishedLocalReceipt([request, finished])).toBeUndefined();
    expect(latestLocalReceipt([request, finished])).toBe("receipt");
    expect(
      unfinishedLocalReceipt([request, { ...streaming, history: true }]),
    ).toBeUndefined();
    expect(unfinishedLocalReceipt([streaming])).toBeUndefined();
  });
  it("rejects ambiguous receipts and a previous visit to the same chat", () => {
    const recovery = new ForegroundReplyRecovery();
    const visit = {};
    recovery.begin("receipt", "agent", visit);
    expect(recovery.owns("receipt", "agent", visit)).toBe(true);
    expect(recovery.owns("receipt", "agent", {})).toBe(false);
    const first = user("first", "receipt", true);
    const second = user("second", "receipt", true);
    expect(hasSavedReply([first, finished, second, streaming], "receipt")).toBe(
      false,
    );
  });

  it("waits for the persisted outcome of this exact turn", () => {
    const saved = user("saved-user", "receipt", true);
    expect(hasSavedReply([saved, streaming], "receipt")).toBe(false);
    expect(hasSavedReply([saved, finished], "another")).toBe(false);
    expect(
      hasSavedReply([saved, user("other", "other"), finished], "receipt"),
    ).toBe(false);
    expect(hasSavedReply([saved, finished], "receipt")).toBe(true);
    expect(
      hasSavedReply(
        [saved, { ...finished, msgStatus: "interrupted" }],
        "receipt",
      ),
    ).toBe(true);
  });
});

describe("preserveLiveBubbleIds", () => {
  it("reuses the reconnect placeholder for the unfinished history tail only", () => {
    const saved = { ...assistant("saved"), msgStatus: "generating" as const };
    const live = {
      ...assistant("sdk"),
      cards: [],
      msgStatus: "generating" as const,
    };
    expect(preserveLiveBubbleIds([live], [saved], true)).toEqual([
      { ...saved, id: "sdk" },
    ]);
    expect(preserveLiveBubbleIds([live], [saved])).toEqual([saved]);
    expect(
      preserveLiveBubbleIds([user("other", "other"), live], [saved], true),
    ).toEqual([saved]);
    const done = { ...saved, msgStatus: "finished" as const };
    expect(preserveLiveBubbleIds([live], [done], true)).toEqual([done]);
  });
  it("matches SDK bubbles to persisted turns by receipt, not order or text", () => {
    const previous = [user("live-user", "receipt"), assistant("live-reply")];
    const next = [
      user("another-user", "unrelated", true),
      assistant("another-reply"),
      user("saved-user", "receipt", true),
      { ...assistant("saved-reply"), msgStatus: "finished" as const },
    ];

    expect(preserveLiveBubbleIds(previous, next)).toEqual([
      ...next.slice(0, 2),
      { ...next[2], id: "live-user" },
      { ...next[3], id: "live-reply" },
    ]);
    expect(historyPagingId(previous[0])).toBeUndefined();
    expect(historyPagingId(preserveLiveBubbleIds(previous, next)[2])).toBe(
      "saved-user",
    );
    expect(next.map(({ id }) => id)).toEqual([
      "another-user",
      "another-reply",
      "saved-user",
      "saved-reply",
    ]);
  });

  it("keeps split history bubbles distinct across multiple refreshes", () => {
    const history = [
      user("saved-part-1", "receipt", true, "saved-user"),
      user("saved-part-2", "receipt", true, "saved-user"),
      assistant("saved-reply"),
    ];
    const live = [user("live-user", "receipt"), assistant("live-reply")];
    const first = preserveLiveBubbleIds(live, history);
    expect(first.map(({ id }) => id)).toEqual([
      "saved-part-1",
      "live-user",
      "live-reply",
    ]);
    expect(first.slice(0, 2).map(historyPagingId)).toEqual([
      "saved-user",
      "saved-user",
    ]);
    expect(preserveLiveBubbleIds(first, history)).toEqual(first);
    expect(preserveLiveBubbleIds(history, history)).toEqual(history);
  });

  it("does not assign the previous reply id to a newly added reply", () => {
    const previous = [
      user("old-user", "old"),
      assistant("old-reply"),
      user("live-user", "new"),
    ];
    const next = [user("saved-user", "new", true), assistant("saved-reply")];
    expect(preserveLiveBubbleIds(previous, next).map(({ id }) => id)).toEqual([
      "live-user",
      "saved-reply",
    ]);
  });
});

describe("live turn handoff", () => {
  it("retires a rejected rewind only after a successful retry with the same unique receipt", async () => {
    const { captureLiveTurn, reconcileHistorySnapshot } = await import(
      "./chatHistoryRefresh"
    );
    const visit = {};
    const attempt = (id: string, rejected: boolean) => {
      const input = user(id, "rewind-receipt");
      const reply: Bubble = {
        ...assistant(id + "-response"),
        msgStatus: "generating",
        cards: [],
      };
      const owner = captureLiveTurn(
        [input, reply],
        input.cards![0].data.input[0],
        "rewind-receipt",
        visit,
      )!;
      owner.unacceptedRewind = rejected;
      reply.msgStatus = rejected ? "error" : "finished";
      return [input, reply];
    };
    const failed = attempt("http-503", true);
    const retried = attempt("manual", false);
    const previous = [...failed, ...retried];
    const stored = (status: string): Bubble => ({
      ...assistant("saved-reply"),
      msgStatus: "finished",
      cards: [{ code: "AgentScopeRuntimeResponseCard", data: { status } }],
    });
    const saved = user("saved", "rewind-receipt", true);
    const completed = [saved, stored("completed")];
    for (const snapshot of [
      [],
      [saved, stored("failed")],
      [user("other", "different", true), stored("completed")],
      [...completed, user("duplicate", "rewind-receipt", true)],
    ]) {
      expect(reconcileHistorySnapshot(previous, snapshot)).toContain(failed[1]);
    }
    expect(reconcileHistorySnapshot(previous, completed, false)).toContain(
      failed[1],
    );
    const refreshed = reconcileHistorySnapshot(previous, completed);
    expect(refreshed.map((message) => message.id)).toEqual([
      "manual",
      "manual-response",
    ]);
    expect(refreshed[1].cards).toEqual(completed[1].cards);
  });

  it("captures the SDK input by object identity and survives terminal patches", async () => {
    const sdk = await import(
      "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Chat/submission"
    );
    const { captureLiveTurn, reconcileHistorySnapshot } = await import(
      "./chatHistoryRefresh"
    );
    const request = sdk.createChatRequestMessage({ query: "same" });
    const other = sdk.createChatRequestMessage({ query: "same" });
    const response = sdk.createChatResponseMessage();
    const input = request.cards![0].data.input[0];
    const captured = captureLiveTurn(
      [other, request, response],
      input,
      "receipt",
      {},
    );
    expect(captured?.userId).toBe(request.id);
    expect(captured?.responseId).toBe(response.id);
    const { finalizeRunResponse } = await import(
      "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Execution/finalizeResponse"
    );
    let patched = [request, response];
    await finalizeRunResponse(
      {
        sessionId: "s",
        response,
        saveMessages: async () => {},
      } as unknown as Parameters<typeof finalizeRunResponse>[0],
      "finished",
      {
        getMessages: () => patched,
        updateMessage: (message) => {
          patched = sdk.patchChatMessageSnapshot(patched, message);
        },
        syncMessages: (_sessionId, messages) => {
          patched = messages;
        },
        settled: () => {},
      },
    );
    const next = [user("u2", "r2", true), assistant("a2")];
    expect(
      reconcileHistorySnapshot([...patched, ...next], next).map((m) => m.id),
    ).toEqual([request.id, response.id, "u2", "a2"]);
  });

  it("keeps consecutive unconfirmed empty failures with their users", async () => {
    const { captureLiveTurn, reconcileHistorySnapshot } = await import(
      "./chatHistoryRefresh"
    );
    const previous: Bubble[] = [];
    for (let i = 1; i <= 3; i += 1) {
      const u = user(`u${i}`, `r${i}`);
      const a: Bubble = {
        ...assistant(`a${i}`),
        msgStatus: "generating",
        cards: [],
      };
      previous.push(u, a);
      captureLiveTurn(previous, u.cards![0].data.input[0], `r${i}`, {});
      a.msgStatus = "finished";
    }
    expect(reconcileHistorySnapshot(previous, []).map((m) => m.id)).toEqual([
      "u1",
      "a1",
      "u2",
      "a2",
      "u3",
      "a3",
    ]);
  });
});

it("releases confirmed terminal pairs, but never acknowledges a new regeneration with an old snapshot", async () => {
  const { captureLiveTurn, reconcileHistorySnapshot, hasPendingLiveTurn } =
    await import("./chatHistoryRefresh");
  const u = user("local-u", "receipt");
  const a: Bubble = {
    ...assistant("local-a"),
    msgStatus: "generating",
    cards: [],
  };
  const previous = [u, a];
  captureLiveTurn(previous, u.cards![0].data.input[0], "receipt", {});
  a.msgStatus = "finished";
  const saved = [
    user("stored-u", "receipt", true),
    {
      ...assistant("stored-a"),
      cards: [
        {
          code: "AgentScopeRuntimeResponseCard",
          data: { status: "failed", output: [], metadata: { turn_id: "t1" } },
        },
      ],
    },
  ];
  const confirmed = reconcileHistorySnapshot(previous, saved);
  expect(confirmed.map((m) => m.id)).toEqual(["local-u", "local-a"]);
  expect(hasPendingLiveTurn(confirmed)).toBe(false);
  expect(historyPagingId(confirmed[0])).toBe("stored-u");
  const regenerated: Bubble = {
    ...assistant("new-a"),
    msgStatus: "generating",
    cards: [],
  };
  const retry = [confirmed[0], regenerated];
  captureLiveTurn(retry, retry[0].cards![0].data.input[0], "receipt", {});
  regenerated.msgStatus = "finished";
  const pending = reconcileHistorySnapshot(retry, saved);
  expect(pending.map((m) => m.id)).toEqual(["local-u", "new-a"]);
  expect(hasPendingLiveTurn(pending)).toBe(true);
});

it("uses the server turn for assistant-only snapshots without duplicating its response", async () => {
  const { captureLiveTurn, reconcileHistorySnapshot } = await import(
    "./chatHistoryRefresh"
  );
  const u = user("local-u", "receipt");
  const a: Bubble = {
    ...assistant("local-a"),
    msgStatus: "generating",
    cards: [],
  };
  captureLiveTurn([u, a], u.cards![0].data.input[0], "receipt", {});
  a.cards = [
    {
      code: "AgentScopeRuntimeResponseCard",
      data: { status: "in_progress", output: [], metadata: { turn_id: "t1" } },
    },
  ];
  const saved = { ...a, id: "history-turn:t1" };
  expect(reconcileHistorySnapshot([u, a], [saved])).toEqual([u, a]);
});

it("captures a resumed assistant-only turn by persisted turn identity", async () => {
  const { captureResumedTurn, reconcileHistorySnapshot } = await import(
    "./chatHistoryRefresh"
  );
  const reply: Bubble = {
    ...assistant("saved-a"),
    msgStatus: "generating",
    cards: [
      {
        code: "AgentScopeRuntimeResponseCard",
        data: {
          status: "in_progress",
          metadata: { turn_id: "t1" },
          output: [],
        },
      },
    ],
  };
  expect(captureResumedTurn([reply], {})?.responseId).toBe("saved-a");
  const snapshot = JSON.parse(JSON.stringify(reply));
  snapshot.id = "history-turn:t1";
  expect(reconcileHistorySnapshot([reply], [snapshot])).toEqual([reply]);
  const other = JSON.parse(JSON.stringify(reply));
  other.id = "other";
  expect(captureResumedTurn([reply, other], {})).toBeUndefined();
});

it("keeps the display identity when an assistant-only terminal snapshot confirms the turn", async () => {
  const {
    captureResumedTurn,
    reconcileHistorySnapshot,
    confirmHistoryResponse,
  } = await import("./chatHistoryRefresh");
  const response: Bubble = {
    id: "local-response",
    role: "assistant",
    msgStatus: "generating",
    cards: [
      {
        code: "AgentScopeRuntimeResponseCard",
        data: { status: "in_progress", metadata: { turn_id: "t" }, output: [] },
      },
    ],
  };
  const visit = {};
  captureResumedTurn([response], visit);
  response.msgStatus = "finished";
  const snapshot: Bubble = {
    id: "history-turn:t",
    role: "assistant",
    msgStatus: "finished",
    cards: [
      {
        code: "AgentScopeRuntimeResponseCard",
        data: { status: "completed", metadata: { turn_id: "t" }, output: [] },
      },
    ],
  };
  expect(reconcileHistorySnapshot([response], [snapshot])[0].id).toBe(
    "local-response",
  );
  const confirmed = reconcileHistorySnapshot([response], [snapshot]);
  expect(
    confirmHistoryResponse(snapshot, [response], confirmed, visit).id,
  ).toBe(snapshot.id);
  const stillRunning = {
    ...snapshot,
    cards: [
      {
        ...snapshot.cards![0],
        data: {
          ...snapshot.cards![0].data,
          status: "in_progress",
        },
      },
    ],
  };
  const otherTurn = {
    ...snapshot,
    cards: [
      {
        ...snapshot.cards![0],
        data: {
          ...snapshot.cards![0].data,
          metadata: { turn_id: "next-turn" },
        },
      },
    ],
  };
  for (const missingOrUnconfirmed of [
    [],
    [stillRunning],
    [otherTurn],
    [snapshot, snapshot],
    [response],
  ]) {
    expect(
      confirmHistoryResponse(snapshot, [response], missingOrUnconfirmed, visit),
    ).toBe(snapshot);
  }
  expect(confirmHistoryResponse(snapshot, [response], confirmed, {})).toBe(
    snapshot,
  );
  expect(
    confirmHistoryResponse(
      snapshot,
      [response, { ...response, id: "ambiguous" }],
      confirmed,
      visit,
    ),
  ).toBe(snapshot);
  expect(confirmHistoryResponse(otherTurn, [response], confirmed, visit)).toBe(
    otherTurn,
  );
});

it("limits disconnected confirmation to the same unique owner, visit and turn", async () => {
  const {
    captureResumedTurn,
    getPendingHistoryWriter,
    reconcileHistorySnapshot,
    hasPendingLiveTurn,
  } = await import("./chatHistoryRefresh");
  const visit = {};
  const response: Bubble = {
    id: "writer",
    role: "assistant",
    msgStatus: "generating",
    cards: [
      {
        code: "AgentScopeRuntimeResponseCard",
        data: {
          status: "in_progress",
          metadata: { turn_id: "current-turn" },
          output: [],
        },
      },
    ],
  };
  captureResumedTurn([response], visit);
  const scope = getPendingHistoryWriter([response], visit)!;
  expect(scope).toBeDefined();
  expect(getPendingHistoryWriter([response], {})).toBeUndefined();
  expect(
    getPendingHistoryWriter([response, { ...response, id: "second" }], visit),
  ).toBeUndefined();
  const terminal = JSON.parse(JSON.stringify(response));
  terminal.cards[0].data.status = "completed";
  const differentTurn = JSON.parse(JSON.stringify(terminal));
  differentTurn.cards[0].data.metadata.turn_id = "prior-turn";
  expect(
    hasPendingLiveTurn(
      reconcileHistorySnapshot([response], [differentTurn], true, scope),
    ),
  ).toBe(true);
  const newOwner = JSON.parse(JSON.stringify(response));
  captureResumedTurn([newOwner], visit);
  expect(
    hasPendingLiveTurn(
      reconcileHistorySnapshot([newOwner], [terminal], true, scope),
    ),
  ).toBe(true);
  const noTurn = { ...response, cards: [] };
  expect(getPendingHistoryWriter([noTurn], visit)).toBeUndefined();
  expect(
    hasPendingLiveTurn(
      reconcileHistorySnapshot([noTurn], [terminal], true, scope),
    ),
  ).toBe(true);
  expect(
    hasPendingLiveTurn(
      reconcileHistorySnapshot([response], [terminal], false, scope),
    ),
  ).toBe(true);
  const confirmed = reconcileHistorySnapshot(
    [response],
    [terminal],
    true,
    scope,
  );
  expect(hasPendingLiveTurn(confirmed)).toBe(false);
  expect(reconcileHistorySnapshot([response], confirmed, true, scope)).toEqual(
    confirmed,
  );
});

it("does not align conflicting receipts belonging to distinct persisted users", () => {
  const previous = [user("local", "receipt"), assistant("reply")];
  const snapshot = [
    user("stored-1", "receipt", true),
    assistant("a1"),
    user("stored-2", "receipt", true),
    assistant("a2"),
  ];
  expect(preserveLiveBubbleIds(previous, snapshot)).toEqual(snapshot);
});

it("confirms a real SDK empty failure by the captured receipt without a user metadata rewrite", async () => {
  const sdk = await import(
    "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Chat/submission"
  );
  const {
    captureLiveTurn,
    reconcileHistorySnapshot,
    hasPendingLiveTurn,
    confirmHistoryResponse,
    getPendingHistoryWriter,
  } = await import("./chatHistoryRefresh");
  const request = sdk.createChatRequestMessage({ query: "empty failure" });
  const response = sdk.createChatResponseMessage();
  const input = request.cards![0].data.input[0];
  expect(input.metadata).toBeUndefined();
  const owner = captureLiveTurn([request, response], input, undefined, {})!;
  owner.receipt = "accepted-receipt";
  response.msgStatus = "finished";
  const saved = [
    user("stored-u", "accepted-receipt", true),
    {
      ...assistant("saved-a"),
      cards: [
        {
          code: "AgentScopeRuntimeResponseCard",
          data: {
            status: "failed",
            output: [],
            metadata: { turn_id: "persisted-turn" },
          },
        },
      ],
    },
  ];
  const confirmed = reconcileHistorySnapshot([request, response], saved);
  expect(confirmed.map((m) => m.id)).toEqual([request.id, response.id]);
  expect(hasPendingLiveTurn(confirmed)).toBe(false);
  expect(historyPagingId(confirmed[0])).toBe("stored-u");
  const storedSlot = { ...response, history: true };
  const scope = { owner, receipt: "accepted-receipt" };
  const projected = confirmHistoryResponse(
    storedSlot,
    [request, response],
    confirmed,
    owner.visit,
    scope,
  );
  expect(projected.id).toBe(storedSlot.id);
  expect(projected.cards).toEqual(confirmed[1].cards);
  expect(projected).toMatchObject({ history: true });
  response.msgStatus = "generating";
  const previous = [request, response];
  expect(getPendingHistoryWriter(previous, owner.visit)).toEqual(scope);
  expect(getPendingHistoryWriter(previous, {})).toBeUndefined();
  expect(getPendingHistoryWriter([response], owner.visit)).toBeUndefined();
  expect(
    getPendingHistoryWriter(
      [request, assistant("interposed"), response],
      owner.visit,
    ),
  ).toBeUndefined();
  expect(
    getPendingHistoryWriter(
      [request, response, user("duplicate", owner.receipt!)],
      owner.visit,
    ),
  ).toBeUndefined();
  const alignedReply = { ...saved[1], id: response.id };
  const invalidSnapshots = [
    [],
    [user("wrong", "unrelated", true), alignedReply],
    [saved[0], user("duplicate", owner.receipt!, true), alignedReply],
    [saved[0], user("interposed", "other", true), alignedReply],
    [saved[0], alignedReply, alignedReply],
    [saved[0], alignedReply, { ...alignedReply, id: "second-reply" }],
  ];
  for (const snapshot of invalidSnapshots) {
    expect(
      hasPendingLiveTurn(
        reconcileHistorySnapshot(previous, snapshot, true, scope),
      ),
    ).toBe(true);
    expect(
      confirmHistoryResponse(
        storedSlot,
        previous,
        snapshot,
        owner.visit,
        scope,
      ),
    ).toBe(storedSlot);
  }
  for (const receipt of [undefined, "", "wrong"]) {
    expect(
      hasPendingLiveTurn(
        reconcileHistorySnapshot(previous, saved, true, { owner, receipt }),
      ),
    ).toBe(true);
  }
  expect(
    hasPendingLiveTurn(reconcileHistorySnapshot(previous, saved, false, scope)),
  ).toBe(true);
  owner.receipt = undefined;
  expect(getPendingHistoryWriter(previous, owner.visit)).toBeUndefined();
  owner.receipt = "accepted-receipt";
  owner.freshUser = false;
  expect(getPendingHistoryWriter(previous, owner.visit)).toBeUndefined();
  expect(
    hasPendingLiveTurn(reconcileHistorySnapshot(previous, saved, true, scope)),
  ).toBe(true);
  owner.freshUser = true;
  const regenerated = sdk.createChatResponseMessage();
  const regeneratedOwner = captureLiveTurn(
    [request, regenerated],
    input,
    owner.receipt,
    owner.visit,
  )!;
  expect(regeneratedOwner.freshUser).toBe(false);
  expect(
    getPendingHistoryWriter([request, regenerated], owner.visit),
  ).toBeUndefined();
  expect(
    hasPendingLiveTurn(
      reconcileHistorySnapshot([request, regenerated], saved, true, scope),
    ),
  ).toBe(true);
});

it("protects SDK allocation while an earlier failed pair awaits confirmation", async () => {
  const sdk = await import(
    "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Chat/submission"
  );
  const { captureLiveTurn, hasUncapturedLiveTurn } = await import(
    "./chatHistoryRefresh"
  );
  const first = sdk.createChatRequestMessage({ query: "first" });
  const failed = sdk.createChatResponseMessage();
  captureLiveTurn([first, failed], first.cards![0].data.input[0], "r1", {});
  failed.msgStatus = "finished";
  const second = sdk.createChatRequestMessage({ query: "second" });
  expect(hasUncapturedLiveTurn([first, failed, second], true)).toBe(true);
  const reply = sdk.createChatResponseMessage();
  const messages = [first, failed, second, reply];
  expect(hasUncapturedLiveTurn(messages, true)).toBe(true);
  captureLiveTurn(messages, second.cards![0].data.input[0], "r2", {});
  expect(hasUncapturedLiveTurn(messages, true)).toBe(false);
});
