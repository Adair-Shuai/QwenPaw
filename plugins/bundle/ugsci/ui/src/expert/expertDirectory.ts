import { fetchAgents, fetchAgentConfig, fetchAgentSkills } from "../core/api";
import type { ExpertData, ExpertDetail } from "../core/types";
import { fetchAgentMCPClients } from "./expertApi";
import { fetchExpertPresentation } from "./expertPresentation";

const fields: ExpertDetail[] = ["config", "skills", "presentation", "mcps"];

// The desktop host may publish its HTTP endpoint before workspace startup.
// Bound both the network read and the wait on older host transports.
async function read<T>(
  parent: AbortSignal,
  get: (signal: AbortSignal) => Promise<T>,
) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (parent.aborted) throw new DOMException("Cancelled", "AbortError");
  parent.addEventListener("abort", cancel, { once: true });
  const timer = window.setTimeout(cancel, 10_000);
  try {
    const cancelled = new Promise<never>((_, reject) => {
      controller.signal.addEventListener(
        "abort",
        () => reject(new DOMException("Cancelled", "AbortError")),
        { once: true },
      );
    });
    return await Promise.race([get(controller.signal), cancelled]);
  } finally {
    window.clearTimeout(timer);
    parent.removeEventListener("abort", cancel);
  }
}

export async function readRoster(signal: AbortSignal): Promise<ExpertData[]> {
  const agents = await read(signal, fetchAgents);
  return agents.map((agent) => ({
    agent,
    config: null,
    skills: [],
    mcps: [],
    loading: true,
  }));
}

async function readField(
  row: ExpertData,
  field: ExpertDetail,
  signal: AbortSignal,
) {
  const id = row.agent.id;
  switch (field) {
    case "config":
      row.config = await read(signal, (s) => fetchAgentConfig(id, s));
      break;
    case "skills":
      row.skills = await read(signal, (s) => fetchAgentSkills(id, s));
      break;
    case "mcps":
      row.mcps = await read(signal, (s) => fetchAgentMCPClients(id, s));
      break;
    case "presentation":
      row.presentation = await read(signal, (s) =>
        fetchExpertPresentation(id, false, s),
      );
      break;
  }
}

// Leave room for navigation and history requests on a single HTTP/1 host.
// Publish each completed card independently, keeping successful fields on retry.
export async function readExpertDetails(
  rows: ExpertData[],
  signal: AbortSignal,
  publish: (row: ExpertData) => void,
) {
  // On desktop the plugin routes can still be waiting for activation even
  // though the host can already read every workspace's saved metadata.
  const starting = rows.some(
    ({ agent }) =>
      agent.startup_status === "pending" || agent.startup_status === "starting",
  );
  const jobs: Array<() => Promise<void>> = [];
  const introductions: typeof jobs = [];
  for (const source of rows) {
    const row: ExpertData = { ...source, unavailable: [] };
    const requested = source.unavailable?.length ? source.unavailable : fields;
    const pending = new Set(requested);
    for (const field of requested) {
      const queue = starting && field === "presentation" ? introductions : jobs;
      queue.push(async () => {
        try {
          await readField(row, field, signal);
        } catch {
          row.unavailable?.push(field);
        }
        if (signal.aborted) return;
        pending.delete(field);
        if (!pending.size) {
          publish({ ...row, loading: false });
        } else if (
          starting &&
          pending.size === 1 &&
          pending.has("presentation") &&
          !row.unavailable?.length
        ) {
          publish({
            ...row,
            loading: true,
            unavailable: [],
            waitingForPresentation: true,
          });
        }
      });
    }
  }
  jobs.push(...introductions);
  let next = 0;
  async function worker() {
    while (!signal.aborted && next < jobs.length) await jobs[next++]();
  }
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, worker));
}
