import { ApiError } from "../../api/request";
import type { UnoAgent } from "../../api/modules/uno";
import type {
  MissionStatus,
  MissionStep,
  StepSpec,
} from "../../api/modules/missions";
import { failure, type Say } from "./text";

type Label = [string, string];
export function expertName(agents: UnoAgent[], id: string) {
  const name = agents.find((agent) => agent.agent_id === id)?.name;
  if (!name) return id;
  return agents.some((agent) => agent.agent_id !== id && agent.name === name)
    ? name + " (" + id + ")"
    : name;
}
export const kinds: Record<StepSpec["kind"], Label> = {
  research: ["本地调研", "Local research"],
  dispatch: ["专家执行工具", "Expert tools"],
  write: ["分析与撰写", "Analyse and write"],
  synthesize: ["综合汇报", "Synthesize"],
  check: ["检查与验收", "Check results"],
};

export const statuses: Record<MissionStatus | MissionStep["status"], Label> = {
  pending: ["待执行", "Pending"],
  queued: ["排队中", "Queued"],
  running: ["进行中", "Running"],
  paused: ["已暂停", "Paused"],
  completed: ["已完成", "Completed"],
  failed: ["执行失败", "Failed"],
  cancelled: ["已取消", "Cancelled"],
};

const issues: Record<string, Label> = {
  UNO_MISSION_RESEARCH_SCOPE: [
    "无法确定调研范围。请写清项目名和日期，例如“调研「青山项目」，只看上周的记录”，再重新规划。",
    "Specify the project and time range, such as “Research «Atlas» using last week’s records”, then plan again.",
  ],
  UNO_MISSION_TOOL_DEPENDENCY: [
    "工具不能使用上一步生成的内容作为指令。请为工具写一条独立、完整的指令再规划。",
    "Tool steps cannot take instructions from generated text. Write a complete standalone tool instruction and plan again.",
  ],
  UNO_MISSION_SMART_FORMAT: [
    "无法解析模型返回的计划。请重试智能规划，或选择本地拆分。",
    "Could not read the model’s plan. Retry AI planning or split locally.",
  ],
  UNO_MISSION_INVALID_DECISION: [
    "复查未返回唯一、可识别的决定。已停止追加步骤，核对当前稿后可单独重试这次复查。",
    "The review did not return one valid decision. Check the current draft and retry just this review.",
  ],
  UNO_MISSION_AUTO_PLAN: [
    "请让最后一个文字步骤汇合所有分支，并为复查和修订留出足够步骤。",
    "End with a text step that joins all branches and leave room for review and revision.",
  ],
  UNO_MISSION_AUTO_MODEL_CHANGED: [
    "负责复查的专家已切换模型。请在专家管理中恢复原模型后重试，或重新确认新计划。",
    "The reviewer’s model changed. Restore the original model in Manage experts before retrying, or approve a new plan.",
  ],
  UNO_MISSION_AUTO_CAPACITY: [
    "任务最多 20 步，已没有空间完成一次修订和复查。可保留当前稿或复用原计划。",
    "The 20-step limit leaves no room for both revision and review. Keep this draft or reuse the original plan.",
  ],
  UNO_MISSION_AUTO_SCHEDULE: [
    "自主推进需要每次重新确认，不能定时运行。",
    "Adaptive missions require fresh confirmation and cannot be scheduled.",
  ],
  UNO_MISSION_DISPATCH_CONFIRM: [
    "工具授权与当前分工不一致。请重新核对执行专家和指令，再勾选授权。",
    "Tool approval no longer matches this plan. Review the experts and instructions, then authorize again.",
  ],
  UNO_MISSION_DISPATCH_SCHEDULE: [
    "含工具步骤的任务不能定时运行。请按次确认。",
    "Missions with tool steps require approval for each run and cannot be scheduled.",
  ],
  UNO_MISSION_DISPATCH_REPLAN: [
    "工具步骤可能已执行部分操作。请先核对原会话，再单独确认这一步。",
    "Some actions may have run. Check the original session before approving a separate run.",
  ],
  UNO_MISSION_DISPATCH_STOP_PENDING: [
    "任务已取消，专家会话仍在执行。请打开原会话核实停止状态。",
    "The mission is cancelled but the session is still running. Check the original session to verify it stops.",
  ],
  UNO_DISPATCH_CANCELLED: [
    "专家会话已取消。请核对已经完成的操作。",
    "The expert session was cancelled. Check which actions ran.",
  ],
  UNO_DISPATCH_CHANGED: [
    "专家会话或权限已变化，请刷新任务并核对执行记录。",
    "The expert session or its permissions changed. Refresh the mission and check the session history.",
  ],
  UNO_DISPATCH_NOT_FOUND: [
    "当前账号下未找到对应的专家会话，请核对执行记录。",
    "No matching session for this account. Check the execution history.",
  ],
  UNO_DISPATCH_CONFLICT: [
    "执行回执与原指令不一致，请核对原会话。",
    "The session receipt does not match the instruction. Check the original session.",
  ],
  UNO_DISPATCH_UNSUPPORTED: [
    "当前宿主不支持工具派工。请移除工具步骤或在支持的版本中继续。",
    "This host does not support expert tools. Remove the tool steps or use a supported host.",
  ],
  UNO_DISPATCH_TIMEOUT: [
    "专家执行超时。请到原会话核对工具进度和待处理审批。",
    "The expert timed out. Check the session for tool progress and pending approvals.",
  ],
  UNO_DISPATCH_FAILED: [
    "专家执行失败。请到原会话查看报错和已执行的操作。",
    "The expert session failed. Check its error and completed actions.",
  ],
  UNO_DISPATCH_NO_OUTPUT: [
    "未收到可核对的最终答复，请打开原会话核实。",
    "No verified answer was returned. Check the original session.",
  ],
  UNO_DISPATCH_DENIED: [
    "专家已停用或权限有变化，请核对这位专家的权限。",
    "Check this expert’s availability and permissions.",
  ],
  UNO_DISPATCH_MISSING: [
    "专家或控制台渠道不可用，请检查专家配置。",
    "Check this expert and the Console channel configuration.",
  ],
  UNO_DISPATCH_OFFLINE: [
    "专家未就绪，请检查启动状态。",
    "The expert is not ready. Check its startup status.",
  ],
  UNO_DISPATCH_BUSY: [
    "原会话仍在执行，请到会话中查看进度。",
    "The original session is still running. Check its progress.",
  ],
  UNO_DISPATCH_UNVERIFIED: [
    "原会话或回执暂时无法核实。请先刷新任务状态，再核对执行记录。",
    "Could not verify the session or receipt. Refresh the mission and check the execution history.",
  ],
  UNO_MISSION_EXPORT_FAILED: [
    "生成交付文件失败。请检查任务状态后重试下载，或选择其他格式。",
    "File generation failed. Check the mission, then retry the download or choose another format.",
  ],
  UNO_MISSION_WORD_MISMATCH: [
    "Word 文件重建后仍与原稿或表格结构不符，已停止下载。可重新核对这份文件，无需重跑专家任务。",
    "The rebuilt Word file failed its content or table checks. Download blocked. Recheck this file without rerunning the experts.",
  ],
  UNO_MISSION_SCHEDULE_CHANGED: [
    "定时任务的执行范围或模型配置发生变化。请核对专家、模型和定时设置后再安排。",
    "The scheduled scope or model configuration changed. Check the experts, models and schedule before arranging another run.",
  ],
  UNO_MISSION_STALE: [
    "任务状态已变化，请核对最新进度。",
    "The mission changed. Check the latest progress.",
  ],
  UNO_MISSION_ARCHIVED: [
    "任务已归档，恢复后才能操作。",
    "Restore this archived mission before continuing.",
  ],
  UNO_MISSION_SCOPE_CHANGED: [
    "专家或资料的可见范围已变化，请按当前范围重新核对。",
    "Access to experts or sources changed. Check the current scope.",
  ],
  UNO_MISSION_SOURCE_CHANGED: [
    "调研原文已变化，或专家会话回执无法核实。相关结果和引用它的下游内容已隐藏，请核对来源和已执行的操作，再决定是否沿用分工新建任务。",
    "Research sources changed or a session receipt could not be verified. Affected outputs are hidden. Check sources and prior actions before reusing this plan.",
  ],
  UNO_MISSION_CONFLICT: [
    "任务编号已对应另一份计划，请核对原任务。",
    "This ID belongs to a different plan. Check the original mission.",
  ],
  UNO_MISSION_LIMIT: [
    "任务数量已达上限，请先查看已有任务。",
    "The mission limit was reached. Check existing work.",
  ],
  UNO_MISSION_NOT_FOUND: [
    "当前账号下未找到这项任务。",
    "This account has no record of this mission.",
  ],
  UNO_MISSION_INTERRUPTED: [
    "服务重启或执行中断，未收到完整结果。",
    "The service restarted or execution was interrupted before a result was returned.",
  ],
  UNO_MISSION_TIMEOUT: ["这一步执行超时。", "This step timed out."],
  UNO_MISSION_EXECUTION_FAILED: [
    "这一步未能执行完成。",
    "This step could not finish.",
  ],
  UNO_MISSION_NO_EVIDENCE: [
    "没有找到可用依据，请核对检索主题和专家范围。",
    "No evidence found. Check the topic and expert scope.",
  ],
  UNO_MISSION_OWN_SOURCE_REQUIRED: [
    "这位专家在上游调研中没有自己的原文。可另建计划，改派有来源的专家，或先分别撰写再综合。",
    "This expert has no source of its own in the research. Start a new plan with a source expert or combine separate expert drafts.",
  ],
  UNO_MISSION_EXPERT_UNAVAILABLE: [
    "专家暂不可用，请检查是否已启用、允许聊天并处于可见范围内。",
    "Check that the expert is enabled, available for chat and in scope.",
  ],
  UNO_MISSION_MODEL_UNAVAILABLE: [
    "模型暂不可用，请检查模型配置。",
    "Model unavailable. Check the model settings.",
  ],
  UNO_MISSION_MODEL_DISABLED: [
    "模型供应商已停用，请核对供应商和模型配置。",
    "The model provider is disabled. Check the provider and model settings.",
  ],
  UNO_MISSION_MODEL_TIMEOUT: [
    "模型未在规定时间内返回结果。",
    "The model timed out.",
  ],
  UNO_MISSION_TRUNCATED: [
    "模型报告已达到输出长度上限。请在模型设置中核对输出限制，再重试此步骤。",
    "The model reached its output limit. Check the model settings and retry this step.",
  ],
  UNO_MISSION_REPEATED_REVIEW: [
    "验收正文连续重复了至少四段，未交付。请核对模型设置，再重试此步骤。",
    "The review repeated the same passage at least four times. Check the model and retry this step.",
  ],
  UNO_MISSION_TIME_MISMATCH: [
    "模型未按要求原样保留时间，或添加了其他时间表述。本步结果已拦截。请核对依赖步骤中的时间，再只重试此步骤。",
    "The model changed or omitted a timestamp, or added another time expression. This output was withheld. Check the input steps, then retry just this step.",
  ],
  UNO_MISSION_INVALID_RESPONSE: [
    "模型没有返回可用的正文。",
    "The model did not return usable text.",
  ],
  UNO_MISSION_INVALID_PLAN: [
    "无法生成有效分工，请核对目标和可用专家，或选择本地拆分。",
    "Could not prepare a valid plan. Check the goal and available experts or split locally.",
  ],
  UNO_MISSION_TOO_MANY_STEPS: [
    "最多安排 20 步，请缩短目标或分次安排。",
    "A plan can have up to 20 steps. Shorten the goal or split the work.",
  ],
  UNO_MISSION_INVALID_RECEIPT: [
    "无法核对任务回执，请重新读取任务状态。",
    "Could not verify the mission receipt. Refresh the mission status.",
  ],
};
export function stepFailure(code: string | null | undefined, say: Say) {
  const issue = code && issues[code];
  return say(
    ...(Array.isArray(issue) ? issue : issues.UNO_MISSION_EXECUTION_FAILED),
  );
}
export function missionError(error: unknown, say: Say) {
  if (error instanceof ApiError) {
    if (error.reason && Array.isArray(issues[error.reason]))
      return say(...issues[error.reason]);
    if (error.status === 409) return say(...issues.UNO_MISSION_STALE);
    if (error.status === 422) return say(...issues.UNO_MISSION_INVALID_PLAN);
  }
  return failure(error, say);
}
