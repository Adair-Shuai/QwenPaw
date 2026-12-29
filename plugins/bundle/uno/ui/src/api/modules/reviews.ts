import { ApiError, request } from "../request";
import type { UnoEvidence } from "./uno";

export type ReviewStatus =
  | "planned"
  | "running"
  | "completed"
  | "partial"
  | "failed";

export interface ReviewRow {
  id: string;
  topic: string;
  status: ReviewStatus;
  created_at: number;
  archived?: boolean;
}

export interface ReviewProgress extends ReviewRow {
  goal: string;
  completed: number;
  failed: number;
  total: number;
  attempts?: [number, number];
}

export function requestId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export interface ReviewMember {
  slot: number;
  agent_id: string;
  agent_name: string;
  assignment: string;
  status: Exclude<ReviewStatus, "partial">;
  attempt: number;
  code?: string | null;
  finding?: string | null;
  items: UnoEvidence[];
}

export interface Review extends ReviewRow {
  goal: string;
  scope_revision: string;
  members: ReviewMember[];
  summary: string;
}

type PlanInput = {
  topic: string;
  goal: string;
  language: "en" | "zh";
  request_id: string;
};
const root = "/uno/reviews";
export const isReviewId = (id: string) => /^[a-f0-9]{32}$/.test(id);
const states = ["planned", "running", "completed", "partial", "failed"];

function validRow(value: ReviewRow) {
  return (
    value &&
    isReviewId(value.id) &&
    typeof value.topic === "string" &&
    typeof value.created_at === "number" &&
    (value.archived === undefined || typeof value.archived === "boolean") &&
    states.includes(value.status)
  );
}

function validAttempts(attempts?: number[]) {
  return (
    Array.isArray(attempts) &&
    attempts.length === 2 &&
    attempts.every((n) => Number.isSafeInteger(n) && n >= 0)
  );
}

function validProgress(row: ReviewProgress) {
  return (
    validRow(row) &&
    typeof row.goal === "string" &&
    row.total === 2 &&
    [row.completed, row.failed].every((n) => Number.isInteger(n) && n >= 0) &&
    row.completed + row.failed <= row.total &&
    ((row.archived === undefined && row.attempts === undefined) ||
      (typeof row.archived === "boolean" && validAttempts(row.attempts)))
  );
}

function checked(review: Review, id?: string) {
  if (
    !validRow(review) ||
    (id !== undefined && review.id !== id) ||
    typeof review.scope_revision !== "string" ||
    !review.scope_revision ||
    typeof review.summary !== "string" ||
    !Array.isArray(review.members) ||
    !review.members.length ||
    !review.members.every(
      (member) =>
        member &&
        Number.isInteger(member.slot) &&
        Number.isInteger(member.attempt) &&
        member.agent_id &&
        typeof member.assignment === "string" &&
        states.includes(member.status) &&
        Array.isArray(member.items),
    )
  )
    throw new ApiError(502, "Invalid review receipt");
  return review;
}

function post(body: object, signal: AbortSignal) {
  return {
    method: "POST",
    body: JSON.stringify(body),
    signal,
    retries: 0 as const,
  };
}

export const reviewApi = {
  async board(signal: AbortSignal) {
    const data = await request<{
      scope_revision: string;
      reviews: ReviewProgress[];
    }>(root + "?all=true", { signal });
    if (
      !data?.scope_revision ||
      !Array.isArray(data.reviews) ||
      !data.reviews.every(validProgress) ||
      new Set(data.reviews.map((r) => r.id)).size !== data.reviews.length
    )
      throw new ApiError(502, "Invalid review progress");
    return data;
  },
  async archive(
    target: Review | ReviewProgress,
    archived: boolean,
    signal: AbortSignal,
  ) {
    const attempts =
      "members" in target
        ? target.members.map((m, i) => (m.slot === i + 1 ? m.attempt : -1))
        : target.attempts;
    if (
      !isReviewId(target.id) ||
      target.archived === undefined ||
      target.status === "running" ||
      !validAttempts(attempts)
    )
      throw new ApiError(409, "Invalid archive target");
    const data = await request<{
      scope_revision: string;
      review: ReviewProgress;
    }>(
      root + "/" + target.id + "/archive",
      post(
        {
          archived,
          expected_status: target.status,
          expected_attempts: attempts,
        },
        signal,
      ),
    );
    const row = data?.review;
    if (
      !data?.scope_revision ||
      !validProgress(row) ||
      row.id !== target.id ||
      row.topic !== target.topic ||
      row.goal !== target.goal ||
      row.status !== target.status ||
      row.archived !== archived ||
      !row.attempts?.every((n, i) => n === attempts?.[i])
    )
      throw new ApiError(502, "Invalid archive receipt");
    return data;
  },
  async confirmPair(ids: [string, string], signal: AbortSignal) {
    const data = await request<{ scope_revision: string; reviews: Review[] }>(
      "/uno/review-batches/confirm",
      post({ ids }, signal),
    );
    if (
      !data?.scope_revision ||
      !Array.isArray(data.reviews) ||
      data.reviews.length !== ids.length ||
      !data.reviews.every(
        (r, i) =>
          checked(r, ids[i]).scope_revision === data.scope_revision &&
          r.status !== "planned",
      )
    )
      throw new ApiError(502, "Invalid batch receipt");
    return data;
  },
  async list(signal: AbortSignal) {
    const data = await request<{
      scope_revision: string;
      reviews: ReviewRow[];
    }>(root, { signal });
    if (
      !data?.scope_revision ||
      !Array.isArray(data.reviews) ||
      !data.reviews.every(validRow)
    )
      throw new ApiError(502, "Invalid review list");
    return data;
  },
  async plan(input: PlanInput, signal: AbortSignal) {
    return checked(await request<Review>(root, post(input, signal)));
  },
  async get(id: string, signal: AbortSignal) {
    return checked(await request<Review>(root + "/" + id, { signal }), id);
  },
  async confirm(id: string, signal: AbortSignal) {
    return checked(
      await request<Review>(root + "/" + id + "/confirm", post({}, signal)),
      id,
    );
  },
  async retry(id: string, member: ReviewMember, signal: AbortSignal) {
    return checked(
      await request<Review>(
        root + "/" + id + "/members/" + member.slot + "/retry",
        post({ attempt: member.attempt }, signal),
      ),
      id,
    );
  },
};
