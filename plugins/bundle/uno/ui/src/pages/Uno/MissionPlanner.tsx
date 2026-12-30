import React, { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  GitFork,
  LoaderCircle,
  Play,
  Plus,
  Sparkles,
  SquareTerminal,
  Trash2,
} from "lucide-react";
import {
  missionApi,
  type Mission,
  type MissionInput,
  type MissionStep,
  type StepSpec,
} from "../../api/modules/missions";
import { requestId } from "../../api/modules/reviews";
import { ApiError } from "../../api/request";
import { Link } from "../../core/navigation";
import type { MissionProps } from "./MissionDesk";
import { DispatchSession } from "./MissionDispatch";
import { AutonomyChoice } from "./MissionAutonomy";
import { expertName, kinds, missionError } from "./MissionText";
import { useUnoLanguage } from "./text";
import styles from "./index.module.less";
import css from "./mission.module.less";

// An editor key remains attached to its step when rows move or are deleted.
// Only the wire format numbers dependencies by position.
interface Draft extends Omit<StepSpec, "depends_on"> {
  key: string;
  inputs: string[];
}
function editSteps(specs: StepSpec[]) {
  const keys = specs.map(() => requestId());
  return specs.map(({ instruction, kind, agent_id, depends_on }, i) => ({
    key: keys[i],
    instruction,
    kind,
    agent_id,
    inputs: depends_on.map((n) => keys[n - 1]),
  }));
}
function toSpecs(rows: Draft[]): StepSpec[] {
  return rows.map(({ instruction, kind, agent_id, inputs }) => ({
    instruction: instruction.trim(),
    kind,
    agent_id,
    depends_on: inputs.map((key) => rows.findIndex((r) => r.key === key) + 1),
  }));
}

interface Retry {
  job: Mission;
  step: MissionStep;
  close: () => void;
}

