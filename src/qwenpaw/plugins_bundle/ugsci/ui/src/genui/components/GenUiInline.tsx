/** GenUiInline — renders GenUI trees inline in the chat response. */
/* eslint-disable @typescript-eslint/no-explicit-any */

import { GenUiTreeView } from "./GenUiRegistry";
import { GenUiInteractionProvider } from "./GenUiInteraction";
import {
  useGenUiActions,
  useGenUiSnapshots,
  genUiSnapshotKey,
  extractGenUiResults,
} from "../stores/genUi";
import type { GenUiNode, GenUiSnapshot, GenUiTreeResult } from "../types/genUi";
import {
  exportGenUiHtml,
  exportGenUiPng,
  printGenUiPdf,
} from "../lib/genUiExport";
import { CalculationCard } from "../../derivation/CalculationCard";
import {
  calculationLabel,
  calculationTitle,
  calculationMetric,
} from "../../derivation/calculationLabels";
import { calculationDetails, domainPresentation } from "./calculationTree";
import { DerivationSummary } from "../../derivation/DerivationSummary";
import {
  addDerivation,
  extractDerivations,
  selectDerivation,
} from "../../derivation/useDerivationStore";

// React is obtained from window.QwenPaw.host.React at runtime.
// This alias avoids `import from "react"` which fails to resolve in
// the packaging mirror directory (no node_modules).
type ReactElement = any;

const EMPTY_OUTPUT: unknown[] = [];

// Response bubbles share this module instance, so a module-local reference
// count is sufficient to suppress a patch-only duplicate while its base tree
// is mounted. Keeping this rendering concern out of the store also avoids
// widening the public GenUiStoreState API.
const mountedBaseCounts = new Map<string, number>();

function mountBase(uiId: string): void {
  mountedBaseCounts.set(uiId, (mountedBaseCounts.get(uiId) || 0) + 1);
}

function unmountBase(uiId: string): void {
  const next = (mountedBaseCounts.get(uiId) || 1) - 1;
  if (next > 0) mountedBaseCounts.set(uiId, next);
  else mountedBaseCounts.delete(uiId);
}

function hasMountedBase(uiId: string): boolean {
  return (mountedBaseCounts.get(uiId) || 0) > 0;
}

function flattenNodes(root: GenUiNode): GenUiNode[] {
  const nodes: GenUiNode[] = [];
  const visit = (node: GenUiNode) => {
    nodes.push(node);
    for (const child of node.children || []) visit(child);
  };
  visit(root);
  return nodes;
}

function traceTreePresentation(root: GenUiNode) {
  const nodes = flattenNodes(root);
  const title = String(
    nodes.find(
      (node) => node.kind === "Heading" && Number(node.props?.level) === 2,
    )?.props?.value || "公式计算",
  );
  const critical = nodes.some(
    (node) =>
      (node.kind === "Alert" && node.props?.severity === "error") ||
      (node.kind === "Badge" && node.props?.value === "校验失败"),
  );
  const warning = nodes.some(
    (node) =>
      node.kind === "Alert" && String(node.props?.severity || "") === "warning",
  );
  const metrics = nodes
    .filter((node) => node.kind === "MetricCard" || node.kind === "Stat")
    .map((node) => ({
      label: String(node.props?.title || node.props?.label || "结果"),
      value: String(node.props?.value ?? "—"),
    }));
  const derived = nodes
    .filter((node) => node.kind === "TableRow")
    .map((row) =>
      (row.children || [])
        .filter((cell) => cell.kind === "TableCell")
        .map((cell) => String(cell.props?.value ?? "")),
    )
    .filter((cells) => cells.length >= 4 && cells[3] === "derived")
    .map((cells) => ({
      label: cells[0] || "结果",
      value: [cells[1], cells[2]].filter(Boolean).join(" "),
    }))
    .reverse();
  const results = [...metrics, ...derived].filter(
    (item, index, all) =>
      all.findIndex(
        (candidate) =>
          candidate.label === item.label && candidate.value === item.value,
      ) === index,
  );
  return {
    title: calculationTitle(title),
    critical,
    notice: critical
      ? "校核未通过，请检查推导详情。"
      : warning
      ? "请复核推导条件和计算提示。"
      : "",
    metrics: results.map((item) => ({
      label: calculationLabel(item.label),
      value: calculationMetric(item.value, item.label),
    })),
  };
}

