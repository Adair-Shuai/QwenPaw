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
    states.includes(value.status)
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
