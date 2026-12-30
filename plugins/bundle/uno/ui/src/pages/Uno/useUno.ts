import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../../api/request";
import {
  checkedMission,
  runAgent,
  type AgentTurn,
  type Grant,
} from "../../api/modules/agent";
import { missionApi, type Mission } from "../../api/modules/missions";
import {
  unoApi,
  type UnoAnswer,
  type UnoAttention,
  type UnoFeedback,
  type UnoOverview,
  type UnoQuestion,
} from "../../api/modules/uno";
import { UNO_ATTENTION_CHANGED, UNO_SETTINGS_CHANGED } from "./owner";
import { useUnoLanguage } from "./text";
import type { Page } from "../../api/modules/threads";

export type Operation =
  | { agent?: string }
  | { item: UnoAttention; action: UnoFeedback };

export interface BriefClock {
  server: number;
  received: number;
}

export function serverTime(clock?: BriefClock) {
  return clock && Number.isFinite(clock.server)
    ? clock.server + Math.max(0, Date.now() - clock.received) / 1000
    : Date.now() / 1000;
}

const priority: Record<UnoAttention["kind"], number> = {
  approval: 0,
  failed: 1,
  timed_out: 1,
  update: 2,
  completed: 3,
};

// A single failed expert may be rechecked without fetching or overwriting the
// other experts. The overall refresh timestamp continues to refer to all.
function replaceAgent(data: UnoOverview, update: UnoOverview, id: string) {
  const byAgent = <T extends { agent_id?: string | null }>(
    current: T[],
    fresh: T[],
  ) => [
    ...current.filter((x) => x.agent_id !== id),
    ...fresh.filter((x) => x.agent_id === id),
  ];
  return {
    ...data,
    // A partial read has no comparable full alert snapshot.
    attention_revision: undefined,
    agents: byAgent(data.agents, update.agents),
    issues: [
      ...byAgent(data.issues, update.issues),
      ...update.issues.filter((x) => !x.agent_id),
    ],
    items: byAgent(data.items, update.items).sort(
      (a, b) => (b.updated_at ?? 0) - (a.updated_at ?? 0),
    ),
    attention: [
      ...data.attention.filter((x) => x.evidence.agent_id !== id),
      ...update.attention.filter((x) => x.evidence.agent_id === id),
    ].sort(
      (a, b) =>
        priority[a.kind] - priority[b.kind] || b.created_at - a.created_at,
    ),
    limited: data.limited || update.limited,
  };
}

