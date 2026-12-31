import { ApiError, request } from "../request";
import type { UnoEvidence } from "./uno";

export type MissionStatus =
  | "queued"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";
export type MissionAction =
  | "pause"
  | "resume"
  | "cancel"
  | "retry"
  | "amend"
  | "guide"
  | "keep"
  | "archive"
  | "restore";
export type MissionFormat = "docx" | "xlsx" | "pptx" | "md";
export interface StepSpec {
  instruction: string;
  kind: "research" | "write" | "synthesize" | "check" | "dispatch";
  agent_id: string;
  depends_on: number[];
}

export interface MissionStep extends StepSpec {
  assessment?: "changes_requested" | "unverified" | null;
  dispatch_id?: string;
  chat_id?: string;
  task_id?: string;
  tools?: string[];
  slot: number;
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  attempt: number;
  output: string;
  items: UnoEvidence[];
  code?: string | null;
}

export interface MissionRow {
  requires_review?: boolean;
  needs_input?: boolean;
  next_run?: number | null;
  schedule_code?: string | null;
  id: string;
  goal: string;
  status: MissionStatus;
  total: number;
  completed: number;
  failed: number;
  created_at: number;
  updated_at: number;
  version: number;
  archived: boolean;
}

interface Scope {
  scope_revision: string;
}

export interface WordCheck extends Scope {
  id: string;
  version: number;
  headings: number;
  paragraphs: number;
  tables: number;
  rows: number;
  compact: boolean;
  rebuilt: boolean;
}
export interface Checkpoint {
  local?: boolean;
  slot: number;
  decision: "finish" | "revise" | "inspect" | "ask" | null;
  added: number[];
  blocked: "input" | "budget" | "stalled" | "capacity" | null;
  guided: boolean;
}
export interface Autonomy {
  amendments?: Array<{ slot: number; original: string; instruction: string }>;
  required_phrases?: string[];
  original_steps: number;
  round_limit: number;
  delivery: number;
  checkpoints: Checkpoint[];
  kept: boolean;
}
export interface Mission extends MissionRow, Scope {
  delivery_format?: MissionFormat;
  language: "zh" | "en";
  steps: MissionStep[];
  autonomy?: Autonomy | null;
  review_model?: "matched" | "changed" | "unavailable" | null;
}
export interface MissionPlan extends Scope {
  steps: StepSpec[];
}
interface Goal {
  goal: string;
  language: Mission["language"];
}
export interface MissionInput extends Goal, MissionPlan {
  request_id: string;
  auto_rounds?: number;
  required_phrases?: string[];
  project_id?: string;
  dispatch_confirmations?: Array<{
    slot: number;
    agent_id: string;
    instruction: string;
  }>;
}

const root = "/uno/missions";
export const isMissionId = (id: string) =>
  typeof id === "string" && /^[0-9a-f]{32}$/.test(id);

