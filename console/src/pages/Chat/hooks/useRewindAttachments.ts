import { useEffect, useMemo, useState } from "react";
import { buildWorkspaceScopeHeaders } from "../../../api/authHeaders";
import { getApiUrl } from "../../../api/config";
import type { QueueAttachment } from "../../../stores/messageQueueStore";

export function attachmentLabel(file: QueueAttachment, index: number) {
  const fallback = "#" + (index + 1);
  if (file.name) return file.name;
  if (file.url.startsWith("data:")) return fallback;
  return file.url.split(/[?#]/)[0].split("/").pop() || fallback;
}

function localPreview(url: string) {
  try {
    const base = new URL(getApiUrl("/files/preview/"), window.location.href);
    const file = new URL(url, window.location.href);
    // Never send credentials to a historical external URL or follow redirects.
    if (
      file.origin === base.origin &&
      /^https?:$/.test(file.protocol) &&
      file.pathname.startsWith(base.pathname)
    )
      return base.origin + file.pathname;
  } catch {
    // Non-URL attachment references have no local preview endpoint.
  }
}

export function useRewindAttachments(
  files: QueueAttachment[] | undefined,
  agentId?: string,
  chatId?: string,
) {
  const [attempt, setAttempt] = useState(0);
  const checks = useMemo(
    () =>
      (files ?? []).flatMap((file, index) => {
        const url = localPreview(file.url);
        return url ? [{ url, name: attachmentLabel(file, index) }] : [];
      }),
    [files],
  );
  const [result, setResult] = useState<{
    checks: typeof checks;
    attempt: number;
    failed?: string;
    missing?: boolean;
  }>();
  useEffect(() => {
    if (!checks.length) return;
    const owner = new AbortController();
    const headers = buildWorkspaceScopeHeaders({ agentId, chatId });
    async function verify() {
      for (const { name, url } of checks) {
        const timer = setTimeout(() => owner.abort(), 10000);
        const response = await fetch(url, {
          method: "HEAD",
          cache: "no-store",
          redirect: "error",
          headers,
          signal: owner.signal,
        }).catch(() => undefined);
        clearTimeout(timer);
        if (disposed) return;
        if (!response?.ok) {
          setResult({
            checks,
            attempt,
            failed: name,
            missing: response?.status === 404 || response?.status === 410,
          });
          return;
        }
      }
      setResult({ checks, attempt });
    }
    let disposed = false;
    void verify();
    return () => {
      disposed = true;
      owner.abort();
    };
  }, [checks, attempt, agentId, chatId]);
  const current =
    result?.checks === checks && result.attempt === attempt ? result : undefined;
  return {
    pending: checks.length > 0 && !current,
    failed: current?.failed,
    missing: current?.missing,
    retry: () => setAttempt((value) => value + 1),
  };
}
