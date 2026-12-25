import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  workspaceApi,
  type VerifiedFileReference,
} from "../../api/modules/workspace";
import type {
  SessionFilesScope,
  TurnFileManifest,
  TurnFileEntry,
} from "../../api/modules/turnFiles";
import { ReplyFiles, type References, type Find } from "./useReplyFile";
import { normalizeComparablePath } from "./internalFileLinks";
import { useTurnFilesScope } from "./TurnFilesScope";
import { turnFileTarget } from "./turnFileTarget";

// Coalesce references mounted together, including repeated names in history.
// Do not cache mutable filesystem facts across renders of different answers.
type Resolve = (file?: VerifiedFileReference) => void;
const batches = new Map<string, Map<string, Resolve[]>>();
function checkPath(scope: SessionFilesScope, path: string) {
  const key = JSON.stringify([
    scope.agentId,
    scope.sessionId,
    scope.chatId,
    scope.projectDirOverride,
  ]);
  let batch = batches.get(key);
  if (!batch) {
    batch = new Map();
    batches.set(key, batch);
    queueMicrotask(async () => {
      const pending = batches.get(key)!;
      batches.delete(key);
      const paths = [...pending.keys()];
      for (let i = 0; i < paths.length; i += 64) {
        const group = paths.slice(i, i + 64);
        const results = new Map<string, VerifiedFileReference>();
        try {
          for (const item of await workspaceApi.resolveFileReferences(
            group,
            scope,
          ))
            results.set(item.requested, item);
        } catch {
          // A failed verification must never turn into a clickable guess.
        }
        for (const name of group)
          pending.get(name)!.forEach((resolve) => resolve(results.get(name)));
      }
    });
  }
  const callbacks = batch.get(path) ?? [];
  batch.set(path, callbacks);
  return new Promise<VerifiedFileReference | undefined>((resolve) =>
    callbacks.push(resolve),
  );
}

function indexTurn(
  scope: SessionFilesScope,
  turn: TurnFileManifest | null,
): Find {
  if (!turn) return () => undefined;
  const exact = new Map<string, TurnFileEntry | null>();
  const names = new Map<string, TurnFileEntry | null>();
  for (const file of turn.files) {
    // Keep unavailable and duplicate keys as tombstones. A newer file with
    // the same name must never stand in for an unavailable historical one.
    const entry =
      file.after_available && file.status !== "deleted" ? file : null;
    exact.set(file.path, exact.has(file.path) ? null : entry);
    names.set(file.name, names.has(file.name) ? null : entry);
    // A captured project stores its original absolute directory. Resolve
    // before consulting the live filesystem, even if the project moved or
    // the file was deleted. The resulting URL still uses only archive IDs.
    if (file.root.startsWith("project:")) {
      const root = file.root.slice("project:".length).replace(/[\\/]+$/, "");
      const absolute = normalizeComparablePath(root + "/" + file.path);
      exact.set(absolute, exact.has(absolute) ? null : entry);
    }
  }
  return (path: string, bare: boolean) => {
    const file =
      bare && !path.includes("/")
        ? names.get(path)
        : exact.get(normalizeComparablePath(path));
    return file
      ? turnFileTarget({ ...scope, sessionId: turn.session_id }, turn, file)
      : file;
  };
}

// History can mount the same answer twice during initial layout. Reuse that
// single verification burst, never across answers, agents or project roots.
const recent = new Map<string, Map<string, ReturnType<typeof checkPath>>>();
function createReferences(
  scope: SessionFilesScope,
  responseId: string,
  settled: boolean,
) {
  const key = JSON.stringify([scope, responseId]);
  function check(path: string) {
    let files = recent.get(key);
    if (!files) {
      files = new Map();
      recent.set(key, files);
      setTimeout(() => recent.delete(key), 400);
    }
    const pending = files.get(path) ?? checkPath(scope, path);
    files.set(path, pending);
    return pending;
  }
  return { scope, check, settled };
}

const Publish = createContext<
  ((turn: TurnFileManifest | null) => void) | undefined
>(undefined);
export const usePublishReplyFiles = () => useContext(Publish);

/** Share the exact, filtered manifest already fetched by TurnFileSummary. */
export function ReplyFileProvider({
  children,
  settled,
  responseId,
}: {
  children: ReactNode;
  settled: boolean;
  responseId: string;
}) {
  const scope = useTurnFilesScope();
  const { agentId, sessionId, chatId, projectDirOverride } = scope ?? {};
  const refs = useMemo(
    () =>
      agentId && sessionId
        ? createReferences(
            {
              kind: "session",
              agentId,
              sessionId,
              chatId,
              projectDirOverride,
            },
            responseId,
            settled,
          )
        : undefined,
    [agentId, sessionId, chatId, projectDirOverride, responseId, settled],
  );
  const [ready, setReady] = useState<{ refs: References; find: Find }>();
  const publish = useMemo(
    () =>
      refs && settled
        ? (turn: TurnFileManifest | null) =>
            setReady({ refs, find: indexTurn(refs.scope, turn) })
        : undefined,
    [refs, settled],
  );
  const value = useMemo(
    () => refs && (ready?.refs === refs ? ready : { refs }),
    [ready, refs],
  );
  return (
    <Publish.Provider value={publish}>
      <ReplyFiles.Provider value={value}>{children}</ReplyFiles.Provider>
    </Publish.Provider>
  );
}
