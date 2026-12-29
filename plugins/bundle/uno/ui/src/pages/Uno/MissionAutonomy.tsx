import React, { useState } from "react";
import { ArrowRight, Check, GitBranch, RotateCcw } from "lucide-react";
import type {
  Checkpoint,
  Mission,
  MissionStep,
} from "../../api/modules/missions";
import { Link } from "../../core/navigation";
import { useUnoLanguage, type Say } from "./text";
import css from "./mission.module.less";

type Pair = [string, string];
const decisions: Record<NonNullable<Checkpoint["decision"]>, Pair> = {
  finish: ["可以收尾", "Ready to deliver"],
  revise: ["需要修订", "Revision needed"],
  inspect: ["需要核对差异", "Compare the inputs"],
  ask: ["需要补充", "More input needed"],
};
const stops: Record<NonNullable<Checkpoint["blocked"]>, Pair> = {
  input: [
    "还缺关键信息，请补充或保留当前稿。",
    "Key details are missing. Add context or keep this draft.",
  ],
  budget: [
    "已用完授权轮次，仍有未解决的问题。",
    "The approved rounds are used up. Open issues remain.",
  ],
  stalled: [
    "稿件或修改意见重复，已停止自动修改。",
    "The draft or review repeated. Automatic revisions have stopped.",
  ],
  capacity: [
    "任务上限为 20 步，剩余名额不足以完成建议的步骤。",
    "The proposed steps exceed the 20-step limit.",
  ],
};

export function adaptiveLabel(job: Mission, slot: number, say: Say) {
  const flow = job.autonomy;
  if (!flow || slot <= flow.original_steps) return;
  if (flow.checkpoints.some((c) => c.slot === slot))
    return say("目标复查", "Progress review");
  return job.steps[slot - 1].kind === "check"
    ? say("核对差异", "Compare inputs")
    : say("修订稿", "Revised draft");
}

