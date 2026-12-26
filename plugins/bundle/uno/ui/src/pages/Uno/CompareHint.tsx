import React from "react";
import { useEffect, useId, useState } from "react";
import type { UnoAttention } from "../../api/modules/uno";
import { serverTime, type BriefClock } from "./useUno";
import { researchQuestion, useUnoLanguage } from "./text";
import styles from "./index.module.less";

const WINDOW_SECONDS = 72 * 3600;

interface Group {
  topic: string;
  latest: number;
  experts: Map<string, number>;
}

function recentGroup(items: UnoAttention[], now: number) {
  const groups = new Map<string, Group>();
  for (const item of items) {
    if (item.kind !== "update" || typeof item.topic !== "string") continue;
    const id = item.evidence.agent_id;
    const time = item.created_at;
    if (
      !id ||
      !Number.isFinite(time) ||
      time > now ||
      now - time >= WINDOW_SECONDS
    )
      continue;
    const topic = item.topic.trim();
    if (!topic) continue;
    const key = topic.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
    let group = groups.get(key);
    if (!group) {
      group = { topic, latest: time, experts: new Map() };
      groups.set(key, group);
    }
    if (time > group.latest) {
      group.latest = time;
      group.topic = topic;
    }
    group.experts.set(id, Math.max(time, group.experts.get(id) ?? 0));
  }
  let best: Group | undefined;
  for (const group of groups.values()) {
    if (group.experts.size > 1 && (!best || group.latest > best.latest))
      best = group;
  }
  return best;
}

// A hint is derived solely from visible updates. Do this off the initial
// render path and retire it even if this tab outlives the 72-hour window.
export function CompareHint({
  items,
  clock,
  prefill,
}: {
  items: UnoAttention[];
  clock: BriefClock;
  prefill: (question: string) => void;
}) {
  const { say } = useUnoLanguage();
  const description = useId();
  const [hint, setHint] = useState<{
    source: UnoAttention[];
    topic: string;
    count: number;
  }>();
  useEffect(() => {
    if (!Number.isFinite(clock.server)) return;
    let timer: number | undefined;
    const refresh = () => {
      const now = serverTime(clock);
      const group = recentGroup(items, now);
      if (!group) {
        setHint(undefined);
        return;
      }
      setHint({ source: items, topic: group.topic, count: group.experts.size });
      let first = group.latest;
      for (const last of group.experts.values()) first = Math.min(first, last);
      timer = window.setTimeout(
        refresh,
        Math.ceil((first + WINDOW_SECONDS - now) * 1000),
      );
    };
    if (typeof window.requestIdleCallback === "function") {
      const idle = window.requestIdleCallback(refresh, { timeout: 450 });
      return () => {
        window.cancelIdleCallback(idle);
        window.clearTimeout(timer);
      };
    }
    timer = window.setTimeout(refresh, 0);
    return () => window.clearTimeout(timer);
  }, [clock, items]);
  if (!hint || hint.source !== items) return null;
  const { count, topic } = hint;
  const question = say("对照「" + topic + "」", "Compare «" + topic + "»");
  const summary = say(
    count + " 位专家更新了「" + topic + "」",
    count + " experts updated “" + topic + "”",
  );
  return (
    <div className={styles.compare}>
      <span id={description} title={summary}>
        {summary}
      </span>
      <span aria-hidden>·</span>
      <button
        type="button"
        aria-describedby={description}
        title={question}
        onClick={() => prefill(question)}
      >
        {say("对照记录", "Compare")}
      </button>
      <button
        type="button"
        aria-describedby={description}
        onClick={() => prefill(researchQuestion(topic, say))}
      >
        {say("调研该项目", "Research this project")}
      </button>
    </div>
  );
}
