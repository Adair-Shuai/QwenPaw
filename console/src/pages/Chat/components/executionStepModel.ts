import {
  AgentScopeRuntimeContentType,
  AgentScopeRuntimeMessageType,
  type IAgentScopeRuntimeMessage,
} from "@agentscope-ai/chat";
import { deriveToolStatus } from "@/components/Chat/ToolCards/adapters/v1Adapter";
import { isToolLikeResponseMessageType } from "../responseMessageTypes";

export type ExecutionState =
  | "preparing"
  | "running"
  | "returned"
  | "failed"
  | "interrupted"
  | "thinking"
  | "ended";

const TOOL_LABELS: Record<string, string> = {
  read_file: "readFile",
  write_file: "writeFile",
  edit_file: "editFile",
  execute_shell_command: "shell",
  send_file: "sendFile",
  send_file_to_user: "sendFile",
  browser_use: "browser",
  search_web: "search",
  web_search: "search",
};

/** Call delivery is not execution completion; share the native card's result semantics. */
export function describeExecutionStep(
  message: IAgentScopeRuntimeMessage,
  turnEnded: boolean,
) {
  const tool = isToolLikeResponseMessageType(message.type);
  const callContent = message.content?.[0];
  const callData = (
    callContent && "data" in callContent ? callContent.data : undefined
  ) as Record<string, unknown> | undefined;
  const toolName = typeof callData?.name === "string" ? callData.name : "";
  const status = tool
    ? deriveToolStatus(
        (message.content?.[1] ??
          (String(message.type).endsWith("_output")
            ? message.content?.[0]
            : undefined)) as unknown as Record<string, unknown> | undefined,
        message as unknown as Record<string, unknown>,
        turnEnded,
      )
    : null;
  const state: ExecutionState = status
    ? status.interrupted
      ? "interrupted"
      : status.status === "done"
      ? "returned"
      : status.status === "error"
      ? "failed"
      : message.content?.[0]?.delta
      ? "preparing"
      : "running"
    : message.status === "failed"
    ? "failed"
    : message.status === "canceled" || message.status === "rejected"
    ? "interrupted"
    : message.status === "in_progress" || message.status === "created"
    ? turnEnded
      ? "interrupted"
      : "thinking"
    : "ended";
  const kind = tool
    ? "tool"
    : message.type === AgentScopeRuntimeMessageType.REASONING
    ? "reasoning"
    : "record";
  return {
    message,
    state,
    kind,
    toolName,
    labelKey: tool
      ? TOOL_LABELS[toolName]
        ? `chat.execution.actions.${TOOL_LABELS[toolName]}`
        : toolName
        ? null
        : "chat.execution.tool"
      : kind === "reasoning"
      ? "chat.execution.thinkingStep"
      : "chat.execution.record",
  };
}

export type ExecutionStep = ReturnType<typeof describeExecutionStep>;

/** Summarize actual calls, not the success of the enclosing response.
 * A later success may be a retry or an unrelated call. Preserve both counts
 * without inferring whether the entire task succeeded or failed. */
export function summarizeToolSteps(
  messages: IAgentScopeRuntimeMessage[],
  turnEnded: boolean,
) {
  let failed = 0;
  let interrupted = 0;
  let returned = 0;
  let pending = 0;
  let issue: ExecutionStep | undefined;
  for (const message of messages) {
    if (
      !isToolLikeResponseMessageType(message.type) ||
      !message.content?.length
    )
      continue;
    const step = describeExecutionStep(message, turnEnded);
    switch (step.state) {
      case "failed":
        failed++;
        issue = step;
        break;
      case "interrupted":
        interrupted++;
        if (!failed) issue = step;
        break;
      case "returned":
        returned++;
        break;
      default:
        pending++;
    }
  }
  return { failed, interrupted, returned, pending, issue };
}

/** Keep command lines, prompts, directory names and tool output out of the
 * compact header. Only display the affected file name or delegated agent. */
export function toolIssueTarget(step: ExecutionStep): string {
  const input = step.message.content?.[0];
  if (input?.type !== AgentScopeRuntimeContentType.DATA || input.delta)
    return "";
  const args = input.data?.arguments;
  if (!args) return "";
  try {
    const params = typeof args === "string" ? JSON.parse(args) : args;
    const target =
      step.toolName === "chat_with_agent"
        ? params?.to_agent
        : params?.file_path ??
          params?.path ??
          params?.image_path ??
          params?.video_path ??
          params?.audio_path;
    if (typeof target !== "string" || /^(?:data|blob):/i.test(target))
      return "";
    return (
      target.split(/[?#]/, 1)[0].split(/[/\\]/).pop()?.trim().slice(0, 80) ?? ""
    );
  } catch {
    return "";
  }
}