export function AutonomyChoice({
  expert,
  steps,
  rounds,
  setRounds,
  phrases,
  setPhrases,
  invalidTerms,
  disabled,
  capacity,
}: {
  expert: string;
  steps: number;
  rounds: number;
  setRounds: (value: number) => void;
  phrases: string;
  setPhrases: (value: string) => void;
  invalidTerms: boolean;
  disabled: boolean;
  capacity: number;
}) {
  const { say } = useUnoLanguage();
  const extra = Math.min(20 - steps, 1 + rounds * 3);
  return (
    <section
      className={css.auto}
      aria-label={say("自主推进设置", "Adaptive run settings")}
    >
      <div className={css.section}>
        <label className={css.consent}>
          <input
            type="checkbox"
            checked={!!rounds}
            disabled={disabled || !capacity}
            onChange={(e) =>
              setRounds(e.target.checked ? Math.min(2, capacity) : 0)
            }
          />
          {say("允许自主推进", "Allow adaptive execution")}
        </label>
        {!!rounds && (
          <select
            aria-label={say("最多修订轮次", "Maximum revision rounds")}
            value={rounds}
            onChange={(e) => setRounds(Number(e.target.value))}
            disabled={disabled}
          >
            {Array.from({ length: capacity }, (_, i) => (
              <option value={i + 1} key={i}>
                {say(
                  "最多修订 " + (i + 1) + " 轮",
                  "Up to " + (i + 1) + (i ? " revisions" : " revision"),
                )}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className={css.note}>
        {!capacity
          ? say(
              "让最后一个撰写、综合或检查步骤汇合所有分支，并至少留出 3 步，即可开启。",
              "Join all branches in a final writing, synthesis or review step. Leave at least 3 steps available.",
            )
          : say(
              "最后一位专家会对照目标复查，可核对差异、改稿再查。缺资料或没有进展时停下来等你。",
              "The final expert can check the draft, compare inputs, revise and review again. Missing information or stalled progress pauses the run.",
            )}
      </p>
      {!!rounds && (
        <>
          <label>
            <span>
              {say("必含文字（可选）", "Required phrases (optional)")}
            </span>
            <textarea
              rows={2}
              disabled={disabled}
              value={phrases}
              aria-invalid={invalidTerms}
              onChange={(e) => setPhrases(e.target.value)}
              placeholder={say(
                "例如，逐行填写报告的小标题",
                "For example, enter one required heading per line",
              )}
            />
          </label>
          {invalidTerms ? (
            <p role="alert" className={css.warning}>
              {say(
                "每行一项，最多 5 项，每项不超过 80 字，不能重复。",
                "Enter up to 5 distinct lines of 80 characters each.",
              )}
            </p>
          ) : (
            <p className={css.note}>
              {say(
                "最多 5 项。先在本地逐字检查当前稿，缺项时直接安排修订。文字齐全后再由模型复查。",
                "Up to 5 entries. Uno checks the full draft locally for exact matches before model review. Missing phrases trigger a revision.",
              )}
            </p>
          )}
          <p>
            {say(
              expert +
                " 将接收目标、必含文字、最后一步已授权的内容和后续稿件。最多新增 " +
                extra +
                " 个模型步骤，可能产生费用。不会追加工具或定时执行。",
              expert +
                " receives the goal, required phrases, approved final-step inputs and later drafts. Up to " +
                extra +
                " extra model steps may incur charges. No additional tools or schedules.",
            )}
          </p>
        </>
      )}
    </section>
  );
}

export function AutonomyPanel({
  job,
  expert,
  locked,
  onAction,
}: {
  job: Mission;
  expert: string;
  locked: boolean;
  onAction: (op: "guide" | "keep", text?: string) => void;
}) {
  const { say } = useUnoLanguage();
  const [guidance, setGuidance] = useState("");
  const [keeping, setKeeping] = useState(false);
  const flow = job.autonomy;
  if (!flow) return null;
  const last = flow.checkpoints[flow.checkpoints.length - 1];
  const report = job.steps[last.slot - 1];
  const delivery = job.steps[flow.delivery - 1];
  const waiting = job.needs_input && !!last.blocked && !job.archived;
  const size = Array.from(guidance.trim()).length;
  const label = flow.kept
    ? say("已保留当前稿，仍有待核对项", "Draft kept with open issues")
    : waiting
    ? say("等你决定", "Your input needed")
    : job.status === "cancelled"
    ? say("已取消", "Cancelled")
    : job.status === "failed"
    ? say("步骤失败", "Step failed")
    : job.status === "paused"
    ? say("已暂停", "Paused")
    : job.status === "completed"
    ? say("已收尾", "Done")
    : report.status === "running"
    ? say("正在复查", "Reviewing")
    : last.slot === flow.original_steps + 1
    ? say("执行原计划", "Original plan")
    : say("正在修订", "Revising");
  return (
    <section
      className={css.auto}
      data-waiting={waiting || undefined}
      aria-label={say("自主推进记录", "Adaptive execution history")}
    >
      <div className={css.section}>
        <GitBranch size={16} aria-hidden />
        <h3>{say("自主推进", "Adaptive run")}</h3>
        <strong className={css.autoStatus} role="status">
          {label}
        </strong>
        <span className={css.note}>
          {expert} · {say("修订 ", "Revisions ")}
          {flow.checkpoints.length - 1}/{flow.round_limit}
        </span>
      </div>
      {!!flow.required_phrases?.length && (
        <div
          role="group"
          aria-label={say("必含文字检查", "Required phrase checks")}
          className={css.section}
        >
          <span className={css.note}>
            {say("必含文字", "Required phrases")}
          </span>
          {flow.required_phrases.map((term) => {
            const ready = delivery.status === "completed";
            const missing = ready && !delivery.output.includes(term);
            return (
              <span key={term} className={missing ? css.warning : css.note}>
                {missing
                  ? say("缺少", "Missing")
                  : ready
                  ? say("已包含", "Found")
                  : say("待检查", "Pending")}{" "}
                {term}
              </span>
            );
          })}
        </div>
      )}
      <ol className={css.history}>
        {flow.checkpoints
          .filter((c) => c.decision)
          .map((check, i) => {
            const step = job.steps[check.slot - 1];
            return (
              <li key={check.slot}>
                <div className={css.section}>
                  <b>{say("第 " + (i + 1) + " 次复查", "Review " + (i + 1))}</b>
                  {check.local && (
                    <span className={css.note}>
                      {say("本地检查", "Local check")}
                    </span>
                  )}
                  <span>{say(...decisions[check.decision!])}</span>
                  {!!check.added.length && (
                    <span className={css.note}>
                      {check.guided
                        ? say("按你的补充修改", "Guided revision")
                        : say("追加步骤", "Added steps")}{" "}
                      {check.added.join(" → ")}
                    </span>
                  )}
                </div>
                <p className={css.description}>{step.output}</p>
              </li>
            );
          })}
      </ol>
      {!last.decision &&
        report.status === "pending" &&
        job.status !== "failed" && (
          <p className={css.note}>
            {say(
              "步骤 " + last.slot + " 将对照目标复查。",
              "Step " + last.slot + " will review progress against the goal.",
            )}
          </p>
        )}
      {delivery.status === "completed" &&
        (waiting || job.status === "completed") && (
          <details className={css.draft}>
            <summary>
              {say("查看当前稿 · 步骤 ", "Read current draft · Step ") +
                delivery.slot}
            </summary>
            <p className={css.description}>{delivery.output}</p>
          </details>
        )}
      {waiting && last.blocked && (
        <>
          <p className={css.warning}>{say(...stops[last.blocked])}</p>
          {job.total <= 18 && !keeping && (
            <label>
              <span>
                {say("补充信息或调整方向", "Add context or change direction")}
              </span>
              <textarea
                maxLength={600}
                rows={3}
                disabled={locked}
                value={guidance}
                placeholder={say(
                  "例如，保留两组数据，在结论中列出各自的适用条件。",
                  "For example, keep both readings and list when each applies.",
                )}
                onChange={(e) => setGuidance(e.target.value)}
              />
            </label>
          )}
          {!keeping && job.total <= 18 && (
            <p className={css.note}>
              {say(
                "只把补充交给" +
                  expert +
                  "，再修订和复查各一次，最多调用模型 2 次。不会重跑已完成的步骤。",
                "Only " +
                  expert +
                  " receives this guidance. One revision and one review use up to two calls. Completed steps stay intact.",
              )}
            </p>
          )}
          {keeping ? (
            <div className={css.actions}>
              <p>
                {say(
                  "保留现有版本并结束任务。导出文件会标明未决问题。",
                  "End the mission with this draft. Exports will flag open issues.",
                )}
              </p>
              <button
                type="button"
                className={css.primary}
                disabled={locked}
                onClick={() => onAction("keep")}
              >
                <Check size={15} aria-hidden />
                {say("确认保留并结束", "Keep draft and finish")}
              </button>
              <button
                type="button"
                disabled={locked}
                onClick={() => setKeeping(false)}
              >
                {say("返回", "Back")}
              </button>
            </div>
          ) : (
            <div className={css.actions}>
              {job.total <= 18 && (
                <button
                  type="button"
                  className={css.primary}
                  disabled={
                    locked ||
                    size === 0 ||
                    size > 600 ||
                    job.review_model === "changed" ||
                    job.review_model === "unavailable"
                  }
                  onClick={() => onAction("guide", guidance.trim())}
                >
                  <RotateCcw size={15} aria-hidden />
                  {say("按补充修订一轮", "Revise once with guidance")}
                </button>
              )}
              <button
                type="button"
                disabled={locked}
                onClick={() => setKeeping(true)}
              >
                {say("保留当前稿", "Keep current draft")}
                <ArrowRight size={14} aria-hidden />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function ReviewerStatus({
  job,
  name,
  checking,
  onCheck,
}: {
  job: Mission;
  name: string;
  checking: boolean;
  onCheck: () => void;
}) {
  const { say } = useUnoLanguage();
  if (!job.autonomy || !job.review_model || job.archived) return null;
  const model = job.review_model;
  const original = job.steps[job.autonomy.original_steps - 1];
  const repaired = job.steps.some(
    (s) => s.code === "UNO_MISSION_AUTO_MODEL_CHANGED",
  );
  if (model === "matched" && !repaired) return null;
  return (
    <section
      className={css.auto}
      aria-label={say("复查专家配置", "Reviewer configuration")}
    >
      <strong>
        {name} · {original.agent_id}
      </strong>
      <p role="status" className={model === "matched" ? css.note : css.warning}>
        {model === "matched"
          ? say(
              "已核对原模型配置，失败的步骤尚未重试。",
              "Original model verified. The failed step has not been retried.",
            )
          : model === "changed"
          ? say(
              "复查专家已切换模型。恢复原模型后请重新核对。",
              "The reviewer’s model changed. Restore the original model and check again.",
            )
          : say(
              "暂时无法读取复查专家的模型。请检查这位专家的模型设置。",
              "The reviewer’s model is unavailable. Check this expert’s model settings.",
            )}
      </p>
      <div className={css.actions}>
        <Link to="/agents">{say("打开专家管理", "Manage experts")}</Link>
        <button type="button" disabled={checking} onClick={onCheck}>
          {say("复查模型配置", "Check model configuration")}
        </button>
      </div>
    </section>
  );
}

export function AmendStep({
  job,
  step,
  locked,
  onSave,
}: {
  job: Mission;
  step: MissionStep;
  locked: boolean;
  onSave: (text: string) => void;
}) {
  const { say } = useUnoLanguage();
  const [edit, setEdit] = useState<{ text: string; version: number }>();
  const amended = job.autonomy?.amendments?.find((e) => e.slot === step.slot);
  const canChange =
    !job.archived &&
    !job.needs_input &&
    (job.status === "failed" || job.status === "paused") &&
    (step.status === "failed" || step.status === "pending") &&
    !job.steps.some((s) => s.status === "running");
  const fresh = edit?.version === job.version;
  const saved = edit && !fresh && edit.text.trim() === step.instruction;
  if (!amended && !canChange) return null;
  const title = say(
    "调整步骤 " + step.slot + " 的指令",
    "Edit step " + step.slot + " instruction",
  );
  return (
    <>
      {amended && (
        <details className={css.draft}>
          <summary>
            {say("已调整 · 查看原指令", "Edited · View original instruction")}
          </summary>
          <p className={css.description}>{amended.original}</p>
        </details>
      )}
      {amended && canChange && (
        <p className={css.note}>
          {say(
            "已保存新指令。请核对后继续或重试，失败信息对应上一次执行。",
            "New instruction saved. Review it before resuming or retrying. Any error describes the last attempt.",
          )}
        </p>
      )}
      {canChange &&
        (edit && !saved ? (
          <section className={css.auto} aria-label={title}>
            <label>
              <span>{title}</span>
              <textarea
                disabled={locked}
                value={edit.text}
                maxLength={800}
                rows={3}
                onChange={(e) => setEdit({ ...edit, text: e.target.value })}
              />
            </label>
            <p className={css.note}>
              {say(
                "只改本步内容，保留专家、依赖和已完成的结果。保存后需要另行继续或重试。",
                "Only this instruction changes. The expert, dependencies and completed work stay intact. Resume or retry separately.",
              )}
            </p>
            {!fresh && (
              <p className={css.warning} role="alert">
                {say(
                  "任务已更新，请先核对新状态。",
                  "The mission changed. Check the current state first.",
                )}
              </p>
            )}
            <div className={css.actions}>
              <button
                className={css.primary}
                type="button"
                disabled={
                  locked ||
                  !fresh ||
                  !edit.text.trim() ||
                  edit.text.trim() === step.instruction ||
                  Array.from(edit.text.trim()).length > 800
                }
                onClick={() => onSave(edit.text.trim())}
              >
                {say("只保存本步", "Save this step only")}
              </button>
              <button
                type="button"
                disabled={locked}
                onClick={() => setEdit(undefined)}
              >
                {say("取消修改", "Discard edit")}
              </button>
            </div>
          </section>
        ) : (
          <div className={css.actions}>
            <button
              type="button"
              disabled={locked}
              onClick={() =>
                setEdit({ text: step.instruction, version: job.version })
              }
            >
              {title}
            </button>
          </div>
        ))}
    </>
  );
}
