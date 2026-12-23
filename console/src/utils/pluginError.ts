import type { TFunction } from "i18next";

function conflictDescription(error: unknown, message: string, t: TFunction) {
  const report =
    error && typeof error === "object" && "dependencyConflict" in error
      ? error.dependencyConflict
      : undefined;
  // Older backends only supplied the gate's refusal string. Never print
  // arbitrary exception text, local paths, requirement URLs or instructions.
  const legacy =
    !report &&
    message.match(
      /^DEPENDENCY_ENVIRONMENT_AMBIGUOUS: ([\w.-]{1,128})(?:[<>=!~][<>=!~,.\w-]{0,128})?\. Candidate versions: ([\w.!+-]{1,64}(?:, [\w.!+-]{1,64}){0,7})\. Loaded provider: [\w.!+-]+\.( Recorded package files differ\.)?(?:\n|$)/,
    );
  const facts = legacy
    ? {
        name: legacy[1],
        versions: legacy[2].split(", "),
        cause: legacy[3] ? "files" : "providers",
      }
    : report;
  if (
    facts &&
    typeof facts === "object" &&
    "name" in facts &&
    "versions" in facts &&
    "cause" in facts
  ) {
    const { name, versions, cause } = facts;
    if (
      typeof name === "string" &&
      /^[a-z0-9][a-z0-9._-]{0,127}$/i.test(name) &&
      Array.isArray(versions) &&
      versions.length > 0 &&
      versions.length <= 8 &&
      versions.every(
        (v: unknown) =>
          typeof v === "string" && /^[a-z0-9][a-z0-9.!+_-]{0,63}$/i.test(v),
      ) &&
      (cause === "files" || cause === "requirements" || cause === "providers")
    ) {
      return t("pluginManager.dependencyErrors." + cause, {
        name,
        versions: versions.join(", "),
      });
    }
  }
  return t("pluginManager.dependencyErrors.ambiguous");
}

/** Explain shared dependency failures while preserving other plugin messages. */
export function pluginErrorMessage(
  error: unknown,
  fallback: string,
  t: TFunction,
): string {
  const message =
    typeof error === "string"
      ? error
      : error instanceof Error
      ? error.message
      : "";
  const declaredCode =
    error && typeof error === "object" && "code" in error ? error.code : null;
  const code =
    typeof declaredCode === "string"
      ? declaredCode
      : message.match(/\bDEPENDENCY_[A-Z_]+\b/)?.[0];
  if (!code?.startsWith("DEPENDENCY_")) return message || fallback;

  if (code === "DEPENDENCY_ENVIRONMENT_AMBIGUOUS")
    return conflictDescription(error, message, t);
  if (code === "DEPENDENCY_METADATA_INVALID")
    return t("pluginManager.dependencyErrors.invalidMetadata");

  const detail = message.startsWith(code)
    ? message
        .slice(code.length)
        .replace(/^[:\s]+/, "")
        .trim()
    : message;
  if (detail) return detail;

  return t("pluginManager.dependencyErrors.failed");
}
