// Only an opaque, expert-scoped dataset and batch may be opened by a link.
// Keep paths, prompts, project credentials and executable parameters out of URLs.
const datasetKey = /^geo-[0-9a-f]{16}$/;
const batchKey = /^[0-9a-f]{16}$/;

export function modelTarget(dataset, run) {
  if (typeof dataset !== "string" || typeof run !== "string" ||
      !datasetKey.test(dataset) || !batchKey.test(run)) return null;
  return {dataset, run};
}

export function readModelHash(hash) {
  const parts = /^#petrel-model=([^/]+)\/([^/]+)$/.exec(hash);
  return parts && modelTarget(parts[1], parts[2]);
}

export function modelAddress(location, dataset, run) {
  if (!modelTarget(dataset, run)) return "";
  return location.origin + location.pathname + "#petrel-model=" + dataset + "/" + run;
}

export function lastModel(rows, report, state) {
  const direct = report?.mode === "execute";
  const events = direct ? report.data?.steps : state.history;
  for (let i = (events?.length || 0) - 1; i >= 0; i--) {
    const receipt = events[i];
    const row = rows[receipt?.index - 1];
    if (!receipt?.ok || !row || row.op !== receipt.op || !row.op.startsWith("geology.") ||
        (!direct && !state.completed.includes(receipt.index))) continue;
    const target = modelTarget(row.params.dataset, receipt.result?.run_id);
    if (target) return target;
  }
  return null;
}
