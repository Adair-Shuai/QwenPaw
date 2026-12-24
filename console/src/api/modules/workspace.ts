import { WorkspaceSaveConflict, UploadHttpError } from "../workspaceErrors";
import { request } from "../request";
import { getApiUrl } from "../config";
import { buildAuthHeaders, buildWorkspaceScopeHeaders } from "../authHeaders";
import {
  useCodeFileCacheStore,
  type WorkspaceFileScope,
} from "../../stores/codeFileCacheStore";
import { useAgentStore } from "../../stores/agentStore";
import { useProjectDirectoryStore } from "../../stores/projectDirectoryStore";
import type {
  MdFileInfo,
  MdFileContent,
  DailyMemoryFile,
  MemorySection,
} from "../types";
import type {
  DirectoryPage,
  FileMetadata,
  WorkspaceRoot,
} from "../../features/files-workspace/types";

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function workspaceQuery(
  path: string,
  values: Record<string, string | number | undefined>,
): string {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined) query.set(key, String(value));
  });
  return `${path}?${query.toString()}`;
}

function projectHeaders(
  chatId?: string,
  projectDirOverride?: string,
): Record<string, string> {
  return buildWorkspaceScopeHeaders({ chatId, projectDirOverride });
}

function resolveFileScope(
  scopeOrAgent?: WorkspaceFileScope | string,
): WorkspaceFileScope {
  const agentId =
    typeof scopeOrAgent === "string"
      ? scopeOrAgent
      : scopeOrAgent?.agentId ?? useAgentStore.getState().selectedAgent;
  return {
    agentId,
    projectRoot:
      typeof scopeOrAgent === "object"
        ? scopeOrAgent.projectRoot
        : useProjectDirectoryStore.getState().projectDirByAgent[agentId],
  };
}

export class UploadConflictError extends Error {
  files: string[];

  constructor(files: string[]) {
    super("Upload contains conflicting filenames");
    this.name = "UploadConflictError";
    this.files = files;
  }
}

interface WorkspaceFileChunk {
  path: string;
  content: string;
  offset: number;
  limit: number;
  next_offset: number;
  eof: boolean;
  truncated: boolean;
  encoding: string;
  etag: string;
}

export interface VerifiedFileReference {
  requested: string;
  path: string;
  root: WorkspaceRoot;
  directory: boolean;
}

