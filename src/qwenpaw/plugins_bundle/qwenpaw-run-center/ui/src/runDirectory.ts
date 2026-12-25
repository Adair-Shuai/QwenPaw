export type RunRecord = Record<string, any> & {
  run_id: string;
  status: string;
  operation: string;
};

const labels: Record<string, string> = {
  draft: "草稿",
  queued: "排队中",
  preparing: "准备中",
  running: "运行中",
  paused: "已暂停",
  succeeded: "已完成",
  completed: "已完成",
  failed: "失败",
  blocked: "受阻",
  cancelling: "取消中",
  cancelled: "已取消",
  finalizing: "收尾中",
  retry_wait: "等待重试",
  "reading-source": "读取源文件",
  "writing-manifest": "写入清单",
  solve: "求解",
  solving: "求解中",
  done: "完成",
  "simulation.run": "数值模拟",
  "visualization.import": "可视化导入",
  "study.realization.run": "研究算例",
  "acceptance.scenario.compare": "方案对比验收",
  "browser.smoke": "浏览器基础检查",
  "ui.browser.acceptance": "浏览器验收",
  "ui.browser.pause": "浏览器暂停测试",
  "ugsci-legacy": "兼容记录",
  "run-center": "原生运行",
};

export function label(value: string) {
  return Object.prototype.hasOwnProperty.call(labels, value)
    ? labels[value]
    : value || "—";
}

export function errorSummary(value: any) {
  if (typeof value === "string" && value.trim().startsWith("{")) {
    try {
      value = JSON.parse(value);
    } catch {
      return value;
    }
  }
  return typeof value?.message === "string" ? value.message : value;
}

export function isLegacyRun(run?: RunRecord) {
  return (
    run?.source === "ugsci-legacy" ||
    String(run?.run_id || "").startsWith("ugsci:")
  );
}

export function withProgress(run: RunRecord, linked?: RunRecord) {
  if (!linked || linked.status !== run.status) return run;
  return {
    ...run,
    phase: run.phase || linked.phase,
    progress: run.progress ?? linked.progress,
  };
}

// Never infer identity from display names, error messages or timestamps.
export function buildDirectory(records: RunRecord[]) {
  const native = new Map(
    records.filter((r) => !isLegacyRun(r)).map((r) => [r.run_id, r]),
  );
  const links = new Map<string, RunRecord>();
  const canonical = new Map<string, string>();
  for (const row of records) {
    if (!isLegacyRun(row)) continue;
    const source = row.source_run_id || row.run_id.replace(/^ugsci:/, "");
    const target = native.get(source);
    if (
      !target ||
      links.has(source) ||
      !target.operation ||
      row.run_id !== "ugsci:" + source ||
      row.operation !== target.operation ||
      ["project_id", "provider_id", "agent_id"].some(
        (key) => row[key] && target[key] && row[key] !== target[key],
      )
    )
      continue;
    links.set(source, row);
    canonical.set(row.run_id, source);
  }
  const seen = new Set<string>();
  const rows: RunRecord[] = [];
  for (const record of records) {
    const id = canonical.get(record.run_id) || record.run_id;
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push(withProgress(native.get(id) || record, links.get(id)));
  }
  return { rows, links, canonical };
}

export const layout = `
.rc-workspace { container-type: inline-size; }
.rc-columns { display:grid; grid-template-columns:minmax(0,1fr); align-items:start; gap:14px; }
.rc-drag { display:none; }
.rc-list { container-type:inline-size; }
.rc-list table { table-layout:fixed; }
.rc-list th:first-child { width:18%; }
.rc-list th:nth-child(2) { width:39%; }
.rc-list th:nth-child(3) { width:27%; }
.rc-list th:last-child { width:16%; }
.rc-list td, .rc-list th { overflow-wrap:anywhere; box-sizing:border-box; }
.rc-list td:last-child, .rc-list th:last-child { text-align:right !important; }
.rc-list small { display:block; color:var(--app-text-secondary,#696969); margin-top:3px; font-size:11px; }
.rc-list tbody tr:hover { background:var(--app-fill-faint,#f7f7f7); }
.rc-list tbody tr:focus-visible { outline:2px solid currentColor; outline-offset:-2px; }
@container (min-width: 790px) {
  .rc-columns { grid-template-columns:clamp(332px,var(--list-width),calc(100% - 398px)) 16px minmax(0,1fr); gap:0; }
  .rc-drag { align-self:stretch; cursor:col-resize; touch-action:none; display:flex; justify-content:center; }
  .rc-drag::before { content:""; width:3px; border-radius:5px; margin-top:86px; height:54px; background:var(--app-border,#ccc); }
  .rc-drag:hover::before,.rc-drag:focus-visible::before { background:var(--app-text,#333); }
}
@container (max-width: 420px) {
  .rc-list thead { display:none; }
  .rc-list table, .rc-list tbody { display:block; }
  .rc-list tr { display:grid; grid-template-columns:minmax(0,1fr) auto; padding:9px 4px; border-top:1px solid var(--app-border-subtle,#eee); gap:6px; }
  .rc-list td { padding:0 2px !important; border:0 !important; }
  .rc-list td:nth-child(2) { grid-area:1/1; font-weight:600; }
  .rc-list td:first-child { text-align:right; }
  .rc-list td:nth-child(n+3) { font-size:12px; color:var(--app-text-secondary,#666); }
}
`;

export function useSplit(React: any) {
  const [width, setWidth] = React.useState(45);
  const adjust = (value: number) => setWidth(Math.min(65, Math.max(30, value)));
  const move = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    const handle = event.currentTarget;
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const bounds = handle.parentElement!.getBoundingClientRect();
    if (bounds.width)
      adjust((100 * (event.clientX - bounds.left - 8)) / bounds.width);
  };
  const separator = React.createElement("div", {
    role: "separator",
    className: "rc-drag",
    tabIndex: 0,
    "aria-orientation": "vertical",
    "aria-label": "调整运行列表宽度",
    title: "拖动或使用方向键调整，双击恢复默认",
    "aria-valuemin": 30,
    "aria-valuemax": 65,
    "aria-valuenow": Math.round(width),
    onPointerDown: (event: any) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: move,
    onDoubleClick: () => adjust(45),
    onKeyDown: (event: KeyboardEvent) => {
      const steps = {
        ArrowLeft: width - 2,
        ArrowRight: width + 2,
        Home: 30,
        End: 65,
        Enter: 45,
      };
      if (!Object.prototype.hasOwnProperty.call(steps, event.key)) return;
      event.preventDefault();
      adjust(steps[event.key]);
    },
  });
  return { separator, width: width + "%" };
}
