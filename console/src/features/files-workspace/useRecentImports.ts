import { useState } from "react";

// One tab keeps only a short list of relative paths. Never retain File objects
// or preview contents, and never look up a receipt under a different binding.
const IMPORTS_KEY = "qwenpaw.workspace.imports.v1";
type Recent = { scope: string; path: string };

function readImports(): Recent[] {
  try {
    const values: unknown = JSON.parse(
      sessionStorage.getItem(IMPORTS_KEY) || "[]",
    );
    return Array.isArray(values)
      ? values
          .slice(0, 32)
          .filter(
            (item) =>
              typeof item?.scope === "string" &&
              typeof item.path === "string" &&
              item.path &&
              !/^(?:[a-z]:|[/\\])/i.test(item.path) &&
              !item.path.split(/[/\\]/).includes(".."),
          )
      : [];
  } catch {
    return [];
  }
}

export function useRecentImports(scope: string) {
  const [recent, setRecent] = useState(readImports);
  function record(paths: string[]) {
    if (!paths.length) return;
    const unique = new Set(paths.slice(0, 8));
    const next = [
      ...Array.from(unique, (path) => ({ scope, path })),
      ...recent.filter(
        (item) => item.scope !== scope || !unique.has(item.path),
      ),
    ].slice(0, 32);
    setRecent(next);
    try {
      sessionStorage.setItem(IMPORTS_KEY, JSON.stringify(next));
    } catch {
      // Reporting a completed upload does not depend on browser storage.
    }
  }
  return {
    paths: recent
      .filter((item) => item.scope === scope)
      .slice(0, 8)
      .map((item) => item.path),
    record,
  };
}