function bad(): never {
  throw new ApiError(
    502,
    "Invalid mission receipt",
    "UNO_MISSION_INVALID_RECEIPT",
  );
}
function byId(id: string) {
  if (!isMissionId(id)) bad();
  return root + "/" + id;
}
function nonempty(value: string) {
  return typeof value === "string" && !!value.trim();
}
function count(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}
function validRow(row: MissionRow) {
  return (
    row &&
    isMissionId(row.id) &&
    nonempty(row.goal) &&
    [
      "queued",
      "running",
      "paused",
      "completed",
      "failed",
      "cancelled",
    ].includes(row.status) &&
    count(row.total) &&
    row.total >= 1 &&
    row.total <= 20 &&
    count(row.completed) &&
    count(row.failed) &&
    row.completed + row.failed <= row.total &&
    Number.isFinite(row.created_at) &&
    Number.isFinite(row.updated_at) &&
    count(row.version) &&
    (row.requires_review === undefined ||
      typeof row.requires_review === "boolean") &&
    (row.needs_input === undefined ||
      (typeof row.needs_input === "boolean" &&
        (!row.needs_input || row.status === "paused"))) &&
    typeof row.archived === "boolean"
  );
}
function validSpecs(steps: StepSpec[]) {
  return (
    Array.isArray(steps) &&
    steps.length > 0 &&
    steps.length <= 20 &&
    steps.every(
      (step, i) =>
        step &&
        nonempty(step.instruction) &&
        Array.from(step.instruction).length <= 800 &&
        ["research", "write", "synthesize", "check", "dispatch"].includes(
          step.kind,
        ) &&
        typeof step.agent_id === "string" &&
        (step.kind !== "dispatch" || nonempty(step.agent_id)) &&
        Array.isArray(step.depends_on) &&
        ((step.kind !== "research" && step.kind !== "dispatch") ||
          !step.depends_on.length) &&
        new Set(step.depends_on).size === step.depends_on.length &&
        step.depends_on.every((n) => count(n) && n >= 1 && n <= i),
    )
  );
}
function validDispatch(step: MissionStep) {
  const { dispatch_id = "", chat_id = "", task_id = "", tools = [] } = step;
  if (step.kind !== "dispatch")
    return (
      !dispatch_id &&
      !chat_id &&
      !task_id &&
      Array.isArray(tools) &&
      !tools.length
    );
  return (
    (dispatch_id === "" || isMissionId(dispatch_id)) &&
    typeof chat_id === "string" &&
    !/[\uD800-\uDFFF]/u.test(chat_id) &&
    ![".", ".."].includes(chat_id) &&
    typeof task_id === "string" &&
    (!chat_id || (nonempty(chat_id) && nonempty(task_id) && !!dispatch_id)) &&
    Array.isArray(tools) &&
    tools.every(nonempty) &&
    (!!chat_id || (!task_id && !tools.length)) &&
    (step.status !== "completed" ||
      step.code === "UNO_MISSION_SOURCE_CHANGED" ||
      (!!chat_id && nonempty(step.output)))
  );
}
// Dynamic steps can only be reviews or revisions by the same final expert.
// Treat malformed histories as invalid receipts, including on plan reuse.
function validAutonomy(job: Mission) {
  const flow = job.autonomy;
  if (flow == null) return !job.needs_input;
  if (
    flow.required_phrases !== undefined &&
    (!Array.isArray(flow.required_phrases) ||
      flow.required_phrases.length > 5 ||
      flow.required_phrases.some(
        (term) => !nonempty(term) || Array.from(term).length > 80,
      ))
  )
    return false;
  const { original_steps: n, round_limit: limit, delivery, checkpoints } = flow;
  if (
    !count(n) ||
    n < 1 ||
    n >= job.total ||
    !count(limit) ||
    limit < 1 ||
    limit > 9 ||
    !count(delivery) ||
    !job.steps[delivery - 1] ||
    typeof flow.kept !== "boolean" ||
    !Array.isArray(checkpoints) ||
    !checkpoints.length ||
    checkpoints.length > limit + 1
  )
    return false;
  const target = job.steps[n - 1];
  const edits = flow.amendments ?? [];
  if (
    !Array.isArray(edits) ||
    edits.length > n ||
    edits.some(
      (e) =>
        !e ||
        !count(e.slot) ||
        e.slot < 1 ||
        e.slot > n ||
        !nonempty(e.original) ||
        !nonempty(e.instruction) ||
        job.steps[e.slot - 1].instruction !== e.instruction ||
        job.steps[e.slot - 1].kind === "dispatch",
    ) ||
    new Set(edits.map((e) => e.slot)).size !== edits.length ||
    !["matched", "changed", "unavailable", null].includes(
      job.review_model ?? null,
    )
  )
    return false;
  if (
    ["research", "dispatch"].includes(target.kind) ||
    job.steps
      .slice(n)
      .some(
        (s) =>
          !["synthesize", "check"].includes(s.kind) ||
          s.agent_id !== target.agent_id ||
          !s.depends_on.length ||
          s.depends_on.some((i) => i < n && !target.depends_on.includes(i)),
      )
  )
    return false;
  let expected = n + 1;
  for (const [index, check] of checkpoints.entries()) {
    if (
      !check ||
      check.slot !== expected ||
      job.steps[expected - 1]?.kind !== "check" ||
      ![null, "finish", "revise", "inspect", "ask"].includes(check.decision) ||
      ![null, "input", "budget", "stalled", "capacity"].includes(
        check.blocked,
      ) ||
      !Array.isArray(check.added) ||
      typeof check.guided !== "boolean" ||
      (check.local !== undefined && typeof check.local !== "boolean") ||
      (check.local && check.decision !== "revise") ||
      Boolean(check.decision) !==
        (job.steps[expected - 1].status === "completed")
    )
      return false;
    if (index < checkpoints.length - 1) {
      const size = check.decision === "inspect" && !check.guided ? 3 : 2;
      if (
        check.added.length !== size ||
        check.added.some((s, i) => s !== expected + i + 1) ||
        check.guided !== !!check.blocked ||
        check.decision === "finish" ||
        !check.decision ||
        (check.decision === "ask" && !check.guided) ||
        job.steps[expected + size - 2]?.kind !== "synthesize"
      )
        return false;
      expected += size;
    } else if (check.added.length || check.guided) return false;
  }
  const last = checkpoints[checkpoints.length - 1];
  return (
    expected === job.total &&
    (checkpoints.length === 1
      ? delivery === n || target.depends_on.includes(delivery)
      : delivery === expected - 1) &&
    !!job.needs_input ===
      (!!last.blocked && !flow.kept && job.status === "paused") &&
    (!flow.kept || (!!last.blocked && job.status === "completed")) &&
    (job.status !== "completed" || flow.kept || last.decision === "finish")
  );
}
export function checked(job: Mission, id: string) {
  if (
    !validRow(job) ||
    job.id !== id ||
    !nonempty(job.scope_revision) ||
    !["zh", "en"].includes(job.language) ||
    !validSpecs(job.steps) ||
    job.steps.length !== job.total ||
    job.steps.filter((s) => s.status === "completed").length !==
      job.completed ||
    job.steps.filter((s) => s.status === "failed").length !== job.failed ||
    !validAutonomy(job) ||
    job.steps.some(
      (s, i) =>
        s.slot !== i + 1 ||
        !validDispatch(s) ||
        (s.assessment != null &&
          (s.kind !== "check" ||
            !["changes_requested", "unverified"].includes(s.assessment))) ||
        !count(s.attempt) ||
        !["pending", "running", "completed", "failed", "cancelled"].includes(
          s.status,
        ) ||
        (s.kind !== "research" && !nonempty(s.agent_id)) ||
        typeof s.output !== "string" ||
        !Array.isArray(s.items) ||
        s.items.some(
          (item) =>
            !item ||
            !nonempty(item.agent_id) ||
            !["message", "chat", "memory", "task", "approval"].includes(
              item.kind,
            ) ||
            typeof item.excerpt !== "string" ||
            (s.kind === "research" &&
              !!s.agent_id &&
              item.agent_id !== s.agent_id),
        ),
    )
  )
    bad();
  return job;
}
function post(body: object, signal: AbortSignal) {
  return {
    method: "POST",
    body: JSON.stringify(body),
    signal,
    retries: 0 as const,
  };
}

