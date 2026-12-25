import { createContext, useContext, useEffect, useState } from "react";
import type { FileTarget } from "./types";
import type { VerifiedFileReference } from "../../api/modules/workspace";

export interface References {
  settled: boolean;
  check: (path: string) => Promise<VerifiedFileReference | undefined>;
}
export type Find = (
  path: string,
  bare: boolean,
) => FileTarget | null | undefined;
export const ReplyFiles = createContext<
  { refs: References; find?: Find } | undefined
>(undefined);
export function useReplyFile(
  candidate: FileTarget | null,
  directory: boolean,
  bare: boolean,
): FileTarget | null {
  const context = useContext(ReplyFiles);
  const path = candidate?.path;
  const profile = candidate?.source === "profile";
  const archived =
    !directory && !profile && path ? context?.find?.(path, bare) : undefined;
  const check =
    context?.find && archived === undefined && !profile
      ? context.refs.check
      : undefined;
  const [result, setResult] = useState<{
    check: NonNullable<typeof check>;
    file: VerifiedFileReference;
  }>();
  useEffect(() => {
    if (!check || !path || path.length > 4096) return;
    let active = true;
    void check(path).then((file) => {
      if (active && file) setResult({ check, file });
    });
    return () => {
      active = false;
    };
  }, [check, path]);
  if (!candidate || !context) return candidate;
  // Profile settings are scoped to the agent, independent of turn archives.
  if (profile) return context.refs.settled ? candidate : null;
  if (!context.find) return null;
  if (archived !== undefined) return archived && { ...candidate, ...archived };
  if (
    !result ||
    result.check !== check ||
    result.file.requested !== path ||
    result.file.directory !== directory
  )
    return null;
  // A verified absolute path may also identify a version in this turn.
  const version =
    !directory && result.file.path !== path
      ? context.find(result.file.path, false)
      : undefined;
  if (version === null) return null;
  if (version && version.root === result.file.root)
    return { ...candidate, ...version };
  return { ...candidate, path: result.file.path, root: result.file.root };
}
