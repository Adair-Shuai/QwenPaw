import { blank, fmt } from "./data.js";
import { direction, strategy } from "./fieldViews.jsx";
const React = window.QwenPaw.host.React;

export function LinkGroup({ project, plan, solution, current, send, busy }) {
  const previous = current?.plan;
  const size = solution.days.length;
  const start = solution.days[0].date;
  const duration =
    previous?.mode && previous.mode !== "target"
      ? previous.horizon
      : previous?.demand.length;
  const matches = previous?.sites.find(
    (v) => v.fieldLink?.project === project.id || v.name === project.name,
  );
  const compatible = previous && previous.start === start && duration === size;
  function link(append) {
    if (
      !append &&
      current?.dirty &&
      !window.confirm(
        "当前库群有未保存的更改。确定用单库方案重新建立库群计划？",
      )
    )
      return;
    const sign = plan.mode === "out" ? 1 : -1;
    const site = {
      ...blank(project.name),
      method: "field",
      source: ("单库优化 · " + strategy[solution.id] + " · " + start).slice(
        0,
        240,
      ),
      series: solution.days.map((d) => ({
        out: 0,
        inj: 0,
        [plan.mode]: d.flow,
      })),
      fieldLink: { project: project.id, mode: plan.mode, start },
    };
    const next = append
      ? {
          ...previous,
          sites: matches
            ? previous.sites.map((v) =>
                v === matches
                  ? { ...v, ...site, availability: v.availability }
                  : v,
              )
            : [...previous.sites, site],
        }
      : {
          name: (project.name + " · 库群联动").slice(0, 80),
          mode: "target",
          start,
          margin: 0,
          standard: "",
          peak: 0,
          economy: 50,
          demand: solution.days.map(
            (d) => sign * (plan.scenario === "peak" ? d.flow : d.target),
          ),
          sites: [site],
        };
    send(next, site);
  }
  return (
    <>
      <h3>
        {project.name} · {direction[plan.mode]} · {strategy[solution.id]}
      </h3>
      <p>
        {start} 起 {size} 天，窗口计划量 {fmt(solution.total, 2)}{" "}
        万方。系统会保存本次分井输入快照，并将各日计划量作为该库的调度上限。库群分配任务后，可把逐日库量回传到原井站模型重新校核。
      </p>
      <div className="sf-boundary">
        新建方案仅包含本库，可继续添加其他储气库。正常调峰与经济优化沿用原需求，冲峰沿用算出的逐日流量。新建方案不额外预留。
        {compatible &&
          "更新或追加将继续应用现有库群的 " + previous.margin + "% 预留。"}
      </div>
      {previous && (
        <>
          <h3>已有库群 · {previous.name}</h3>
          <p>
            {previous.start} 起 {duration} 天。
            {compatible
              ? matches
                ? "将更新同名库或同一工程的曲线并沿用其库级边界，替换原井清单。"
                : "可追加本库，保留原需求和其他储气库。"
              : "日期或天数不一致，请先对齐计划周期。"}
          </p>
        </>
      )}
      <footer>
        {compatible && (
          <button disabled={busy || current.busy} onClick={() => link(true)}>
            {matches ? "更新库群中的本库" : "追加至当前库群"}
          </button>
        )}
        <button
          className="sd-primary"
          disabled={busy || current?.busy}
          onClick={() => link(false)}
        >
          以此新建库群方案
        </button>
      </footer>
    </>
  );
}
