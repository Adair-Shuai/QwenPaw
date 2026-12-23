/**
 * GenUiToolCall — ToolCard renderer for emit_ui_tree and emit_ui_patch tool calls.
 *
 * Uses the SAME parseGenUiResult function as the store (per REVIEW §5.1
 * requirement: "ToolCard 与历史恢复使用同一个 parseGenUiToolResult").
 *
 * The @agentscope-ai/chat SDK (ChatV1) calls custom tool renderers with:
 *   { data: { content: [...], status: "in_progress" | "completed" | ... } }
 *
 * Where `content` is an array of items:
 *   [0] = call:  { data: { name, arguments, call_id, server_label, ... } }
 *   [1] = result: { data: { output, ... } }  (may be absent while streaming)
 */

import { parseGenUiResult, parseGenUiError } from "../stores/genUi";

// React is obtained from window.QwenPaw.host.React at runtime.
// This alias avoids `import from "react"` which fails to resolve in
// the packaging mirror directory (no node_modules).
type ReactElement = any;

function resultTextFrom(value: unknown): string {
  if (typeof value === "string") {
    if (value.trimStart().startsWith("[")) {
      try {
        return resultTextFrom(JSON.parse(value));
      } catch {
        /* keep raw */
      }
    }
    return value;
  }
  if (Array.isArray(value)) {
    const text = value.find((item: any) => item?.type === "text")?.text;
    return typeof text === "string" ? text : JSON.stringify(value);
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, any>;
    if (typeof record.text === "string") return record.text;
    if (record.output !== undefined) return resultTextFrom(record.output);
    if (record.content !== undefined) return resultTextFrom(record.content);
  }
  return value == null ? "" : JSON.stringify(value);
}

/** Parse V1 tool render props to extract status and result text. */
function parseV1Props(props: Record<string, unknown>): {
  resultText: string;
  status: string;
  toolName: string;
} {
  const data = props.data as Record<string, unknown> | undefined;
  if (!data) return { resultText: "", status: "calling", toolName: "" };

  const status = (data.status as string) || "calling";
  const content = data.content as unknown[] | undefined;
  if (!Array.isArray(content) || content.length === 0) {
    return { resultText: "", status, toolName: "" };
  }

  // Extract tool name from content[0]
  const callItem = content[0] as Record<string, unknown> | undefined;
  const callData = callItem?.data as Record<string, unknown> | undefined;
  const toolName = (callData?.name as string) || "";

  // content[1] = result item
  if (content.length > 1) {
    const resultItem = content[1] as Record<string, unknown> | undefined;
    const resultData = resultItem?.data as Record<string, unknown> | undefined;
    const output =
      resultData?.output ??
      resultData?.content ??
      resultItem?.output ??
      resultItem?.content ??
      resultData?.result ??
      resultItem?.result;
    if (output != null)
      return { resultText: resultTextFrom(output), status, toolName };
  }

  // content[0] might have inline result (some SDK versions)
  if (callData?.output) {
    const out = callData.output;
    return { resultText: resultTextFrom(out), status, toolName };
  }

  return { resultText: "", status, toolName };
}

export function GenUiToolCall(props: {
  data?: Record<string, unknown>;
  [key: string]: unknown;
}): ReactElement | null {
  const host = (window as any).QwenPaw?.host;
  const React = host?.React;
  if (!React) return null;

  const { resultText, status, toolName } = parseV1Props(
    props as Record<string, unknown>,
  );
  const isLoading = status === "in_progress" || status === "calling";
  const isError = status === "failed" || status === "error";

  // Use the shared parseGenUiResult (same as store/history recovery)
  const result = parseGenUiResult(resultText);
  const errorResult = !result ? parseGenUiError(resultText) : null;

  let nodeCount = 0;
  if (result?.tree?.root) nodeCount = countNodes(result.tree.root);

  const isPatch =
    toolName === "emit_ui_patch" || result?.kind === "genui_patch";

  const failed = isError || !!errorResult;
  const title = failed
    ? isPatch
      ? "卡片更新失败"
      : "卡片生成失败"
    : isLoading
    ? isPatch
      ? "正在更新卡片…"
      : "正在生成卡片…"
    : result?.tree?.root
    ? isPatch
      ? "卡片已更新"
      : "卡片已生成"
    : "暂无可展示的卡片";
  if (isLoading && !failed)
    return React.createElement("span", { role: "status" }, title);

  const reason =
    errorResult?.error_code === "invalid_tree"
      ? "卡片格式不正确，请重新生成。"
      : "未能展示卡片，请重试。";
  const raw = failed
    ? [errorResult?.message, errorResult?.hint].filter(Boolean).join("\n") ||
      resultText
    : result?.ok
    ? [
        result.ui_id && `卡片编号：${result.ui_id}`,
        `版本：${result.revision ?? 1}`,
        `共 ${nodeCount} 个节点`,
      ]
        .filter(Boolean)
        .join(" · ")
    : resultText;
  return React.createElement(
    "details",
    {
      style: {
        margin: "4px 0",
        fontSize: 13,
        color: "var(--app-text-secondary, #626c76)",
      },
    },
    React.createElement(
      "summary",
      {
        style: {
          cursor: "pointer",
          color: failed ? "var(--ant-color-error-text, #bf3333)" : undefined,
        },
      },
      failed ? `${title}，${reason}` : title,
    ),
    result?.tree?.root &&
      !failed &&
      React.createElement("div", null, "卡片已在回复正文中展示。"),
    raw &&
      React.createElement(
        "div",
        {
          style: {
            padding: "4px 0",
            fontSize: 12,
            overflowWrap: "anywhere",
            whiteSpace: "pre-wrap",
            maxHeight: 160,
            overflowY: "auto",
          },
        },
        raw,
      ),
  );
}

function countNodes(node: any): number {
  if (!node || typeof node !== "object") return 0;
  let count = 1;
  if (Array.isArray(node.children))
    for (const c of node.children) count += countNodes(c);
  return count;
}