export function MissionPlanner({
  scopedAgent,
  goal: initial,
  dispatchEnabled,
  retry,
  projectId,
  template,
  agents,
  current,
  invalidate,
  acceptRevision,
  select,
}: MissionProps & { retry?: Retry }) {
  const { say, language } = useUnoLanguage();
  const [goal, setGoal] = useState(
    retry?.step.instruction ?? template?.goal ?? initial,
  );
  const [rows, setRows] = useState<Draft[]>(() =>
    editSteps(
      retry
        ? [retry.step]
        : template?.steps.slice(0, template.autonomy?.original_steps) || [],
    ),
  );
  const [revision, setRevision] = useState(
    retry?.job.scope_revision ?? template?.scope_revision,
  );
  const [allowTools, setAllowTools] = useState(false);
  const [allowTransfer, setAllowTransfer] = useState(false);
  const [rounds, setRounds] = useState(0);
  const [phrases, setPhrases] = useState("");
  useLayoutEffect(() => {
    setPhrases("");
  }, [goal, revision, language, projectId]);
  const terms = rounds
    ? phrases
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const invalidTerms =
    terms.length > 5 ||
    new Set(terms).size !== terms.length ||
    terms.some((term) => Array.from(term).length > 80);
  const roster = JSON.stringify(
    agents.map((agent) => [agent.agent_id, agent.name]),
  );
  // Approvals apply only to this exact draft, including edits that were undone.
  useLayoutEffect(() => {
    setRounds(0);
    setAllowTools(false);
    setAllowTransfer(false);
  }, [rows, goal, revision, dispatchEnabled, roster, language, projectId]);
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const [smartFailure, setSmartFailure] = useState("");
  const [busy, setBusy] = useState<"local" | "smart" | "confirm" | "check">();
  const [uncertain, setUncertain] = useState(false);
  const request = useRef<MissionInput>();
  const active = useRef<AbortController>();
  const planning = useRef<AbortController>();
  useLayoutEffect(() => {
    // Do not issue a second preview after the roster or scope changes.
    // A confirmation already in progress has its own receipt checks.
    const preview = planning.current;
    if (preview && preview === active.current) {
      preview.abort();
      active.current = undefined;
      planning.current = undefined;
      setBusy(undefined);
    }
    setSmartFailure("");
  }, [scopedAgent, roster, language, projectId, dispatchEnabled, goal]);
  const list = useRef<HTMLDivElement>(null);
  const focus = useRef<string>();
  useLayoutEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );
  useLayoutEffect(() => {
    if (focus.current) {
      list.current
        ?.querySelector<HTMLTextAreaElement>(
          '[data-row="' + focus.current + '"] textarea',
        )
        ?.focus();
      focus.current = undefined;
    }
  }, [rows]);
  const validGoal = !!goal.trim() && Array.from(goal.trim()).length <= 2000;
  const locked = !!busy || uncertain;
  const missing = (row: Draft) =>
    scopedAgent && row.agent_id !== scopedAgent
      ? true
      : row.agent_id
      ? !agents.some((a) => a.agent_id === row.agent_id)
      : row.kind !== "research";
  const invalid = rows.findIndex(
    (row) => !row.instruction.trim() || missing(row),
  );
  const tools = rows.flatMap((row, i) =>
    row.kind === "dispatch" ? [{ row, slot: i + 1 }] : [],
  );
  const duplicate = tools.find(({ row }, i) =>
    tools
      .slice(0, i)
      .some(
        ({ row: prior }) =>
          row.agent_id &&
          row.agent_id === prior.agent_id &&
          row.instruction.trim() &&
          row.instruction.trim() === prior.instruction.trim(),
      ),
  );
  const modelCount = rows.filter(
    (row) => row.kind !== "research" && row.kind !== "dispatch",
  ).length;
  const final = rows[rows.length - 1];
  const singleDelivery =
    !!final &&
    !["dispatch", "research"].includes(final.kind) &&
    new Set(rows.flatMap((row) => row.inputs)).size === rows.length - 1;
  const capacity = singleDelivery
    ? Math.max(0, Math.min(3, Math.floor((19 - rows.length) / 2)))
    : 0;
  const recipients = new Map<string, number[]>();
  const mismatches = new Set<string>();
  rows.forEach((row, i) => {
    if (row.kind === "research" || row.kind === "dispatch" || missing(row))
      return;
    const slots = recipients.get(row.agent_id) || [];
    slots.push(i + 1);
    recipients.set(row.agent_id, slots);
    if (
      rows.some(
        (source) =>
          row.inputs.includes(source.key) &&
          source.kind === "research" &&
          source.agent_id &&
          source.agent_id !== row.agent_id,
      )
    )
      mismatches.add(row.key);
  });
  const transfers = rows.flatMap((row, i) =>
    row.inputs.flatMap((key) => {
      const from = rows.findIndex((r) => r.key === key);
      const source = rows[from];
      return source &&
        source.kind !== "research" &&
        source.agent_id !== row.agent_id
        ? [{ source, from: from + 1, destination: row, to: i + 1 }]
        : [];
    }),
  );
  const ready =
    validGoal &&
    !locked &&
    !!rows.length &&
    !!revision &&
    invalid === -1 &&
    !duplicate &&
    rounds <= capacity &&
    !invalidTerms &&
    (!tools.length || (dispatchEnabled && allowTools)) &&
    (!transfers.length || allowTransfer) &&
    !mismatches.size;
  const run = async (operation: NonNullable<typeof busy>) => {
    if (
      !current() ||
      (template && !acceptRevision(template.scope_revision)) ||
      active.current ||
      !validGoal ||
      (uncertain && operation !== "check")
    )
      return;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const valid = () => !signal.aborted && current();
    setBusy(operation);
    setNotice("");
    setError(undefined);
    try {
      if (operation === "local" || operation === "smart") {
        planning.current = controller;
        setSmartFailure("");
        setRounds(0);
        setAllowTools(false);
        setAllowTransfer(false);
        const preview = (smart: boolean) =>
          missionApi.plan(
            {
              goal: goal.trim(),
              language,
              smart,
              ...(scopedAgent ? { agent_id: scopedAgent } : {}),
            },
            signal,
          );
        let plan;
        try {
          plan = await preview(operation === "smart");
        } catch (cause) {
          if (!valid()) return;
          // An invalid model draft can fall back to one local preview only.
          // Never replace existing work, replay a model call, or retry a POST
          // that could have started an execution.
          if (
            operation !== "smart" ||
            rows.length ||
            !(cause instanceof ApiError) ||
            cause.status !== 422 ||
            (cause.reason !== "UNO_MISSION_SMART_FORMAT" &&
              cause.reason !== "UNO_MISSION_INVALID_PLAN")
          )
            throw cause;
          setSmartFailure(
            cause.reason === "UNO_MISSION_SMART_FORMAT"
              ? say(
                  "无法解析模型返回的计划。",
                  "The model returned an unreadable plan.",
                )
              : say(
                  "模型返回的分工未通过计划校验。",
                  "The model’s assignments failed plan validation.",
                ),
          );
          setBusy("local");
          plan = await preview(false);
        }
        if (!valid() || !acceptRevision(plan.scope_revision)) return;
        if (!dispatchEnabled && plan.steps.some((s) => s.kind === "dispatch"))
          throw new ApiError(
            409,
            "Unsupported tool step",
            "UNO_DISPATCH_UNSUPPORTED",
          );
        setRevision(plan.scope_revision);
        setRows(editSteps(plan.steps));
        setNotice(
          say(
            "请核对每步的指令、专家和引用内容。",
            "Check the instructions, experts and inputs for each step.",
          ),
        );
        return;
      }
      if (operation === "confirm") {
        if (!ready || !revision || !acceptRevision(revision)) return;
        setSmartFailure("");
        setAllowTools(false);
        setAllowTransfer(false);
        if (retry) {
          // Verify the original failed assignment before opening a *new*
          // session. Dispatch steps can never go through /actions retry.
          const previous = await missionApi.get(retry.job.id, signal);
          if (!valid() || !acceptRevision(previous.scope_revision)) return;
          const original = retry.step;
          const step = previous.steps[original.slot - 1];
          if (
            previous.scope_revision !== revision ||
            previous.version !== retry.job.version ||
            previous.status !== "failed" ||
            previous.archived ||
            previous.steps.some(
              (s) => s.code === "UNO_MISSION_SOURCE_CHANGED",
            ) ||
            step?.kind !== "dispatch" ||
            step.status !== "failed" ||
            step.attempt !== original.attempt ||
            step.dispatch_id !== original.dispatch_id ||
            step.task_id !== original.task_id ||
            step.chat_id !== original.chat_id ||
            step.agent_id !== original.agent_id ||
            step.code !== original.code ||
            JSON.stringify(step.tools ?? []) !==
              JSON.stringify(original.tools ?? []) ||
            step.instruction !== original.instruction
          )
            throw new ApiError(409, "Step changed", "UNO_MISSION_STALE");
        }
        const steps = toSpecs(rows);
        const prior = request.current;
        if (
          !prior ||
          prior.goal !== goal.trim() ||
          prior.language !== language ||
          prior.project_id !== projectId ||
          (prior.auto_rounds ?? 0) !== rounds ||
          JSON.stringify(prior.required_phrases ?? []) !==
            JSON.stringify(terms) ||
          prior.scope_revision !== revision ||
          JSON.stringify(prior.steps) !== JSON.stringify(steps)
        ) {
          request.current = {
            request_id: requestId(),
            project_id: projectId,
            language,
            goal: goal.trim(),
            scope_revision: revision,
            steps,
            ...(rounds ? { auto_rounds: rounds } : {}),
            ...(terms.length ? { required_phrases: terms } : {}),
            ...(tools.length
              ? {
                  dispatch_confirmations: tools.map(({ slot }) => ({
                    slot,
                    agent_id: steps[slot - 1].agent_id,
                    instruction: steps[slot - 1].instruction,
                  })),
                }
              : {}),
          };
        }
      }
      const input = request.current;
      if (!input) return;
      // Never replay a confirmation on a lost response. A manual retry after
      // a verified 404 reuses the ID for an unchanged plan.
      if (operation === "confirm") {
        try {
          const job = await missionApi.create(input, signal);
          if (valid() && acceptRevision(job.scope_revision)) select(job.id);
          return;
        } catch (cause) {
          if (!valid() || invalidate(cause)) return;
          if (cause instanceof ApiError && cause.status < 500) throw cause;
          setUncertain(true);
        }
      }
      try {
        const job = await missionApi.get(input.request_id, signal);
        if (valid() && acceptRevision(job.scope_revision)) select(job.id);
      } catch (cause) {
        if (valid() && cause instanceof ApiError && cause.status === 404)
          setUncertain(false);
        throw cause;
      }
    } catch (cause) {
      if (!valid() || invalidate(cause)) return;
      if (
        cause instanceof ApiError &&
        cause.reason === "UNO_MISSION_SCOPE_CHANGED"
      ) {
        // A template can include instructions from experts no longer visible.
        invalidate(
          new ApiError(409, "Mission access changed", "UNO_SCOPE_CHANGED"),
        );
        return;
      }
      setError(cause);
    } finally {
      if (planning.current === controller) planning.current = undefined;
      if (active.current === controller) {
        active.current = undefined;
        if (valid()) setBusy(undefined);
      }
    }
  };
  function change(key: string, patch: Partial<Draft>) {
    setRows((before) =>
      before.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  }
  function add() {
    const key = requestId();
    focus.current = key;
    setRows([
      ...rows,
      {
        key,
        kind: "write",
        agent_id: scopedAgent || "",
        instruction: "",
        inputs: [],
      },
    ]);
  }
  function move(i: number, delta: number) {
    const next = [...rows];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    setRows(next);
  }
  function remove(row: Draft) {
    if (rows.some((r) => r.inputs.includes(row.key))) {
      setNotice(
        say(
          "已移除这一步及其依赖选项。请重新核对后续步骤。",
          "Removed the step and its input links. Check the remaining assignments.",
        ),
      );
    }
    setRows(
      rows
        .filter((r) => r !== row)
        .map((r) => ({ ...r, inputs: r.inputs.filter((k) => k !== row.key) })),
    );
  }
  const errorMessage = !!error && (
    <p className={styles.failure} role="alert">
      {missionError(error, say)}
      {error instanceof ApiError &&
        error.reason?.startsWith("UNO_MISSION_MODEL_") && (
          <Link to="/settings/models">
            {say("全局模型设置", "Global model settings")}
          </Link>
        )}
    </p>
  );
  if (retry) {
    const expert = expertName(agents, retry.step.agent_id);
    return (
      <div className={css.confirm}>
        <h3>{say("单独重试步骤 ", "Rerun only step ") + retry.step.slot}</h3>
        <p>
          {say(
            "这会新建一项独立任务，原任务及其他步骤保持不变。即使上次没有返回答复，工具也可能已经写入文件或完成其他操作。请先核对执行记录，避免重复执行。",
            "This starts a separate mission and leaves the original steps unchanged. Tools may already have written files or taken other actions even if the expert never replied. Check the previous run first.",
          )}
        </p>
        <DispatchSession step={retry.step} />
        <div className={css.toolReview}>
          <strong>
            {expert} · {retry.step.agent_id}
          </strong>
          <p className={css.description}>{retry.step.instruction}</p>
          <label className={css.consent}>
            <input
              type="checkbox"
              checked={allowTools}
              disabled={locked || missing(rows[0]) || !dispatchEnabled}
              onChange={(event) => setAllowTools(event.target.checked)}
            />
            {retry.step.chat_id
              ? say(
                  "确认已核对原会话和可能重复的操作",
                  "I checked the original session and the risk of duplicate actions",
                )
              : say(
                  "确认已核对执行记录和可能重复的操作",
                  "I checked the session history and the risk of duplicate actions",
                )}
          </label>
        </div>
        {missing(rows[0]) && (
          <p role="alert">
            {say(
              "原专家不可用，请先核对专家设置。",
              "The original expert is unavailable. Check the expert settings.",
            )}
          </p>
        )}
        {errorMessage}
        {uncertain && (
          <p role="status">
            {say(
              "回执待核实。请核对新任务，操作不会自动重发。",
              "Check the new mission receipt. Nothing will be resent automatically.",
            )}
          </p>
        )}
        <div className={css.actions}>
          {uncertain ? (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => void run("check")}
            >
              {say("核对新任务", "Check new mission")}
            </button>
          ) : (
            <button
              type="button"
              disabled={!ready}
              className={css.primary}
              onClick={() => void run("confirm")}
            >
              {say("确认重试步骤 ", "Confirm rerun of step ") + retry.step.slot}
            </button>
          )}
          <button type="button" disabled={locked} onClick={retry.close}>
            {say("返回原任务", "Back to original mission")}
          </button>
        </div>
      </div>
    );
  }
  return (
    <>
      <div className={css.goal}>
        <label>
          <span>{say("任务目标", "Mission goal")}</span>
          <textarea
            aria-label={say("任务目标", "Mission goal")}
            disabled={locked}
            value={goal}
            rows={3}
            maxLength={2000}
            placeholder={say(
              "例如，调研「青山项目」，分析岩心孔隙度，核对实验条件，最后综合成报告并验收。",
              "For example, research «Atlas», analyse the measurements, compare test conditions, then write and check a report.",
            )}
            onChange={(e) => setGoal(e.target.value)}
          />
        </label>
        <div className={css.actions}>
          <button
            type="button"
            className={css.primary}
            disabled={locked || !validGoal}
            onClick={() => void run("local")}
          >
            <GitFork size={16} aria-hidden />
            {say("本地拆分", "Split locally")}
          </button>
          <button
            type="button"
            disabled={locked || !validGoal}
            onClick={() => void run("smart")}
          >
            <Sparkles size={16} aria-hidden />
            {smartFailure
              ? say("重试智能规划", "Retry AI planning")
              : say("智能规划", "Plan with AI")}
          </button>
          <span className={css.count}>{Array.from(goal).length}/2000</span>
        </div>
        <p className={css.note}>
          {scopedAgent
            ? say(
                "仅限所选专家“" +
                  expertName(agents, scopedAgent) +
                  "”。本地拆分不调用模型。智能规划会将目标和这位专家的名称发送给全局模型，可能产生费用。",
                "Limited to " +
                  expertName(agents, scopedAgent) +
                  ". Local planning uses no model. AI planning may incur charges and sends your goal and this expert’s name to the global model.",
              )
            : say(
                "本地拆分不调用模型。智能规划会把目标和可见专家名称发送给全局模型，可能产生费用。",
                "Local planning uses no model. AI planning sends your goal and visible expert names to the global model. Charges may apply.",
              )}
        </p>
        {dispatchEnabled && (
          <p className={css.note}>
            {say(
              "要调用工具，可写「专家执行：调用工具核对当前时间」，或在拆分后把步骤类型改为「专家执行工具」。规划只生成草稿。",
              "To use tools, request expert execution or set a step to Expert tools after planning. Planning only creates a draft.",
            )}
          </p>
        )}
        {!!rows.length && (
          <p className={css.note}>
            {say(
              "重新规划会替换下方的分工。",
              "Planning again replaces the assignments below.",
            )}
          </p>
        )}
        {smartFailure && (
          <p role="status" className={css.warning}>
            {smartFailure}
            {busy === "local"
              ? say(
                  "正在按原目标和专家范围尝试本地拆分。",
                  "Trying a local split with the same goal and expert scope.",
                )
              : rows.length
              ? say(
                  "已改用本地拆分，以下是可编辑草稿，尚未执行。",
                  "Local planning produced an editable draft. Nothing has run.",
                )
              : say(
                  "本地拆分也未生成草稿，尚未执行。",
                  "Local planning did not produce a draft. Nothing has run.",
                )}
          </p>
        )}
        {(busy === "local" || busy === "smart") && (
          <div className={css.actions}>
            <span role="status">
              <LoaderCircle className={styles.spin} size={14} aria-hidden />{" "}
              {say("正在规划…", "Planning…")}
            </span>
            <button
              type="button"
              onClick={() => {
                active.current?.abort();
                active.current = undefined;
                planning.current = undefined;
                setSmartFailure("");
                setBusy(undefined);
              }}
            >
              {say("停止等待", "Stop waiting")}
            </button>
          </div>
        )}
        {!rows.length && errorMessage}
      </div>
      {!!rows.length && (
        <>
          <div className={css.section}>
            <h3>{say("执行步骤", "Execution steps")}</h3>
            <span className={css.note}>{rows.length}/20</span>
          </div>
          {notice && (
            <p role="status" className={css.note}>
              {notice}
            </p>
          )}
          <div className={css.timeline} ref={list}>
            {rows.map((row, i) => {
              const slot = i + 1;
              const prefix = say("步骤 ", "Step ") + slot;
              const research = row.kind === "research";
              const dispatch = row.kind === "dispatch";
              const up = say("上移步骤 ", "Move up step ") + slot;
              const down = say("下移步骤 ", "Move down step ") + slot;
              const del = say("删除步骤 ", "Delete step ") + slot;
              const moved = say(
                "先解除相邻步骤的依赖，再调整顺序。",
                "Remove the dependency between these steps before swapping them.",
              );
              const previous = rows[i - 1];
              const next = rows[i + 1];
              const lockUp = previous && row.inputs.includes(previous.key);
              const lockDown = next && next.inputs.includes(row.key);
              return (
                <section
                  className={css.step}
                  data-row={row.key}
                  key={row.key}
                  aria-label={prefix}
                >
                  <span className={css.number} aria-hidden>
                    {slot}
                  </span>
                  <div className={css.fields}>
                    <select
                      value={row.kind}
                      aria-label={prefix + say(" 类型", " type")}
                      disabled={locked}
                      onChange={(e) => {
                        const kind = e.target.value as StepSpec["kind"];
                        const standalone =
                          kind === "research" || kind === "dispatch";
                        if (standalone && row.inputs.length)
                          setNotice(
                            kind === "dispatch"
                              ? say(
                                  "工具步骤只执行你确认的指令，原依赖已移除。",
                                  "Tool steps use only the instruction you approve. Previous inputs were removed.",
                                )
                              : say(
                                  "本地调研只使用检索主题，原依赖已移除。",
                                  "Local research only uses the search topic. The previous inputs were removed.",
                                ),
                          );
                        change(row.key, {
                          kind,
                          inputs: standalone ? [] : row.inputs,
                        });
                      }}
                    >
                      {Object.entries(kinds)
                        .filter(
                          ([key]) =>
                            key !== "dispatch" || dispatchEnabled || dispatch,
                        )
                        .map(([key, label]) => (
                          <option
                            key={key}
                            value={key}
                            disabled={key === "dispatch" && !dispatchEnabled}
                          >
                            {say(...label)}
                          </option>
                        ))}
                    </select>
                    <select
                      value={row.agent_id}
                      aria-label={prefix + say(" 专家", " expert")}
                      disabled={locked || !!scopedAgent}
                      onChange={(e) =>
                        change(row.key, { agent_id: e.target.value })
                      }
                    >
                      <option value="">
                        {research
                          ? say("全部可见专家", "All visible experts")
                          : say("选择执行专家", "Choose an expert")}
                      </option>
                      {row.agent_id && missing(row) && (
                        <option disabled value={row.agent_id}>
                          {say("原专家不可用", "Original expert unavailable")}
                        </option>
                      )}
                      {agents.map((a) => (
                        <option value={a.agent_id} key={a.agent_id}>
                          {expertName(agents, a.agent_id)}
                        </option>
                      ))}
                    </select>
                    <div className={css.tools}>
                      <button
                        type="button"
                        aria-label={up}
                        title={lockUp ? moved : up}
                        disabled={locked || !previous || lockUp}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={down}
                        title={lockDown ? moved : down}
                        disabled={locked || !next || lockDown}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        type="button"
                        aria-label={del}
                        title={del}
                        disabled={locked || rows.length === 1}
                        onClick={() => remove(row)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={research ? 1 : 2}
                    aria-label={prefix + say(" 指令", " instruction")}
                    maxLength={800}
                    disabled={locked}
                    value={row.instruction}
                    onChange={(e) =>
                      change(row.key, { instruction: e.target.value })
                    }
                    placeholder={
                      research
                        ? say(
                            "只填检索主题，例如青山项目",
                            "Search topic only, e.g. Atlas",
                          )
                        : say(
                            "写明本步要完成的内容和要求",
                            "Describe the expected work and result",
                          )
                    }
                  />
                  {dispatch ? (
                    <span className={css.note}>
                      {say(
                        "仅发送本步指令到指定专家的新会话，不接收上游内容。请写明允许的操作与范围。",
                        "Only this instruction goes to a new session with the selected expert. Specify permitted actions and scope. No earlier outputs are included.",
                      )}
                    </span>
                  ) : research ? (
                    <span className={css.note}>
                      {say(
                        "只填检索主题，在本地查找可见记录。",
                        "Enter only the topic to search in visible local records.",
                      )}
                    </span>
                  ) : (
                    i > 0 && (
                      <div
                        className={css.inputs}
                        role="group"
                        aria-label={prefix + say(" 依赖", " inputs")}
                      >
                        <span>{say("依赖", "Inputs")}</span>
                        {rows.slice(0, i).map((source, j) => {
                          const chosen = row.inputs.includes(source.key);
                          const num = j + 1;
                          const caption = say("步骤 ", "Step ") + num;
                          return (
                            <label
                              key={source.key}
                              title={source.instruction}
                              data-selected={chosen}
                            >
                              <input
                                type="checkbox"
                                disabled={locked}
                                checked={chosen}
                                aria-label={
                                  prefix +
                                  say(" 依赖步骤 ", " depends on step ") +
                                  num
                                }
                                onChange={() =>
                                  change(row.key, {
                                    inputs: chosen
                                      ? row.inputs.filter(
                                          (k) => k !== source.key,
                                        )
                                      : [...row.inputs, source.key],
                                  })
                                }
                              />
                              <span>
                                {caption} ·{" "}
                                {source.instruction ||
                                  say(...kinds[source.kind])}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )
                  )}
                  {mismatches.has(row.key) && (
                    <p role="alert" className={css.warning}>
                      {say(
                        "所选调研只查了另一位专家。本步无法接收对方的原文，请更换专家、调整调研范围或解除依赖。",
                        "A selected search is limited to a different expert. Change the expert or search scope, or remove that input.",
                      )}
                    </p>
                  )}
                </section>
              );
            })}
          </div>
          <div className={css.actions}>
            <button
              type="button"
              onClick={add}
              disabled={locked || rows.length >= 20}
            >
              <Plus size={15} />
              {say("添加步骤", "Add step")}
            </button>
          </div>
          <div className={css.confirm}>
            <h3>{say("确认分工", "Review assignments")}</h3>
            {!!recipients.size && (
              <ul
                aria-label={say("模型执行专家", "Model recipients")}
                className={css.recipients}
              >
                {Array.from(recipients, ([agent, slots]) => (
                  <li key={agent}>
                    <strong>{expertName(agents, agent)}</strong>
                    <span>
                      {say("步骤 ", "Steps ")}
                      {slots.join(say("、", ", "))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {(modelCount > 0 || !tools.length) && (
              <p>
                {modelCount
                  ? say(
                      "每位专家的模型仅接收本步指令、所选调研中自己的原文和所选上游步骤的生成内容。模型调用可能产生费用。",
                      "Each expert model receives its instruction, its own excerpts from selected research, and generated content from selected inputs. Charges may apply.",
                    )
                  : say(
                      "全部步骤在本地调研，不调用模型。",
                      "All steps run locally without a model.",
                    )}
              </p>
            )}
            {tools.length > 0 && !dispatchEnabled && (
              <p role="alert" className={css.warning}>
                {say(
                  "当前宿主不支持工具派工，请更改步骤类型或删除工具步骤。",
                  "This host does not support tools. Change or remove the tool steps.",
                )}
              </p>
            )}
            {tools.length > 0 && dispatchEnabled && (
              <div className={css.toolReview}>
                <h3>
                  <SquareTerminal size={16} aria-hidden />
                  {say("工具执行授权", "Authorize expert tools")}
                </h3>
                <p>
                  {say(
                    "每条指令会开启独立专家会话，可能产生费用、写入文件或执行外部操作。审批请到原会话处理。含工具步骤的任务不能定时运行。",
                    "Each instruction opens a separate expert session. Tools can incur costs, write files or take external actions. Handle approvals in that session. These missions cannot be scheduled.",
                  )}
                </p>
                <ul aria-label={say("工具指令清单", "Tool instructions")}>
                  {tools.map(({ row, slot }) => (
                    <li key={row.key}>
                      <strong>
                        {say("步骤 ", "Step ")}
                        {slot} ·{" "}
                        {expertName(agents, row.agent_id) ||
                          say("待选专家", "Choose an expert")}
                      </strong>
                      {row.agent_id && (
                        <span className={css.note}> · {row.agent_id}</span>
                      )}
                      <p className={css.description}>
                        {row.instruction.trim()}
                      </p>
                    </li>
                  ))}
                </ul>
                {duplicate && (
                  <p className={css.warning} role="alert">
                    {say("步骤 ", "Step ") +
                      duplicate.slot +
                      say(
                        " 与前面步骤的专家和工具指令相同，请删除或更改。",
                        " repeats an earlier expert and instruction. Change or remove it.",
                      )}
                  </p>
                )}
                <label className={css.consent}>
                  <input
                    type="checkbox"
                    checked={allowTools}
                    disabled={locked || invalid !== -1 || !!duplicate}
                    onChange={(event) => setAllowTools(event.target.checked)}
                  />
                  {say(
                    "允许专家执行以上工具指令",
                    "Allow the experts to execute these tool instructions",
                  )}
                </label>
              </div>
            )}
            {transfers.length > 0 && (
              <div className={css.toolReview}>
                <p>
                  {say(
                    "包含跨专家引用，请确认允许把对应结果发送给后续专家的模型。",
                    "Some steps use another expert’s output. Confirm that the receiving models may see it.",
                  )}
                </p>
                <ul>
                  {transfers.map(({ source, from, destination, to }) => (
                    <li key={from + "-" + to}>
                      {say("步骤 ", "Step ")}
                      {from} · {expertName(agents, source.agent_id)} →{" "}
                      {say("步骤 ", "Step ")}
                      {to} · {expertName(agents, destination.agent_id)}
                    </li>
                  ))}
                </ul>
                <label className={css.consent}>
                  <input
                    type="checkbox"
                    checked={allowTransfer}
                    disabled={locked || invalid !== -1}
                    onChange={(event) => setAllowTransfer(event.target.checked)}
                  />
                  {say(
                    "允许跨专家传递所选结果",
                    "Allow sharing selected outputs between experts",
                  )}
                </label>
              </div>
            )}
            {modelCount > 0 && (
              <AutonomyChoice
                expert={expertName(agents, final.agent_id)}
                steps={rows.length}
                rounds={rounds}
                phrases={phrases}
                setPhrases={setPhrases}
                invalidTerms={invalidTerms}
                setRounds={setRounds}
                disabled={locked || invalid !== -1 || !!mismatches.size}
                capacity={capacity}
              />
            )}
            {invalid !== -1 && (
              <p className={css.warning}>
                {say("请补全步骤 ", "Complete step ") +
                  (invalid + 1) +
                  say(" 的指令和专家。", " with an instruction and an expert.")}
              </p>
            )}
            {errorMessage}
            {busy === "confirm" && (
              <p role="status">
                {say("正在提交任务，请稍候。", "Submitting mission…")}
              </p>
            )}
            {uncertain && (
              <p role="status">
                {say(
                  "执行回执待核实。请检查原任务，不会重复启动。",
                  "The receipt is unverified. Check the original mission without starting it again.",
                )}
              </p>
            )}
            <div className={css.actions}>
              {uncertain ? (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void run("check")}
                >
                  {say("核对原任务", "Check original mission")}
                </button>
              ) : (
                <button
                  type="button"
                  className={css.primary}
                  disabled={!ready}
                  onClick={() => void run("confirm")}
                >
                  <Play size={15} aria-hidden />
                  {say("确认并执行", "Confirm and run")}
                </button>
              )}
              <span className={css.note}>
                {say(
                  rows.length + " 步 · " + modelCount + " 步使用模型",
                  rows.length + " steps · " + modelCount + " model steps",
                )}
                {tools.length > 0 &&
                  say(
                    " · " + tools.length + " 步工具派工",
                    " · " + tools.length + " tool steps",
                  )}
              </span>
            </div>
          </div>
        </>
      )}
    </>
  );
}
