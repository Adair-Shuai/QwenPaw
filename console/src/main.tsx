import { createRoot } from "react-dom/client";
import { initializeConsoleHost } from "./features/platform-web/consoleHost";
import { consoleHost } from "./features/platform-web/context";

const INITIAL_RENDER_TIMEOUT_MS = 3000;

if (typeof window !== "undefined") {
  // Prevent the browser/WebView from navigating away (replacing the whole
  // app) when a file is dropped outside a drop zone like the chat sender.
  // The Tauri window disables native drag-drop interception so OS file
  // drags reach the page as HTML5 drag events; any drop not consumed by a
  // drop zone would otherwise open the file directly. Drop zones stop
  // propagation, so this only sees unhandled drops. Scoped to file drags
  // to keep element drag-and-drop (e.g. queue reordering) untouched.
  const isFileDrag = (e: DragEvent) =>
    !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
  window.addEventListener("dragover", (e) => {
    if (isFileDrag(e)) e.preventDefault();
  });
  window.addEventListener("drop", (e) => {
    if (isFileDrag(e)) e.preventDefault();
  });

  const originalError = console.error;
  const originalWarn = console.warn;

  console.error = function (...args: unknown[]) {
    const msg = args[0]?.toString() || "";
    if (
      msg.includes(":first-child") ||
      msg.includes("pseudo class") ||
      // antd v5 emits deprecation warnings via console.error (not
      // console.warn). These come from third-party packages
      // (@agentscope-ai/design, @agentscope-ai/chat) that we cannot
      // control, so suppress them here to keep the console clean.
      msg.includes("overlayClassName") ||
      msg.includes("overlayStyle") ||
      msg.includes("overlayInnerStyle") ||
      msg.includes("[antd: Spin] `tip` only work in nest or fullscreen pattern")
    ) {
      return;
    }
    originalError.apply(console, args as []);
  };

  console.warn = function (...args: unknown[]) {
    const msg = args[0]?.toString() || "";
    if (
      msg.includes(":first-child") ||
      msg.includes("pseudo class") ||
      msg.includes("potentially unsafe") ||
      msg.includes("Message not found for content") ||
      // antd v5 Tooltip/Popover deprecation warning from
      // @agentscope-ai/design SparkTooltip and @agentscope-ai/chat
      // UserMessageAnchors (both pass overlayClassName to antd Tooltip).
      msg.includes("overlayClassName") ||
      msg.includes("overlayStyle") ||
      msg.includes("overlayInnerStyle")
    ) {
      return;
    }
    originalWarn.apply(console, args as []);
  };
}

void initializeConsoleHost().then(async () => {
  // Start the existing backend check once the host is bound, while the
  // console bundle and translations are loading. Retries still probe afresh.
  const initialBackendInfo = import("./auth/gate").then(
    ({ resolveBackendInfo }) => resolveBackendInfo(),
  );
  void initialBackendInfo
    .then(async ({ mode, authStatus }) => {
      if (consoleHost || mode !== "standard" || authStatus.enabled) return;
      const { isExpertChatStartup } = await import(
        "./utils/expertChatModePreference"
      );
      if (!isExpertChatStartup()) return;
      const [{ useAgentStore }, { prepareExpertDirectory }] = await Promise.all(
        [
          import("./stores/agentStore"),
          import("./features/expert-chat/directoryPrefetch"),
        ],
      );
      prepareExpertDirectory(useAgentStore.getState().selectedAgent);
      await useAgentStore.getState().refreshAgents();
    })
    .catch(() => {});
  const [
    { default: App },
    { ThemeProvider },
    { default: i18n, i18nReady },
    { registerConsoleTranslations },
  ] = await Promise.all([
    import("./ConsoleApp"),
    import("./contexts/ThemeContext"),
    import("./i18n"),
    import("./consoleTranslations"),
  ]);
  await Promise.race([
    i18nReady
      .then(() => registerConsoleTranslations(i18n))
      .catch((error: unknown) =>
        console.error("Failed to initialize translations:", error),
      ),
    new Promise<void>((resolve) =>
      window.setTimeout(resolve, INITIAL_RENDER_TIMEOUT_MS),
    ),
  ]);
  createRoot(document.getElementById("root")!).render(
    <ThemeProvider>
      <App initialBackendInfo={initialBackendInfo} />
    </ThemeProvider>,
  );
});
