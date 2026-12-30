import type { PendingApproval } from "../api/modules/console";

export type SessionApproval = Pick<
  PendingApproval,
  "request_id" | "root_session_id" | "agent_id" | "owner_agent_id"
>;

/** Use the same owner and root runtime ID as the composer. One runtime
 * can belong to more than one Chat; only route a unique match. */
export function sessionApprovalRequests<
  T extends { sessionId?: string; agentId?: string },
>(
  sessions: readonly T[],
  approvals: readonly SessionApproval[] | undefined,
  owner?: string,
) {
  const result = new Map<T, string>();
  if (!approvals?.length) return result;
  const byRuntime = new Map<string, T | null>();
  for (const session of sessions) {
    const agentId = owner ?? session.agentId;
    if (!agentId || !session.sessionId) continue;
    const key = JSON.stringify([agentId, session.sessionId]);
    byRuntime.set(key, byRuntime.has(key) ? null : session);
  }
  for (const request of approvals) {
    const session = byRuntime.get(
      JSON.stringify([
        request.owner_agent_id || request.agent_id,
        request.root_session_id,
      ]),
    );
    if (session && request.request_id && !result.has(session))
      result.set(session, request.request_id);
  }
  return result;
}
