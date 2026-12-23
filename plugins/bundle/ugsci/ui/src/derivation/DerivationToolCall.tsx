import { getHost } from "../core/runtime";
import { DerivationSummary } from "./DerivationSummary";
import { addDerivation, selectDerivation } from "./useDerivationStore";
function unwrap(raw: any): any {
  if (typeof raw === "string") {
    try {
      return unwrap(JSON.parse(raw));
    } catch {
      return null;
    }
  }
  if (Array.isArray(raw))
    return unwrap(raw.find((item) => item?.type === "text")?.text);
  if (raw?.replay_id && raw?.status && raw?.result) {
    return {
      ...raw.result,
      replay: {
        replayId: String(raw.replay_id || ""),
        status: String(raw.status),
        reproducible: raw.reproducible === true,
        elapsedMs:
          typeof raw.elapsed_ms === "number" ? raw.elapsed_ms : undefined,
        diff: raw.diff && typeof raw.diff === "object" ? raw.diff : {},
      },
    };
  }
  if (raw?.output !== undefined) return unwrap(raw.output);
  if (raw?.content !== undefined) return unwrap(raw.content);
  return raw;
}
export function DerivationToolCall(props: any) {
  const React = getHost().React as any;
  const content = props?.data?.content || [];
  const raw =
    content[1]?.data?.output ??
    content[1]?.data?.content ??
    content[0]?.data?.output;
  const payload = React.useMemo(() => unwrap(raw), [raw]);
  const failed =
    payload?.ok === false ||
    payload?.kind === "error" ||
    ["failed", "error", "cancelled"].includes(props?.data?.status);
  const loading = ["in_progress", "calling"].includes(props?.data?.status);
  const [record, setRecord] = React.useState(null as any);
  React.useEffect(() => {
    setRecord(failed ? null : addDerivation(payload));
  }, [payload, failed]);
  const open = () => {
    if (record?.uiId) selectDerivation(record.uiId);
    window.dispatchEvent(
      new CustomEvent("qwenpaw:open-compute-workbench", {
        detail: { uiId: record?.uiId },
      }),
    );
  };
  if (failed) {
    const rawMessage = payload?.message || payload?.error || raw;
    return React.createElement(
      "details",
      { style: { margin: "6px 0", overflowWrap: "anywhere" } },
      React.createElement(
        "summary",
        { style: { cursor: "pointer" } },
        props?.data?.status === "cancelled"
          ? "计算已取消"
          : "计算失败，查看原因",
      ),
      typeof rawMessage === "string"
        ? rawMessage
        : "请检查输入参数和单位后重试。",
    );
  }
  if (!payload)
    return React.createElement(
      "span",
      { role: "status" },
      loading ? "计算中…" : "未收到计算结果",
    );
  return React.createElement(
    "div",
    { style: { margin: "6px 0", minWidth: 0 } },
    React.createElement(DerivationSummary, {
      payload,
      compact: true,
      onOpenDerivation: open,
    }),
  );
}