// The card header lives outside the detail tree. Include it in standalone
// documents without repeating it in the chat or mutating the stored snapshot.
function exportTree(root: GenUiNode, title?: string): GenUiNode {
  if (!title) return root;
  return {
    kind: "Stack",
    nodeId: "export",
    children: [
      {
        kind: "Heading",
        nodeId: "export-title",
        props: { value: title, level: 2 },
      },
      root,
    ],
  };
}

export function GenUiInline({
  data,
}: {
  data: Record<string, unknown>;
}): ReactElement | null {
  const host = (window as any).QwenPaw?.host;
  const React = host?.React;
  if (!React) return null;

  const store = useGenUiActions();
  // Until the host resolves the real chat, only this mounted reply owns
  // its snapshots. Once resolved, replay its own output into that chat.
  const pendingId = `__current_chat__:${React.useId()}`;
  const sessionId = host.getCurrentSessionId?.() || pendingId;
  const exportedValues = React.useMemo(
    () => new Map<string, Record<string, unknown>>(),
    [sessionId],
  );

  // Normalize once instead of repeatedly asserting `unknown` to `unknown[]`.
  // This also keeps malformed/streaming response envelopes from reaching the
  // store with an undefined value.
  const output: unknown[] = Array.isArray(data.output)
    ? data.output
    : EMPTY_OUTPUT;

  // Memoize results to prevent useEffect from firing on every render
  // (extractGenUiResults returns a new array reference each call).
  const results = React.useMemo(() => extractGenUiResults(output), [output]);
  const derivations = React.useMemo(() => extractDerivations(output), [output]);
  const pending = sessionId === pendingId && results.length > 0;
  React.useEffect(() => {
    if (pending) return () => store.clearSession(pendingId);
  }, [pending, pendingId, store]);

  // Persist new snapshots in a useEffect (NOT during render) to avoid
  // the React anti-pattern of calling state setters during render.
  React.useEffect(() => {
    for (const result of results as GenUiTreeResult[]) {
      if (!result.ui_id || !result.tree) continue;
      const existing = store.getSnapshot(sessionId, result.ui_id);
      if (existing && existing.revision >= (result.revision || 1)) continue;
      store.setSnapshot({
        schemaVersion: "1",
        uiId: result.ui_id,
        revision: result.revision || 1,
        tree: result.tree,
        sessionId,
        sourceToolCallId: result.tool_call_id,
        ...(result.kind === "genui_patch" && result.ui_id.startsWith("ui_dom_")
          ? { calculationBaseRevision: result.base_revision }
          : {}),
        updatedAt: Date.now(),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, sessionId]);

  const baseUiIds = React.useMemo(
    () =>
      (results as GenUiTreeResult[])
        .filter((result) => result.kind === "genui" && Boolean(result.ui_id))
        .map((result) => genUiSnapshotKey(sessionId, result.ui_id as string)),
    [results, sessionId],
  );
  const baseUiIdsKey = baseUiIds.join("\u0000");
  React.useEffect(() => {
    for (const uiId of baseUiIds) mountBase(uiId);
    return () => {
      for (const uiId of baseUiIds) unmountBase(uiId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseUiIdsKey]);

  const resultUiIds = React.useMemo(
    () =>
      (results as GenUiTreeResult[])
        .map((result) => result.ui_id)
        .filter((uiId): uiId is string => Boolean(uiId)),
    [results],
  );
  const storeSnapshots = useGenUiSnapshots(sessionId, resultUiIds);

  // Filter to current session and deduplicate by ui_id (keep latest revision only)
  // Only render snapshots that originate from THIS response bubble's output,
  // not all session snapshots — otherwise trees appear duplicated across bubbles.
  const sessionSnapshots = storeSnapshots
    .filter((snap: GenUiSnapshot) =>
      // Only include snapshots whose ui_id appears in this response's results
      results.some(
        (r: GenUiTreeResult) =>
          r.ui_id === snap.uiId &&
          (r.kind === "genui" ||
            (r.kind === "genui_patch" &&
              !hasMountedBase(genUiSnapshotKey(sessionId, snap.uiId)))),
      ),
    )
    .sort((a: GenUiSnapshot, b: GenUiSnapshot) => a.updatedAt - b.updatedAt)
    .map((snap: GenUiSnapshot) => {
      // The engine reuses ui_dom_<operation> across runs. Keep the actual
      // figures attached to this response when later runs reuse the same ID.
      if (!snap.uiId.startsWith("ui_dom_")) return snap;
      let local: GenUiTreeResult | undefined;
      for (const item of results as GenUiTreeResult[]) {
        if (
          item.ui_id === snap.uiId &&
          item.tree &&
          (!local || (item.revision || 1) >= (local.revision || 1))
        )
          local = item;
      }
      if (
        !local?.tree ||
        local.tree === snap.tree ||
        snap.calculationBaseRevision === (local.revision || 1)
      )
        return snap;
      return { ...snap, tree: local.tree, revision: local.revision || 1 };
    });

  const traceIds = new Set(
    derivations.map(
      (payload: any) => payload.genui?.ui_id || payload.ui?.genui?.ui_id,
    ),
  );
  const derivationCards =
    derivations.length > 0
      ? React.createElement(
          "div",
          {
            className: "qwenpaw-genui-inline qwenpaw-derivation-inline",
            style: { marginTop: 8, marginBottom: 8, display: "grid", gap: 8 },
          },
          ...derivations.map((payload: any, index: number) =>
            React.createElement(
              "div",
              {
                key: JSON.stringify([
                  payload.provenance?.replay_token,
                  payload.trace?.formula_id,
                  index,
                ]),
                style: { minWidth: 0 },
              },
              React.createElement(DerivationSummary, {
                payload,
                compact: true,
                onOpenDerivation: () => {
                  const record = addDerivation(payload, sessionId);
                  if (record?.uiId) selectDerivation(record.uiId);
                  window.dispatchEvent(
                    new CustomEvent("qwenpaw:open-compute-workbench", {
                      detail: { uiId: record?.uiId },
                    }),
                  );
                },
              }),
            ),
          ),
        )
      : null;

  if (sessionSnapshots.length === 0) return derivationCards;

  const renderTree = (snap: GenUiSnapshot, calculation?: string) =>
    React.createElement(
      "div",
      {
        key: genUiSnapshotKey(snap.sessionId, snap.uiId),
        className: "qwenpaw-genui-tree",
        "data-genui-id": snap.uiId,
        style: calculation
          ? { minWidth: 0, paddingTop: 6 }
          : {
              border: "1px solid var(--ant-color-border-secondary, #f0f0f0)",
              borderRadius: 12,
              padding: 16,
              marginBottom: 8,
              background: "var(--ant-color-bg-container, #fff)",
            },
        ref: (element: HTMLElement | null) => {
          if (element) (element as any).__genuiId = snap.uiId;
        },
      },
      React.createElement(
        "div",
        { className: "qwenpaw-genui-export-target" },
        React.createElement(GenUiInteractionProvider, {
          node: snap.tree.root,
          onValuesChange: (values: Record<string, unknown>) =>
            exportedValues.set(snap.uiId, values),
          children: React.createElement(GenUiTreeView, {
            node: snap.tree.root,
          }),
        }),
      ),
      React.createElement(ExportActions, {
        snap,
        calculation,
        getValues: () => exportedValues.get(snap.uiId) || {},
      }),
    );

  return React.createElement(
    "div",
    {
      className: "qwenpaw-genui-inline",
      style: { marginTop: 8, marginBottom: 8 },
    },
    derivationCards,
    ...sessionSnapshots.map((snap: GenUiSnapshot) => {
      if (traceIds.has(snap.uiId)) return null;
      const trace = snap.uiId.startsWith("ui_trc_");
      if (!trace && !snap.uiId.startsWith("ui_dom_")) return renderTree(snap);
      return React.createElement(CalculationSnapshot, {
        key: genUiSnapshotKey(snap.sessionId, snap.uiId),
        snap,
        trace,
        renderTree,
      });
    }),
  );
}

function ExportActions({
  snap,
  calculation,
  getValues,
}: {
  snap: GenUiSnapshot;
  calculation?: string;
  getValues: () => Record<string, unknown>;
}) {
  const React = (window as any).QwenPaw.host.React;
  const [error, setError] = React.useState("");
  const exportButton = {
    border: "1px solid var(--app-border, #dfe3e6)",
    borderRadius: 7,
    padding: "5px 9px",
    font: "inherit",
    fontSize: 12,
    color: "inherit",
    background: "transparent",
    cursor: "pointer",
  };
  const actions = [
    { format: "PNG", label: "导出图片", hint: "导出图片" },
    { format: "PDF", label: "打印或保存", hint: "打印或另存为 PDF" },
    { format: "HTML", label: "导出网页", hint: "导出网页" },
  ];
  async function run(button: HTMLButtonElement, format: string, label: string) {
    const target = button
      .closest(".qwenpaw-genui-tree")
      ?.querySelector<HTMLElement>(".qwenpaw-genui-export-target");
    if (!target) return;
    setError("");
    try {
      if (format === "PNG") {
        await exportGenUiPng(
          target.closest<HTMLElement>(".qwenpaw-calculation-card") || target,
          snap.uiId,
        );
      } else {
        const tree = exportTree(snap.tree.root, calculation);
        const title = calculation || snap.uiId;
        if (format === "PDF")
          await printGenUiPdf(target, tree, getValues(), title);
        else await exportGenUiHtml(target, tree, getValues(), snap.uiId, title);
      }
    } catch (cause) {
      console.warn("[ugsci.genui] export failed", format, cause);
      setError(
        cause instanceof Error && cause.message.includes("浏览器阻止了打印窗口")
          ? cause.message
          : label + "失败，请点击上方按钮重试。",
      );
    }
  }
  return (
    <div
      data-calculation-action=""
      style={{
        display: "flex",
        justifyContent: "flex-end",
        flexWrap: "wrap",
        gap: 6,
        marginTop: 8,
      }}
    >
      {actions.map(({ format, label, hint }) => (
        <button
          type="button"
          key={format}
          style={calculation ? exportButton : undefined}
          title={
            calculation ? hint : format === "PDF" ? hint : "导出 " + format
          }
          onClick={(event) => void run(event.currentTarget, format, label)}
        >
          {calculation ? label : format}
        </button>
      ))}
      {error && (
        <div
          role="alert"
          style={{
            width: "100%",
            textAlign: "right",
            color: "var(--ant-color-error-text,#bf3333)",
          }}
        >
          {error}
        </div>
      )}
    </div>
  );
}

function CalculationSnapshot({
  snap,
  trace,
  renderTree,
}: {
  snap: GenUiSnapshot;
  trace: boolean;
  renderTree: (snap: GenUiSnapshot, calculation?: string) => ReactElement;
}) {
  const React = (window as any).QwenPaw.host.React;
  const root = snap.tree.root;
  const summary = React.useMemo(
    () =>
      trace ? traceTreePresentation(root) : domainPresentation(root, snap.uiId),
    [root, trace, snap.uiId],
  );
  return React.createElement(
    "div",
    {
      className: trace ? "qwenpaw-derivation-inline" : "qwenpaw-domain-inline",
      "data-trace-ui-id": trace ? snap.uiId : undefined,
      style: { minWidth: 0, marginBottom: 8 },
    },
    React.createElement(CalculationCard, {
      ...summary,
      action: trace ? "查看推导" : "展开详情",
      renderDetails: () =>
        React.createElement(CalculationDetails, {
          snap,
          title: summary.title,
          renderTree,
        }),
    }),
  );
}

function CalculationDetails({
  snap,
  title,
  renderTree,
}: {
  snap: GenUiSnapshot;
  title: string;
  renderTree: (snap: GenUiSnapshot, calculation?: string) => ReactElement;
}) {
  const React = (window as any).QwenPaw.host.React;
  const localized = React.useMemo(
    () => ({
      ...snap,
      tree: { ...snap.tree, root: calculationDetails(snap.tree.root) },
    }),
    [snap],
  );
  return renderTree(localized, title);
}
