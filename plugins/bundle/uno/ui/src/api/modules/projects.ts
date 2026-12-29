import { ApiError, request } from "../request";
import { isMissionId } from "./missions";

export interface Project {
  id: string;
  topic: string;
  title: string;
  goal: string;
  notes: string;
  archived: boolean;
  version: number;
  updated_at: number;
  mission_ids: string[];
}
export interface ProjectList {
  scope_revision: string;
  projects: Project[];
}
export type ProjectChanges = Partial<
  Pick<Project, "title" | "goal" | "notes" | "archived">
> & { append_note?: string };

const root = "/uno/projects";
export const isProjectId = (id: string) =>
  typeof id === "string" && /^[0-9a-f]{32}$/.test(id);

function invalid(): never {
  throw new ApiError(
    502,
    "Invalid project receipt",
    "UNO_PROJECT_INVALID_RECEIPT",
  );
}

function validText(value: string, max: number, required = false) {
  return (
    typeof value === "string" &&
    (!required || !!value.trim()) &&
    Array.from(value).length <= max
  );
}

function checked(data: ProjectList) {
  if (
    typeof data?.scope_revision !== "string" ||
    !data.scope_revision.trim() ||
    !Array.isArray(data.projects)
  )
    invalid();
  const projects = new Set<string>();
  const assigned = new Set<string>();
  for (const row of data.projects) {
    if (
      !row ||
      !isProjectId(row.id) ||
      projects.has(row.id) ||
      !validText(row.topic, 2000, true) ||
      !validText(row.title, 128, true) ||
      !validText(row.goal, 2000) ||
      !validText(row.notes, 12000) ||
      typeof row.archived !== "boolean" ||
      !Number.isSafeInteger(row.version) ||
      row.version < 0 ||
      !Number.isFinite(row.updated_at) ||
      !Array.isArray(row.mission_ids)
    )
      invalid();
    projects.add(row.id);
    for (const id of row.mission_ids) {
      if (!isMissionId(id) || assigned.has(id)) invalid();
      assigned.add(id);
    }
  }
  return data;
}

async function write(
  source: Project,
  scope_revision: string,
  action: "" | "/move",
  fields: object,
  signal: AbortSignal,
) {
  if (!isProjectId(source.id)) invalid();
  const result = await request<ProjectList>(root + "/" + source.id + action, {
    method: "POST",
    body: JSON.stringify({
      ...fields,
      version: source.version,
      scope_revision,
    }),
    signal,
    retries: 0,
  });
  return checked(result);
}

export const projectApi = {
  async list(signal: AbortSignal) {
    return checked(await request<ProjectList>(root, { signal }));
  },
  update(
    source: Project,
    scope: string,
    changes: ProjectChanges,
    signal: AbortSignal,
  ) {
    return write(source, scope, "", changes, signal);
  },
  move(
    source: Project,
    scope: string,
    mission_id: string,
    target: Project,
    signal: AbortSignal,
  ) {
    if (
      !isProjectId(target.id) ||
      target.id === source.id ||
      !source.mission_ids.includes(mission_id)
    )
      invalid();
    return write(
      source,
      scope,
      "/move",
      { mission_id, to_id: target.id, target_version: target.version },
      signal,
    );
  },
};
