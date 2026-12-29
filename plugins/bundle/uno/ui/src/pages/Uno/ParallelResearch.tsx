import React, {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { LoaderCircle, RefreshCw, UsersRound } from "lucide-react";
import { unoApi, type UnoAnswer } from "../../api/modules/uno";
import { AnswerText } from "./Evidence";
import {
  failure,
  reason,
  researchQuestion,
  type ReviewPair,
  type Say,
  useUnoLanguage,
} from "./text";
import styles from "./index.module.less";
import local from "./parallelResearch.module.less";

interface Props {
  topics: [string, string];
  agent: string;
  current: () => boolean;
  invalidate: (error: unknown) => boolean;
  acceptRevision: (revision?: string) => boolean;
  openPair: (draft: ReviewPair) => void;
}

type Search =
  | { status: "loading" | "stopped" | "invalid" }
  | { status: "error"; error: unknown }
  | { status: "done"; result: UnoAnswer; received: number };

function useProject(
  topic: string,
  { agent, current, invalidate, acceptRevision }: Props,
) {
  const { say, language } = useUnoLanguage();
  // A transcript turn owns its original scope and language across retries.
  const [request] = useState(() => ({
    question: researchQuestion(topic, say),
    language,
    use_model: false,
    ...(agent ? { agent_ids: [agent] } : {}),
  }));
  const [state, setState] = useState<Search>({ status: "loading" });
  const active = useRef<AbortController>();
  const cancel = useCallback(() => {
    active.current?.abort();
    active.current = undefined;
  }, []);
  const run = useCallback(async () => {
    if (!current() || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const valid = () => !controller.signal.aborted && current();
    setState({ status: "loading" });
    try {
      const result = await unoApi.ask(request, controller.signal);
      if (!valid() || !acceptRevision(result.scope_revision)) return;
      if (
        !result.scope_revision ||
        result.mode !== "local" ||
        result.action ||
        !result.research_brief ||
        result.scoped !== !!agent ||
        (result.topic != null && result.topic !== topic) ||
        (agent && result.items.some((item) => item.agent_id !== agent))
      ) {
        setState({ status: "invalid" });
        return;
      }
      setState({ status: "done", result, received: Date.now() });
    } catch (error) {
      if (valid() && !invalidate(error)) setState({ status: "error", error });
    } finally {
      if (active.current === controller) active.current = undefined;
    }
  }, [agent, topic, request, current, invalidate, acceptRevision]);
  useLayoutEffect(() => {
    // Let StrictMode discard the first mount before issuing either request.
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) void run();
    });
    return () => {
      mounted = false;
      cancel();
    };
  }, [run, cancel]);
  const stop = () => {
    if (!active.current || !current()) return;
    cancel();
    setState({ status: "stopped" });
  };
  return { state, run, stop };
}

function progress(state: Search, say: Say) {
  if (state.status === "loading") return say("检索中", "Searching");
  if (state.status === "stopped") return say("已停止等待", "Stopped waiting");
  if (state.status !== "done") return say("未完成", "Incomplete");
  const { items, limited, issues } = state.result;
  const count = items.length;
  return (
    say(count + " 条来源", count + (count === 1 ? " source" : " sources")) +
    (limited || issues.length ? say(" · 覆盖有限", " · Partial") : "")
  );
}

export function ParallelResearch(props: Props) {
  const { topics, agent, current, openPair } = props;
  const { say } = useUnoLanguage();
  const id = useId();
  const [selected, select] = useState(0);
  const first = useProject(topics[0], props);
  const second = useProject(topics[1], props);
  const searches = [first, second];
  const ready =
    !agent &&
    searches.every(
      ({ state }) => state.status === "done" && state.result.items.length > 0,
    );
  const review = () => {
    if (ready && current())
      openPair([
        { topic: topics[0], goal: "" },
        { topic: topics[1], goal: "" },
      ]);
  };
  return (
    <div className={local.research}>
      <div className={local.scope}>
        {agent
          ? say(
              "本地调研 · 仅限所选专家",
              "Local research · Selected expert only",
            )
          : say(
              "本地调研 · 全部可见专家",
              "Local research · All visible experts",
            )}
      </div>
      <div
        className={local.tabs}
        role="tablist"
        aria-label={say("项目调研结果", "Project research results")}
      >
        {searches.map(({ state }, index) => (
          <button
            key={index}
            type="button"
            role="tab"
            id={id + "-tab-" + index}
            aria-controls={id + "-panel-" + index}
            aria-selected={index === selected}
            aria-label={topics[index]}
            aria-describedby={id + "-status-" + index}
            title={topics[index]}
            tabIndex={index === selected ? 0 : -1}
            onClick={() => select(index)}
            onKeyDown={(event) => {
              if (
                !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
              )
                return;
              event.preventDefault();
              const next =
                event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
              select(next);
              document.getElementById(id + "-tab-" + next)?.focus();
            }}
          >
            <strong>{topics[index]}</strong>
            <span id={id + "-status-" + index} aria-live="polite">
              {state.status === "loading" && (
                <LoaderCircle aria-hidden size={13} className={styles.spin} />
              )}
              {progress(state, say)}
            </span>
          </button>
        ))}
      </div>
      {searches.map(({ state, run, stop }, index) => {
        const result = state.status === "done" ? state.result : undefined;
        return (
          <div
            key={index}
            role="tabpanel"
            id={id + "-panel-" + index}
            aria-labelledby={id + "-tab-" + index}
            hidden={index !== selected}
          >
            {state.status === "loading" && (
              <button className={styles.more} type="button" onClick={stop}>
                {say("停止等待", "Stop waiting")}
              </button>
            )}
            {state.status === "error" && (
              <p className={styles.failure} role="alert">
                {failure(state.error, say)}
              </p>
            )}
            {state.status === "invalid" && (
              <p className={styles.failure} role="alert">
                {say(
                  "无法核对本次调研的项目或来源范围。请重新读取此项目。",
                  "Could not verify the project or scope. Retry this project.",
                )}
              </p>
            )}
            {state.status === "done" && (
              <>
                <AnswerText
                  research
                  answer={state.result.answer}
                  items={state.result.items}
                  clock={{
                    server: state.result.generated_at,
                    received: state.received,
                  }}
                />
                {!!state.result.issues.length && (
                  <ul className={styles.issues}>
                    {state.result.issues.map((issue, i) => (
                      <li key={i}>
                        {issue.agent_id && issue.agent_id + " · "}
                        {reason(issue.code, say)}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
            {state.status !== "loading" &&
              (!result?.items.length ||
                result.issues.length > 0 ||
                result.limited) && (
                <button
                  type="button"
                  onClick={() => void run()}
                  className={styles.more}
                >
                  <RefreshCw size={14} aria-hidden />
                  {say("仅重试此项目", "Retry this project only")}
                </button>
              )}
          </div>
        );
      })}
      {ready && (
        <div className={local.review}>
          <button type="button" onClick={review}>
            <UsersRound size={15} aria-hidden />
            {say("并行交给专家复核", "Review both projects with experts")}
          </button>
          <span>
            {say(
              "先看分工，确认后才执行。",
              "Preview the assignments before confirming.",
            )}
          </span>
        </div>
      )}
    </div>
  );
}
