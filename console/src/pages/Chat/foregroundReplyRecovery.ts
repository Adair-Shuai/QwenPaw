import { hasSavedReply } from "./chatHistoryRefresh";
import type { LiveChatStreamActivity } from "./liveDeltaBatch";
import type sessionApi from "./sessionApi";

export type SavedChatSession = NonNullable<
  Awaited<ReturnType<typeof sessionApi.refreshSession>>
>;

const QUIET_MS = 10_000;

/** Recover a local SSE connection that remains open after the server is idle. */
export class ForegroundReplyRecovery {
  private current?: {
    receipt: string;
    agent: string;
    visit?: object;
    stream: LiveChatStreamActivity;
    nextCheckAt: number;
    delay: number;
  };

  begin(
    receipt: string,
    agent: string,
    visit?: object,
  ): LiveChatStreamActivity {
    const stream = { lastFrameAt: performance.now(), revision: 0 };
    this.current = {
      receipt,
      agent,
      visit,
      stream,
      nextCheckAt: 0,
      delay: QUIET_MS,
    };
    return stream;
  }

  owns(receipt: string, agent: string, visit: object): boolean {
    const turn = this.current;
    return (
      turn?.receipt === receipt && turn.agent === agent && turn.visit === visit
    );
  }

  async checkIdle(
    receipt: string,
    agent: string,
    read: () => Promise<SavedChatSession | undefined>,
    stillCurrent: () => boolean,
  ): Promise<SavedChatSession | undefined> {
    const turn = this.current;
    const now = performance.now();
    if (
      !turn ||
      turn.receipt !== receipt ||
      turn.agent !== agent ||
      !turn.stream.detach ||
      now - turn.stream.lastFrameAt < QUIET_MS ||
      now < turn.nextCheckAt
    )
      return;
    const { revision, detach } = turn.stream;
    turn.nextCheckAt = now + turn.delay;
    turn.delay = Math.min(60_000, turn.delay * 2);
    const saved = await read();
    if (
      this.current !== turn ||
      turn.stream.revision !== revision ||
      turn.stream.detach !== detach ||
      !stillCurrent() ||
      !saved ||
      saved.generating ||
      !hasSavedReply(saved.messages, receipt)
    )
      return;
    detach();
    return saved;
  }
}
