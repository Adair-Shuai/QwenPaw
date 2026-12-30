/** Called only for confirmed session creation/resolution, never navigation.
 * Keep another Agent's draft and existing destination preferences intact. */
export function migrateChatSessionPreferences(
  from: string,
  to: string,
  backend: string,
) {
  if (from === to) return;
  for (const prefix of ["approval_level-", `harness-approval-${backend}-`]) {
    const source =
      prefix === "approval_level-" &&
      from.startsWith("draft:") &&
      sessionStorage.getItem(prefix + from) !== null
        ? sessionStorage
        : localStorage;
    const value = source.getItem(prefix + from);
    if (value === null) continue;
    if (value && localStorage.getItem(prefix + to) === null)
      localStorage.setItem(prefix + to, value);
    source.removeItem(prefix + from);
  }
}
