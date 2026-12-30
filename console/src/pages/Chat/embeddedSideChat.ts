// The iframe owns its in-memory navigation, but shares the parent's
// localStorage. A link opened in its own tab must still remember its chat.
export function isEmbeddedSideChat(search = window.location.search) {
  if (
    window.parent === window ||
    new URLSearchParams(search).get("sidePanel") !== "1"
  )
    return false;
  try {
    return window.parent.location.origin === window.location.origin;
  } catch {
    return false;
  }
}