export function useBrief(
  current: () => boolean,
  invalidate: (error: unknown) => boolean,
  resetConversation: () => void,
  acceptRevision: (value?: string) => boolean,
) {
  const [data, setData] = useState<UnoOverview>();
  const [clock, setClock] = useState<BriefClock>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<{
    cause: unknown;
    operation: Operation;
  }>();
  const active = useRef<AbortController | null>(null);
  const scope = useRef<{
    agents: Set<string>;
    memory: boolean;
    proactive: boolean;
  }>();
  const { say } = useUnoLanguage();
  const run = useCallback(
    async (operation: Operation = {}) => {
      if (active.current || !current()) return;
      const controller = new AbortController();
      active.current = controller;
      const { signal } = controller;
      setError(undefined);
      setNotice("");
      setBusy(true);
      let retry = operation;
      try {
        if ("item" in operation) {
          const { item, action } = operation;
          try {
            await unoApi.feedback(item.id, action, signal);
          } catch (cause) {
            if (
              !(cause instanceof ApiError) ||
              cause.status !== 409 ||
              cause.reason !== "UNO_NOTICE_STALE"
            )
              throw cause;
            // Another client has already acted. Never replay its feedback.
            retry = {};
          }
          if (signal.aborted || !current()) return;
          setData(
            (prev) =>
              prev && {
                ...prev,
                attention_revision: undefined,
                attention: prev.attention.filter((x) => x.id !== item.id),
              },
          );
          setNotice(
            !("item" in retry)
              ? say(
                  "这条提醒已处理或已失效。",
                  "This alert was already handled or has expired.",
                )
              : action === "snooze"
              ? say("已推迟 1 小时", "Snoozed for 1 hour")
              : say("已忽略这条提醒", "Alert dismissed"),
          );
          window.dispatchEvent(new Event(UNO_ATTENTION_CHANGED));
        }
        if (!("item" in retry)) {
          const { agent } = retry;
          const fresh = await unoApi.overview(signal, agent);
          if (
            signal.aborted ||
            !current() ||
            !acceptRevision(fresh.scope_revision)
          )
            return;
          // A change from another device has no local storage event. Never
          // merge a narrowed scope with old evidence from other experts.
          const previous = scope.current;
          const agents = new Set(fresh.agents.map((a) => a.agent_id));
          if (
            previous &&
            (previous.memory !== fresh.include_memory ||
              previous.proactive !== fresh.proactive ||
              [...previous.agents].some(
                (id) => (!agent || agent === id) && !agents.has(id),
              ))
          ) {
            if (agent) {
              // A single-expert read cannot safely reconstruct the directory.
              window.dispatchEvent(new Event(UNO_SETTINGS_CHANGED));
              return;
            }
            resetConversation();
          }
          if (!agent)
            scope.current = {
              agents,
              memory: fresh.include_memory,
              proactive: fresh.proactive,
            };
          else if (agents.has(agent)) previous?.agents.add(agent);
          setClock({ server: fresh.generated_at, received: Date.now() });
          setData((prev) =>
            prev && agent ? replaceAgent(prev, fresh, agent) : fresh,
          );
          if (
            agent &&
            !fresh.issues.length &&
            fresh.agents.some((a) => a.agent_id === agent)
          )
            setNotice(
              say("已重新读取该专家的进展", "Expert progress refreshed"),
            );
        }
      } catch (cause) {
        if (!signal.aborted && current() && !invalidate(cause))
          setError({ cause, operation: retry });
      } finally {
        if (active.current === controller) {
          active.current = null;
          setBusy(false);
        }
      }
    },
    [current, invalidate, resetConversation, acceptRevision, say],
  );
  useEffect(() => {
    void run();
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [run]);
  return { data, clock, busy, notice, error, run };
}

interface Turn {
  auto?: AgentTurn;
  id: number;
  past?: number;
  unavailable?: boolean;
  request: UnoQuestion;
  projects?: [string, string];
  result?: UnoAnswer;
  clock?: BriefClock;
  error?: unknown;
  stopped?: boolean;
}

export type ActionDecision = "confirm" | "cancel";
type AnswerOffer = (decision: ActionDecision, words: string) => boolean;
export type RegisterOffer = (
  turnId: number,
  respond?: AnswerOffer,
) => () => void;

export function useConversation(
  current: () => boolean,
  invalidate: (error: unknown) => boolean,
  acceptRevision: (value?: string) => boolean,
) {
  const { say } = useUnoLanguage();
  const [grant, setGrant] = useState<Grant>();
  const authorized = useRef<Grant>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [anchor, setAnchor] = useState<number>();
  const [pending, setPending] = useState<number>();
  const [model, setModel] = useState(false);
  const [checking, setChecking] = useState<number>();
  const modelBusy =
    checking !== undefined ||
    (pending !== undefined &&
      turns.some((turn) => turn.id === pending && turn.request.use_model));
  const active = useRef<{
    id: number;
    controller: AbortController;
    automatic?: boolean;
  }>();
  const sequence = useRef(0);
  const writer = useRef<typeof unoApi.ask>();
  const offers = useRef(new Map<number, AnswerOffer | undefined>());
  const registerOffer = useCallback<RegisterOffer>((id, respond) => {
    offers.current.set(id, respond);
    return () => {
      offers.current.delete(id);
    };
  }, []);
  const answerOffer = (
    decision: ActionDecision,
    words: string,
    agent: string,
  ) => {
    if (!current() || active.current || offers.current.size !== 1) return false;
    const last = turns[turns.length - 1];
    if (!last || (last.request.agent_ids?.[0] ?? "") !== agent) return false;
    return offers.current.get(last.id)?.(decision, words) ?? false;
  };
  useEffect(() => () => active.current?.controller.abort(), []);
  const reset = useCallback(() => {
    active.current?.controller.abort();
    active.current = undefined;
    setPending(undefined);
    setChecking(undefined);
    setModel(false);
    authorized.current = undefined;
    setGrant(undefined);
    offers.current.clear();
    setAnchor(undefined);
    setTurns([]);
  }, []);
  const restore = useCallback(
    (page: Page, earlier = false) => {
      if (!earlier) reset();
      const recovered: Turn[] = page.turns.map((t) => ({
        id: ++sequence.current,
        request: t.request,
        result: t.result || undefined,
        past: t.generated_at,
        unavailable: t.result === null,
        clock: { server: page.server_time, received: Date.now() },
      }));
      setTurns((prev) => (earlier ? [...recovered, ...prev] : recovered));
    },
    [reset],
  );
  const stop = (id: number) => {
    const running = active.current;
    if (!running || running.id !== id || !current()) return;
    active.current = undefined;
    running.controller.abort();
    setPending(undefined);
    setTurns((prev) =>
      prev.map((turn) =>
        turn.id === id
          ? {
              ...turn,
              stopped: true,
              auto: turn.auto && { ...turn.auto, uncertain: true },
            }
          : turn,
      ),
    );
  };
  const authorize = (next?: Grant) => {
    if (next && (!current() || active.current || modelBusy)) return;
    if (active.current?.automatic) stop(active.current.id);
    setAnchor(undefined);
    setModel(false);
    authorized.current = next;
    setGrant(next);
  };
  const refreshMission = useCallback(
    (turnId: number, mission: Mission) => {
      if (!current()) return;
      setTurns((prev) =>
        prev.map((t) =>
          t.id === turnId &&
          t.auto &&
          t.auto.input.request_id === mission.id &&
          (!t.auto.mission || mission.version >= t.auto.mission.version)
            ? { ...t, auto: { ...t.auto, mission } }
            : t,
        ),
      );
    },
    [current],
  );
  const startCheck = (id: number) => {
    if (modelBusy || !current()) return;
    setModel(false);
    setChecking(id);
  };
  const finishCheck = (id: number) =>
    setChecking((turn) => (turn === id ? undefined : turn));
  const researchProjects = (
    request: UnoQuestion,
    projects: [string, string],
  ) => {
    if (active.current || !current()) return;
    const turn = { id: ++sequence.current, request, projects };
    setTurns((prev) => [...prev, turn]);
  };
  const ask = async (
    request: UnoQuestion,
    retry?: number,
    auto?: AgentTurn,
    checkOnly = false,
  ) => {
    if (active.current || !current() || (request.use_model && modelBusy))
      return;
    if (
      auto &&
      !checkOnly &&
      (authorized.current?.session !== auto.session ||
        authorized.current.remember !== auto.input.remember ||
        auto.uncertain ||
        auto.mission)
    )
      return;
    // Consent belongs to a single model request, including explicit retries
    // of earlier turns. Leave any draft and its selected expert untouched.
    if (request.use_model) setModel(false);
    const controller = new AbortController();
    const { signal } = controller;
    const id = retry ?? ++sequence.current;
    active.current = { id, controller, automatic: !!auto };
    const update = (patch: Partial<Turn>) => {
      setTurns((prev) =>
        prev.map((turn) => (turn.id === id ? { ...turn, ...patch } : turn)),
      );
    };
    if (retry !== undefined) update({ error: undefined, stopped: false });
    else setTurns((prev) => [...prev, { id, request, auto }]);
    setPending(id);
    try {
      if (auto) {
        // Never post an automatic turn to a saved thread. A receipt check is
        // read-only, including after consent has been withdrawn.
        if (checkOnly) {
          const job = await missionApi.get(auto.input.request_id, signal);
          if (
            signal.aborted ||
            !current() ||
            !acceptRevision(job.scope_revision)
          )
            return;
          checkedMission(job, auto.input);
          update({
            auto: { ...auto, mission: job, uncertain: false, missing: false },
            result: {
              mode: "local",
              scope_revision: job.scope_revision,
              items: [],
              issues: [],
              limited: false,
              generated_at: job.updated_at,
              answer: say(
                "已找到原任务，未重新提交。",
                "Found the original mission. Nothing was resubmitted.",
              ),
            },
          });
        } else {
          const data = await runAgent(auto.input, signal);
          if (
            signal.aborted ||
            !current() ||
            authorized.current?.session !== auto.session ||
            !acceptRevision(data.scope_revision)
          )
            return;
          update({
            auto: {
              ...auto,
              mission: data.mission ?? undefined,
              related: data.related?.id,
              format: data.format ?? undefined,
              missing: false,
            },
            result: data.result,
            clock: { server: data.result.generated_at, received: Date.now() },
          });
        }
        return;
      }
      const result = await (writer.current ?? unoApi.ask)(request, signal);
      if (!signal.aborted && current() && acceptRevision(result.scope_revision))
        update({
          result,
          clock: { server: result.generated_at, received: Date.now() },
        });
    } catch (error) {
      if (!signal.aborted && current() && !invalidate(error)) {
        if (
          error instanceof ApiError &&
          error.reason === "UNO_CONTEXT_CHANGED"
        ) {
          // Revoke only the rejected reference. Never reuse the same evidence
          // in a retry, including a manually selected older answer.
          setTurns((prev) =>
            prev.map((t) => {
              if (t.id === id) return { ...t, result: undefined, error };
              if (
                request.context_ref &&
                t.result?.context_ref === request.context_ref
              )
                return { ...t, result: undefined, unavailable: true };
              return t;
            }),
          );
        } else if (auto) {
          const missing =
            checkOnly &&
            error instanceof ApiError &&
            error.status === 404 &&
            error.reason === "UNO_MISSION_NOT_FOUND";
          update({
            error,
            auto: {
              ...auto,
              missing,
              uncertain:
                !missing &&
                (checkOnly ||
                  !(error instanceof ApiError) ||
                  error.status >= 500 ||
                  error.status === 408),
            },
          });
        } else update({ error });
      }
    } finally {
      if (active.current?.controller === controller) {
        active.current = undefined;
        setPending(undefined);
      }
    }
  };
  return {
    grant,
    authorize,
    refreshMission,
    turns,
    anchor,
    setAnchor,
    restore,
    writer,
    pending,
    researchProjects,
    ask,
    answerOffer,
    registerOffer,
    stop,
    reset,
    model,
    setModel,
    modelBusy,
    checking,
    startCheck,
    finishCheck,
  };
}
export type ConversationState = ReturnType<typeof useConversation>;