export const missionApi = {
  async checkWord(job: Mission, signal: AbortSignal) {
    if (job.delivery_format !== "docx" || job.status !== "completed") bad();
    const data = await request<WordCheck>(
      byId(job.id) + "/word-check?version=" + job.version,
      { signal },
    );
    if (
      !data ||
      data.id !== job.id ||
      data.version !== job.version ||
      data.scope_revision !== job.scope_revision ||
      ![data.headings, data.paragraphs, data.tables, data.rows].every(count) ||
      data.rows < data.tables ||
      (data.tables === 0 && data.rows !== 0) ||
      data.headings + data.paragraphs + data.tables < 1 ||
      typeof data.compact !== "boolean" ||
      typeof data.rebuilt !== "boolean"
    )
      bad();
    return data;
  },
  async list(signal: AbortSignal) {
    const data = await request<Scope & { missions: MissionRow[] }>(root, {
      signal,
    });
    if (
      !nonempty(data?.scope_revision) ||
      !Array.isArray(data.missions) ||
      !data.missions.every(validRow) ||
      new Set(data.missions.map((row) => row.id)).size !== data.missions.length
    )
      bad();
    return data;
  },
  async get(id: string, signal: AbortSignal) {
    return checked(await request<Mission>(byId(id), { signal }), id);
  },
  async plan(
    input: Goal & { smart: boolean; agent_id?: string },
    signal: AbortSignal,
  ) {
    const data = await request<MissionPlan>(root + "/plan", {
      ...post(input, signal),
      timeout: 95000,
    });
    if (
      !nonempty(data?.scope_revision) ||
      !validSpecs(data.steps) ||
      (input.agent_id && data.steps.some((s) => s.agent_id !== input.agent_id))
    )
      bad();
    return data;
  },
  async create(input: MissionInput, signal: AbortSignal) {
    return checked(
      await request<Mission>(root, post(input, signal)),
      input.request_id,
    );
  },
  async action(
    target: MissionRow,
    action: MissionAction,
    signal: AbortSignal,
    step?: number,
    guidance?: string,
  ) {
    if (
      (action === "retry" || action === "amend") &&
      (!step || !count(step) || step > target.total)
    )
      bad();
    if (
      action === "amend" &&
      (!guidance?.trim() || Array.from(guidance.trim()).length > 800)
    )
      bad();
    if ((action === "guide" || action === "keep") && !target.needs_input) bad();
    if (
      action === "guide" &&
      (!guidance?.trim() || Array.from(guidance.trim()).length > 600)
    )
      bad();
    const data = await request<Mission>(
      byId(target.id) + "/actions",
      post(
        {
          action,
          version: target.version,
          ...(action === "retry" ? { step } : {}),
          ...(action === "amend"
            ? { step, instruction: guidance?.trim() }
            : {}),
          ...(action === "guide" ? { guidance: guidance?.trim() } : {}),
        },
        signal,
      ),
    );
    return checked(data, target.id);
  },
};
