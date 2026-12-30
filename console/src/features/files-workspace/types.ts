export type FileSource =
  | "workspace"
  | "attachment"
  | "artifact"
  | "profile"
  | "memory"
  | "daily"
  | "digest";
/**
 * Which directory a Files API path is relative to.
 *
 * `"project"` is the PRIMARY bound project directory and `"workspace"` the
 * agent's own storage root. `` `project:${absolutePath}` `` selects any other
 * directory bound to the session — the path is carried rather than an index
 * because the bound list is reorderable ("make primary"), and an index would
 * let a persisted editor tab silently start pointing at a different directory.
 */
export type WorkspaceRoot = "project" | "workspace" | `project:${string}`;
export type MemoryGraphRoot = "wiki" | "procedure" | "personal";

export type FileCitationLocation =
  | { kind: "pdf"; page?: number; text?: string }
  | { kind: "document"; text: string }
  | {
      kind: "spreadsheet";
      sheet?: string;
      column?: string;
      row?: number;
      text?: string;
    };

export interface FileTarget {
  source: FileSource;
  path: string;
  root?: WorkspaceRoot;
  /** Explicit rendering intent for formats that support both text and GenUI. */
  preferredView?: "text" | "visualization" | "browser";
  /** Latest file metadata, supplied by the native file loader. */
  size?: number;
  /** Stable URL emitted by a chat tool result for a historical artifact. */
  artifactUrl?: string;
  /** Inline or generated content that is not necessarily backed by a file. */
  artifact?: import("../../components/Workspace/types").WorkspaceArtifact;
  line?: number;
  endLine?: number;
  column?: number;
  citation?: FileCitationLocation;
}

export type WorkbenchMode =
  | "files"
  | "browser"
  | "terminal"
  | "review"
  | "side-chat"
  | "agents"
  | "genui"
  | "compute"
  | "simulation"
  | "interactions";

/** A browser visit references the native editor buffer, never a second copy. */
export interface WorkbenchBrowserFile {
  tabPath: string;
  requestId: number;
}

export interface TurnReviewTarget {
  turnId: string;
  fileId: string;
  startedAt: string;
}

export interface SideChatTarget {
  chatId: string;
  title: string;
  source: import("../../pages/Chat/answerQuotes").AnswerFilePassageSource;
}
export const SIDE_CHAT_REFERENCE_EVENT = "qwenpaw:side-chat-reference";

export type FilesDrawerState =
  | { kind: "closed" }
  | {
      kind: "preview";
      target: FileTarget;
      trigger: HTMLElement | null;
      presentation?: "floating";
    }
  | {
      kind: "workspace";
      presentation?: "floating";
      target?: FileTarget;
      mode?: WorkbenchMode;
      simulationRunId?: string;
      interactionRequestId?: string;
      reviewTarget?: TurnReviewTarget;
      sideChatTarget?: SideChatTarget;
      trigger: HTMLElement | null;
    };

export type FilesDrawerEvent =
  | {
      type: "OPEN_PREVIEW";
      presentation?: "floating";
      target: FileTarget;
      trigger: HTMLElement | null;
    }
  | {
      type: "OPEN_WORKSPACE";
      presentation?: "floating";
      target?: FileTarget;
      mode?: WorkbenchMode;
      simulationRunId?: string;
      interactionRequestId?: string;
      reviewTarget?: TurnReviewTarget;
      sideChatTarget?: SideChatTarget;
      trigger: HTMLElement | null;
    }
  | { type: "SET_PRESENTATION"; presentation?: "floating" }
  | { type: "EXPAND_WORKSPACE" }
  | { type: "COLLAPSE_TO_PREVIEW"; target?: FileTarget }
  | { type: "CLOSE" };

export interface FileMetadata {
  path: string;
  size: number;
  modified_at: string;
  preview_kind: "text" | "image" | "pdf" | "csv" | "binary";
  etag: string;
}

export interface DirectoryEntry {
  name: string;
  path: string;
  kind: "file" | "directory";
  size: number | null;
  modified_at: string;
  preview_kind: string;
}

export interface DirectoryPage {
  directory: string;
  entries: DirectoryEntry[];
  next_cursor: string | null;
  has_more: boolean;
}
