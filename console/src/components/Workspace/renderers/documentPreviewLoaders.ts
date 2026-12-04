function shareImport<T>(factory: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  return () => {
    pending ??= factory().catch((error: unknown) => {
      pending = undefined;
      throw error;
    });
    return pending;
  };
}

export const documentPreviewLoaders = {
  markdown: shareImport(() => import("./MarkdownRenderer")),
  html: shareImport(() => import("./HtmlRenderer")),
};

export function documentPreviewKind(extension: string) {
  if (["md", "mdx", "markdown"].includes(extension)) return "markdown";
  if (["html", "htm"].includes(extension)) return "html";
  return undefined;
}

export function preloadDocumentPreview(path?: string, preferredView?: string) {
  if (!path || preferredView === "text") return;
  const kind = documentPreviewKind(path.split(".").pop()?.toLowerCase() ?? "");
  if (kind) void documentPreviewLoaders[kind]().catch(() => undefined);
}
