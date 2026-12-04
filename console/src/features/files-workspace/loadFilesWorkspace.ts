export const loadFilesWorkspace = () => import("./FilesWorkspace");

export function preloadFilesWorkspace() {
  void loadFilesWorkspace().catch(() => undefined);
}
