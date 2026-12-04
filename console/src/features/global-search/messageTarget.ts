export function findSearchMessage(root: HTMLElement, messageId: string) {
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      "[data-global-search-message], [data-role][id]",
    ),
  ).find((node) => (node.dataset.globalSearchMessage || node.id) === messageId);
}