export const workspaceApi = {
  resolveFileReferences: (
    paths: string[],
    scope: Parameters<typeof buildWorkspaceScopeHeaders>[0],
  ) =>
    request<VerifiedFileReference[]>("/workspace/file-references", {
      method: "POST",
      headers: buildWorkspaceScopeHeaders(scope),
      body: JSON.stringify({ paths }),
    }),

  listDirectory: (
    path = "",
    cursor?: string,
    limit = 200,
    chatId?: string,
    root: WorkspaceRoot = "project",
    projectDirOverride?: string,
  ): Promise<DirectoryPage> =>
    request<DirectoryPage>(
      workspaceQuery("/workspace/tree", { path, cursor, limit, root }),
      { headers: projectHeaders(chatId, projectDirOverride) },
    ),

  getFileMetadata: (
    path: string,
    chatId?: string,
    root: WorkspaceRoot = "project",
    projectDirOverride?: string,
  ): Promise<FileMetadata> =>
    request<FileMetadata>(
      workspaceQuery("/workspace/file-metadata", { path, root }),
      { headers: projectHeaders(chatId, projectDirOverride) },
    ),

  loadFileChunk: (
    path: string,
    offset = 0,
    limit = 256 * 1024,
    chatId?: string,
    root: WorkspaceRoot = "project",
    projectDirOverride?: string,
  ): Promise<WorkspaceFileChunk> =>
    request<WorkspaceFileChunk>(
      workspaceQuery("/workspace/file-content", {
        path,
        offset,
        limit,
        root,
      }),
      { headers: projectHeaders(chatId, projectDirOverride) },
    ),

  loadFileText: async (
    path: string,
    chatId?: string,
    root: WorkspaceRoot = "project",
    projectDirOverride?: string,
  ): Promise<{ content: string; etag: string; readOnly?: boolean }> => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const chunks: string[] = [];
      let offset = 0;
      let etag = "";
      let versionChanged = false;
      let readOnly = false;
      for (;;) {
        let chunk: WorkspaceFileChunk;
        try {
          chunk = await workspaceApi.loadFileChunk(
            path,
            offset,
            256 * 1024,
            chatId,
            root,
            projectDirOverride,
          );
        } catch (error) {
          if (attempt === 0) {
            versionChanged = true;
            break;
          }
          throw error;
        }
        if (!etag) {
          etag = chunk.etag;
        } else if (chunk.etag !== etag) {
          versionChanged = true;
          break;
        }
        readOnly ||= chunk.encoding === "unknown" || chunk.offset > offset;
        chunks.push(chunk.content);
        if (chunk.eof) {
          return {
            content: chunks.join(""),
            etag,
            ...(readOnly && { readOnly }),
          };
        }
        if (chunk.next_offset <= offset) {
          throw new Error("Workspace file reader did not advance");
        }
        offset = chunk.next_offset;
      }
      if (!versionChanged || attempt === 1) {
        throw new Error("Workspace file changed while it was being read");
      }
    }
    throw new Error("Workspace file changed while it was being read");
  },

  saveFileContent: async (
    path: string,
    content: string,
    etag?: string,
    chatId?: string,
    root: WorkspaceRoot = "project",
    projectDirOverride?: string,
  ): Promise<{ path: string; size: number; etag: string }> => {
    const response = await fetch(
      getApiUrl(workspaceQuery("/workspace/file-content", { path, root })),
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...projectHeaders(chatId, projectDirOverride),
          ...(etag ? { "If-Match": etag } : {}),
        },
        body: JSON.stringify({ content }),
      },
    );
    if (!response.ok) {
      if (response.status === 409) throw new WorkspaceSaveConflict(path);
      throw new Error(`Workspace save failed: ${response.status}`);
    }
    return response.json();
  },

  getFileDownloadUrl: (path: string, root: WorkspaceRoot = "project") =>
    getApiUrl(workspaceQuery("/workspace/file-download", { path, root })),

  revealInFileManager: (
    path: string,
    chatId?: string,
    root: WorkspaceRoot = "project",
    projectDirOverride?: string,
    agentId?: string,
  ) =>
    request<{ ok: boolean }>(
      workspaceQuery("/workspace/reveal", { path, root }),
      {
        method: "POST",
        headers: buildWorkspaceScopeHeaders({
          agentId,
          chatId,
          projectDirOverride,
        }),
        body: "{}",
      },
    ),

  getHtmlFileUriUrl: (path: string, root: WorkspaceRoot = "project") =>
    getApiUrl(workspaceQuery("/workspace/html-file-uri", { path, root })),

  uploadFiles: async (
    files: File[],
    path = "",
    conflict?: "overwrite" | "skip" | "rename",
    chatId?: string,
    root: WorkspaceRoot = "project",
    projectDirOverride?: string,
    transfer?: { signal: AbortSignal; progress: (percent: number) => void },
  ): Promise<{
    files: Array<{
      name: string;
      path: string;
      size?: number;
      status: "uploaded" | "skipped";
    }>;
  }> => {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    const url = getApiUrl(
      workspaceQuery("/workspace/file-upload", { path, conflict, root }),
    );
    const headers = projectHeaders(chatId, projectDirOverride);
    const response = transfer
      ? await new Promise<Response>((resolve, reject) => {
          transfer.signal.throwIfAborted();
          const xhr = new XMLHttpRequest();
          const abort = () => xhr.abort();
          xhr.open("POST", url);
          for (const [name, value] of Object.entries(headers))
            xhr.setRequestHeader(name, value);
          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable)
              transfer.progress(Math.round((100 * e.loaded) / e.total));
          };
          xhr.onload = () =>
            resolve(new Response(xhr.responseText, { status: xhr.status }));
          xhr.onerror = () => reject(new UploadHttpError(0));
          xhr.onabort = () =>
            reject(new DOMException("Upload cancelled", "AbortError"));
          xhr.onloadend = () =>
            transfer.signal.removeEventListener("abort", abort);
          transfer.signal.addEventListener("abort", abort, { once: true });
          xhr.send(formData);
        })
      : await fetch(url, { method: "POST", headers, body: formData });
    if (response.status === 409) {
      const payload = await response.json().catch(() => null);
      if (payload?.detail?.code === "upload_conflict") {
        throw new UploadConflictError(
          Array.isArray(payload.detail.files) ? payload.detail.files : [],
        );
      }
    }
    if (!response.ok) {
      throw new UploadHttpError(response.status);
    }
    return response.json();
  },

  listFiles: () =>
    request<MdFileInfo[]>("/workspace/files").then((files) =>
      files.map((file) => ({
        ...file,
        updated_at: new Date(file.modified_time).getTime(),
      })),
    ),

  loadFile: (fileName: string, agentId?: string) =>
    request<MdFileContent>(`/workspace/files/${encodeURIComponent(fileName)}`, {
      ...(agentId ? { headers: { "X-Agent-Id": agentId } } : {}),
    }),

  saveFile: (fileName: string, content: string, agentId?: string) =>
    request<Record<string, unknown>>(
      `/workspace/files/${encodeURIComponent(fileName)}`,
      {
        ...(agentId ? { headers: { "X-Agent-Id": agentId } } : {}),
        method: "PUT",
        body: JSON.stringify({ content }),
      },
    ),

  listMemoryFiles: (section: MemorySection) =>
    request<MdFileInfo[]>(workspaceQuery("/workspace/memory", { section })),

  loadMemoryFile: (memoryPath: string, section: MemorySection) =>
    request<MdFileContent>(
      workspaceQuery(`/workspace/memory/${encodePath(memoryPath)}`, {
        section,
      }),
    ),

  saveMemoryFile: (
    memoryPath: string,
    content: string,
    section: MemorySection,
  ) =>
    request<Record<string, unknown>>(
      workspaceQuery(`/workspace/memory/${encodePath(memoryPath)}`, {
        section,
      }),
      {
        method: "PUT",
        body: JSON.stringify({ content }),
      },
    ),

  // Legacy helpers retained for persisted tabs and older callers.
  listDailyMemory: () =>
    request<MdFileInfo[]>("/workspace/memory").then((files) =>
      files.map((file) => {
        const basename = file.filename.split("/").pop() || file.filename;
        const date = basename.replace(".md", "");
        return {
          ...file,
          date,
          updated_at: new Date(file.modified_time).getTime(),
        } as DailyMemoryFile;
      }),
    ),

  loadDailyMemory: (memoryPath: string) =>
    request<MdFileContent>(`/workspace/memory/${encodePath(memoryPath)}`),

  saveDailyMemory: (memoryPath: string, content: string) =>
    request<Record<string, unknown>>(
      `/workspace/memory/${encodePath(memoryPath)}`,
      {
        method: "PUT",
        body: JSON.stringify({ content }),
      },
    ),

  // System prompt files management
  getSystemPromptFiles: () =>
    request<string[]>("/workspace/system-prompt-files"),

  setSystemPromptFiles: (files: string[]) =>
    request<string[]>("/workspace/system-prompt-files", {
      method: "PUT",
      body: JSON.stringify(files),
    }),

  // Coding Mode – full file tree (all file types)
  listCodeFiles: () =>
    request<MdFileInfo[]>("/workspace/code-files").then((files) =>
      files.map((file) => ({
        ...file,
        updated_at: new Date(file.modified_time).getTime(),
      })),
    ),

  /**
   * Load a workspace file's text content.
   *
   * Cache strategy: returns the in-memory cached content immediately when
   * present (no network). Otherwise issues a GET with `If-None-Match` from
   * the cached ETag (if any) so a hard-refresh can short-circuit to 304.
   * Cache invalidation is driven by the shared workspace watcher.
   */
  loadCodeFile: async (
    filePath: string,
    scopeOrAgent?: WorkspaceFileScope | string,
  ): Promise<{ path: string; content: string }> => {
    const scope = resolveFileScope(scopeOrAgent);
    const cache = useCodeFileCacheStore.getState();
    const cached = cache.get(scope, filePath);
    if (cached) {
      return { path: filePath, content: cached.content };
    }

    const url = getApiUrl(
      `/workspace/code-files/${filePath
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
    );
    const headers = new Headers();
    for (const [k, v] of Object.entries(buildAuthHeaders(scope.agentId))) {
      headers.set(k, v);
    }
    // The browser handles `If-None-Match` automatically from its HTTP cache;
    // we only need to populate the in-memory cache from the response.
    const response = await fetch(url, { headers });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      const err = new Error(text || `Request failed: ${response.status}`);
      (err as Error & { status?: number }).status = response.status;
      throw err;
    }

    const data = (await response.json()) as { path: string; content: string };
    const etag = response.headers.get("ETag");
    cache.set(scope, filePath, data.content, etag);
    return data;
  },

  saveCodeFile: (
    filePath: string,
    content: string,
    scopeOrAgent?: WorkspaceFileScope | string,
  ) => {
    const scope = resolveFileScope(scopeOrAgent);
    return request<{ path: string; size: number }>(
      `/workspace/code-files/${filePath
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      {
        method: "PUT",
        headers: buildAuthHeaders(scope.agentId),
        body: JSON.stringify({ content }),
      },
    ).then((result) => {
      useCodeFileCacheStore.getState().invalidate(scope, filePath);
      return result;
    });
  },

  /** Returns the URL for the SSE file-watch stream (Coding Mode). */
  getWatchUrl: (root: WorkspaceRoot = "project") =>
    `${getApiUrl("/workspace/watch")}?root=${encodeURIComponent(root)}`,

  /**
   * Returns the URL for a binary file (image, PDF, CSV) preview.
   * The browser can use this URL directly in <img>, <embed>, or fetch().
   */
  getBinaryFileUrl: (filePath: string) =>
    getApiUrl(
      `/workspace/binary-files/${filePath
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
    ),
};
