import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { Alert, Button, Modal } from "antd";
import { ArrowUpRight, ListChecks, Network } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  useCodingTabsStore,
  useTabsForScope,
  useDiffsForScope,
  useActiveTabPathForScope,
} from "../../stores/codingTabsStore";
import {
  selectTasksForSession,
  useBackgroundTasksStore,
} from "../../stores/backgroundTasksStore";
import { useTerminalSurfaceStore } from "../../stores/terminalSurfaceStore";
import BackgroundTaskPanel from "../../pages/Chat/components/BackgroundTaskPanel";
import { listenForProjectDirectoryChanges } from "../project-directory/projectDirectoryChangeEvent";
import { isProjectRoot } from "./directorySources";
import { interactionApi } from "../user-input/api";
import { useInteractionRuntime } from "../user-input/runtime";
import type { InteractionRequest } from "../user-input/types";
import {
  filesWorkspaceScopeKey,
  type FilesWorkspaceScope,
} from "./filesWorkspaceScope";
import { fileTabPath, fileTabTarget } from "./fileIdentity";
import type { FilesDrawerState, FileTarget, WorkbenchMode } from "./types";
import type { FilesWorkspaceController } from "./FilesWorkspace";
import {
  WorkbenchContentPanel,
  WorkbenchNavigation,
} from "./WorkbenchExtensions";
import WorkbenchFileActions from "./WorkbenchFileActions";
import WorkbenchTabBar from "./WorkbenchTabBar";
import WorkbenchStartPage from "./WorkbenchStartPage";
import type { WorkbenchBrowserStartContent } from "./WorkbenchPanels";
import {
  EMPTY_WORKBENCH,
  useWorkbenchTabsStore,
  type WorkbenchTab,
  type BrowserSession,
} from "./workbenchTabsStore";
import styles from "./WorkbenchTabs.module.less";
import workspaceStyles from "./FilesWorkspace.module.less";
import { loadFilesWorkspace } from "./loadFilesWorkspace";

const MemoryGraphView = lazy(() => import("./MemoryGraphView"));
const FilesWorkspace = lazy(loadFilesWorkspace);
const fileId = (path: string) => `file:${path}`;
const basename = (path: string) =>
  path.replace(/\\/g, "/").split("/").pop() || path;
const EMPTY_BROWSER: BrowserSession = { pages: [], index: -1, input: "" };

function dropEdgeAt(
  element: HTMLElement,
  clientX: number,
  clientY: number,
  verticalSplitOnly: boolean,
) {
  const rect = element.getBoundingClientRect();
  const x = (clientX - rect.left) / rect.width;
  const y = (clientY - rect.top) / rect.height;
  if (y < 0.2) return "top";
  if (y > 0.8) return "bottom";
  if (!verticalSplitOnly && x < 0.25) return "left";
  if (!verticalSplitOnly && x > 0.75) return "right";
  return "center";
}

function ToolTab({
  tab,
  active,
  scope,
  runtimeSessionId,
  onOpenFiles,
  onClose,
  onRequestsChange,
  browserStartContent,
  browserFileAction,
}: {
  tab: WorkbenchTab;
  active: boolean;
  scope: Extract<FilesWorkspaceScope, { kind: "session" }>;
  runtimeSessionId?: string;
  onOpenFiles: () => void;
  onClose: () => void;
  onRequestsChange: (requests: InteractionRequest[]) => void;
  browserStartContent: WorkbenchBrowserStartContent;
  browserFileAction?: ReactNode;
}) {
  const scopeKey = filesWorkspaceScopeKey(scope);
  const browserChanged = useCallback(
    (browser: BrowserSession) => {
      const page = browser.pages[browser.index];
      const title =
        page?.kind === "url" ? new URL(page.url).hostname : tab.title;
      useWorkbenchTabsStore
        .getState()
        .update(scopeKey, tab.id, { browser, title });
    },
    [scopeKey, tab.id, tab.title],
  );
  const clearTarget = useCallback(() => {
    useWorkbenchTabsStore
      .getState()
      .update(scopeKey, tab.id, { target: undefined, title: "GenUI" });
  }, [scopeKey, tab.id]);
  const reviewChanged = useCallback(
    (reviewState: { offset: number; turnId: string }) => {
      useWorkbenchTabsStore
        .getState()
        .update(scopeKey, tab.id, { reviewState });
    },
    [scopeKey, tab.id],
  );
  if (tab.kind === "files" || tab.kind === "graph") return null;
  if (tab.taskId)
    return active ? (
      <BackgroundTaskPanel
        sessionId={runtimeSessionId ?? scope.sessionId}
        selectedTaskId={tab.taskId}
        defaultCollapsed={false}
        listMaxHeight="none"
        showFinished
      />
    ) : null;
  return (
    <WorkbenchContentPanel
      key={tab.browserRevision ?? 0}
      mode={tab.kind}
      terminalTarget={tab.terminalTarget}
      reviewState={tab.reviewState}
      reviewTarget={tab.reviewTarget}
      sideChatTarget={tab.sideChatTarget}
      onReviewStateChange={reviewChanged}
      active={active}
      scope={scope}
      runtimeSessionId={runtimeSessionId}
      simulationRunId={tab.runId}
      interactionRequestId={tab.requestId}
      target={tab.target}
      browserStartContent={browserStartContent}
      browserFileAction={browserFileAction}
      browserSession={tab.browser ?? EMPTY_BROWSER}
      onBrowserSessionChange={browserChanged}
      onRequestsChange={onRequestsChange}
      onClearTarget={clearTarget}
      onOpenFiles={onOpenFiles}
      onClose={onClose}
    />
  );
}

// Commit the tab bar and navigation first. Mounting editors and measuring
// split panels can then yield to a click that closes or switches the drawer.
function WorkbenchPaneGroup(props: ComponentProps<typeof Group>) {
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    startTransition(() => setReady(true));
  }, []);
  return ready ? (
    <Group {...props} />
  ) : (
    <div className={workspaceStyles.empty} role="status">
      {t("common.loading")}
    </div>
  );
}

export default function WorkbenchContent({
  state,
  scope,
  runtimeSessionId,
  onLastFileClosed,
  onToggleFilePresentation,
  onBackToPreview,
  panelActions,
  footerActions,
  onActiveTargetChange,
  onBrowseMemoryTag,
}: {
  state: Exclude<FilesDrawerState, { kind: "closed" }>;
  scope: Extract<FilesWorkspaceScope, { kind: "session" }>;
  runtimeSessionId?: string;
  onLastFileClosed?: () => void;
  onToggleFilePresentation: () => void;
  onBackToPreview?: () => void;
  panelActions: ReactNode;
  footerActions: ReactNode;
  onActiveTargetChange: (target: FileTarget | undefined) => void;
  onBrowseMemoryTag: () => void;
}) {
  const { t } = useTranslation();
  const scopeKey = filesWorkspaceScopeKey(scope);
  const idPrefix = `workbench-${encodeURIComponent(scopeKey)}`;
  const model = useWorkbenchTabsStore(
    (store) => store.scopes[scopeKey] ?? EMPTY_WORKBENCH,
  );
  const nativeTabs = useTabsForScope(scopeKey);
  const nativeDiffs = useDiffsForScope(scopeKey);
  const nativeActive = useActiveTabPathForScope(scopeKey);
  const activeTab = model.tabs.find((tab) => tab.id === model.activeId);
  const browserPage = activeTab?.browser?.pages[activeTab.browser.index];
  const toolbarPath =
    activeTab?.kind === "files"
      ? activeTab.filePath
      : activeTab?.kind === "browser" && browserPage?.kind === "file"
      ? browserPage.tabPath
      : undefined;
  const toolbarFile = nativeTabs.find((tab) => tab.path === toolbarPath);
  const secondaryTab = model.tabs.find(
    (tab) => tab.id === model.secondaryId && tab.id !== model.activeId,
  );
  const [secondaryHost, setSecondaryHost] = useState<HTMLDivElement | null>(
    null,
  );
  const [dragging, setDragging] = useState(false);
  const [dropEdge, setDropEdge] = useState("center");
  const panesRef = useRef<HTMLDivElement>(null);
  const [verticalSplitOnly, setVerticalSplitOnly] = useState(false);
  const visibleDropEdge =
    verticalSplitOnly && (dropEdge === "left" || dropEdge === "right")
      ? "center"
      : dropEdge;
  useLayoutEffect(() => {
    const host = panesRef.current;
    if (!host) return;
    const measure = () =>
      setVerticalSplitOnly(host.clientWidth > 0 && host.clientWidth < 900);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  const activeRef = useRef(activeTab);
  activeRef.current = activeTab;
  const controller = useRef<FilesWorkspaceController | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [browsing, setBrowsing] = useState(false);
  const [requestedFile, setRequestedFile] = useState<FileTarget | undefined>(
    state.target?.preferredView === "visualization" ? undefined : state.target,
  );
  const browsingRef = useRef(browsing);
  browsingRef.current = browsing;
  const fileStartTab = useRef<string>();
  const [requests, setRequests] = useState<InteractionRequest[]>([]);
  const [closing, setClosing] = useState<WorkbenchTab[]>([]);
  const [saving, setSaving] = useState(false);
  const [closeError, setCloseError] = useState("");
  const closingRef = useRef(false);
  const allTasks = useBackgroundTasksStore((store) => store.tasks);
  const tasks = useMemo(
    () =>
      selectTasksForSession(
        allTasks,
        runtimeSessionId ?? scope.sessionId,
      ).filter((task) => task.status === "running"),
    [allTasks, runtimeSessionId, scope.sessionId],
  );
  const pending = requests.filter((request) => request.status === "pending");
  const runtime = useInteractionRuntime();

  const nativeReferences = useMemo(
    () =>
      nativeTabs.map(
        (tab): WorkbenchTab => ({
          id: fileId(tab.path),
          kind: "files",
          filePath: tab.path,
          title: basename(tab.displayPath ?? tab.path),
          target: fileTabTarget(tab),
        }),
      ),
    [nativeTabs],
  );
  useLayoutEffect(() => {
    useWorkbenchTabsStore
      .getState()
      .syncFiles(scopeKey, nativeReferences, nativeActive);
  }, [scopeKey, nativeReferences, nativeActive]);

  useEffect(
    () =>
      listenForProjectDirectoryChanges((changedScopeKey, options) => {
        if (changedScopeKey !== scopeKey || options.preserveTabs) return;
        useWorkbenchTabsStore.getState().clearProjectTabs(scopeKey);
        setRequestedFile((target) =>
          target?.source === "workspace" && isProjectRoot(target.root)
            ? undefined
            : target,
        );
      }),
    [scopeKey],
  );

  const select = useCallback(
    (tab: WorkbenchTab) => {
      fileStartTab.current = undefined;
      if (tab.kind === "terminal")
        useTerminalSurfaceStore.getState().setSessionOpen(scopeKey, false);
      useWorkbenchTabsStore.getState().select(scopeKey, tab.id);
      setBrowsing(false);
      if (tab.kind === "files" && tab.filePath)
        controller.current?.select(tab.filePath);
      if (tab.kind === "graph")
        controller.current?.showGraph(tab.graphRoot ?? null);
    },
    [scopeKey],
  );
  const openFiles = useCallback(
    (startTabId?: string) => {
      fileStartTab.current = startTabId;
      const store = useWorkbenchTabsStore.getState();
      const files =
        store.scopes[scopeKey]?.tabs.filter(
          (tab) => tab.kind === "files" || tab.kind === "graph",
        ) ?? [];
      const file =
        files.find(
          (tab) =>
            tab.filePath ===
            useCodingTabsStore.getState().activeTabByAgent[scopeKey],
        ) ?? files[files.length - 1];
      if (file) {
        if (startTabId && store.replaceStartTab(scopeKey, startTabId, file)) {
          fileStartTab.current = undefined;
          setBrowsing(false);
          if (file.filePath) controller.current?.select(file.filePath);
          if (file.kind === "graph")
            controller.current?.showGraph(file.graphRoot ?? null);
        } else select(file);
      } else setBrowsing(true);
      controller.current?.showFiles();
    },
    [scopeKey, select],
  );
  const openTool = useCallback(
    (
      kind: WorkbenchMode,
      fresh = false,
      details: Partial<WorkbenchTab> = {},
      startTabId?: string,
    ) => {
      fileStartTab.current = undefined;
      if (kind === "terminal")
        useTerminalSurfaceStore.getState().setSessionOpen(scopeKey, false);
      if (kind === "files") {
        openFiles(startTabId);
        return;
      }
      const store = useWorkbenchTabsStore.getState();
      const open = (tab: WorkbenchTab) => {
        if (!startTabId || !store.replaceStartTab(scopeKey, startTabId, tab))
          store.open(scopeKey, tab);
        setBrowsing(false);
      };
      const existing = store.scopes[scopeKey]?.tabs.find(
        (tab) => tab.kind === kind && !tab.reviewTarget,
      );
      if (kind === "interactions" && details.requestId) {
        const matching = store.scopes[scopeKey]?.tabs.find(
          (tab) => tab.kind === kind && tab.requestId === details.requestId,
        );
        if (matching) {
          open(matching);
          return;
        }
        const inbox = store.scopes[scopeKey]?.tabs.find(
          (tab) => tab.kind === kind && !tab.requestId,
        );
        if (inbox) {
          open({
            ...inbox,
            ...details,
            title: details.title ?? inbox.title,
          });
          return;
        }
      }
      if (
        !fresh &&
        !details.requestId &&
        !details.runId &&
        !details.target &&
        !details.taskId &&
        !details.reviewTarget &&
        !details.sideChatTarget &&
        existing
      ) {
        open(existing);
        return;
      }
      const identity =
        details.requestId ??
        details.runId ??
        details.taskId ??
        details.sideChatTarget?.chatId ??
        (details.reviewTarget
          ? `turn:${details.reviewTarget.turnId}`
          : undefined) ??
        (details.target ? fileTabPath(details.target) : "default");
      const id =
        kind === "browser"
          ? `browser:${crypto.randomUUID()}`
          : `${kind}:${identity}`;
      const title =
        details.title ??
        (details.reviewTarget
          ? `${t("workbench.activity.review")} · ${new Date(
              details.reviewTarget.startedAt,
            ).toLocaleString()}`
          : details.target
          ? basename(details.target.path)
          : details.runId
          ? `${t(`workbench.activity.${kind}`)} · ${details.runId}`
          : t(
              kind === "browser"
                ? "workbench.tabs.newTab"
                : `workbench.activity.${kind}`,
            ));
      open({
        id,
        kind,
        title,
        ...details,
        ...(kind === "browser" ? { browser: EMPTY_BROWSER } : {}),
      });
    },
    [scopeKey, openFiles, t],
  );

  const lastNavigation = useRef<typeof state>();
  // Only explicit navigation changes focus. Hydration and background updates do not.
  useLayoutEffect(() => {
    const previous = lastNavigation.current;
    if (previous === state) return;
    lastNavigation.current = state;
    if (
      previous &&
      previous.presentation !== state.presentation &&
      previous.kind === state.kind &&
      previous.target === state.target &&
      previous.trigger === state.trigger &&
      (state.kind === "preview" ||
        (previous.kind === "workspace" &&
          previous.mode === state.mode &&
          previous.simulationRunId === state.simulationRunId &&
          previous.interactionRequestId === state.interactionRequestId &&
          previous.reviewTarget === state.reviewTarget &&
          previous.sideChatTarget === state.sideChatTarget))
    ) {
      return;
    }
    fileStartTab.current = undefined;
    setRequestedFile(
      state.target?.preferredView === "visualization"
        ? undefined
        : state.target,
    );
    if (state.kind === "workspace" && state.mode && state.mode !== "files") {
      openTool(state.mode, false, {
        requestId: state.interactionRequestId,
        runId: state.simulationRunId,
        reviewTarget: state.reviewTarget,
        sideChatTarget: state.sideChatTarget,
        ...(state.sideChatTarget ? { title: state.sideChatTarget.title } : {}),
      });
    } else if (state.target?.preferredView === "visualization") {
      openTool("genui", false, { target: state.target });
    } else if (
      state.target ||
      (state.kind === "workspace" && state.mode === "files")
    ) {
      openFiles();
    }
  }, [state, openFiles, openTool]);

  const fileActivated = useCallback(
    (path: string) => {
      if (closingRef.current) return;
      const tab = useCodingTabsStore
        .getState()
        .tabsByAgent[scopeKey]?.find((item) => item.path === path);
      if (!tab) return;
      const reference: WorkbenchTab = {
        id: fileId(path),
        kind: "files",
        filePath: path,
        title: basename(tab.displayPath ?? path),
        target: fileTabTarget(tab),
      };
      const startTabId = fileStartTab.current;
      fileStartTab.current = undefined;
      if (
        startTabId &&
        useWorkbenchTabsStore
          .getState()
          .replaceStartTab(scopeKey, startTabId, reference)
      ) {
        setBrowsing(false);
        return;
      }
      const current = activeRef.current;
      const focus =
        browsingRef.current ||
        !current ||
        current.kind === "files" ||
        current.kind === "graph";
      useWorkbenchTabsStore.getState().open(scopeKey, reference, focus);
      if (focus) setBrowsing(false);
    },
    [scopeKey],
  );
  const controllerReady = useCallback(
    (value: FilesWorkspaceController | null) => {
      controller.current = value;
      const tab = activeRef.current;
      if (
        value &&
        tab?.kind === "files" &&
        tab.filePath &&
        useCodingTabsStore.getState().activeTabByAgent[scopeKey] !==
          tab.filePath
      )
        value.select(tab.filePath);
      if (value && tab?.kind === "graph")
        value.showGraph(tab.graphRoot ?? null);
    },
    [scopeKey],
  );
  const openBrowserFile = useCallback(
    (path: string) => {
      const file = useCodingTabsStore
        .getState()
        .tabsByAgent[scopeKey]?.find((tab) => tab.path === path);
      const current = activeRef.current;
      useWorkbenchTabsStore.getState().open(
        scopeKey,
        {
          id: `browser:file:${path}`,
          kind: "browser",
          title: basename(file?.displayPath ?? path),
          browser: {
            pages: [{ kind: "file", tabPath: path }],
            index: 0,
            input: file?.displayPath ?? path,
          },
        },
        !current ||
          current.kind === "files" ||
          current.kind === "browser" ||
          browsingRef.current,
      );
    },
    [scopeKey],
  );
  useEffect(() => {
    if (!activeTab) return;
    if (
      activeTab.kind === "files" &&
      activeTab.filePath &&
      nativeActive !== activeTab.filePath
    )
      controller.current?.select(activeTab.filePath);
  }, [activeTab, nativeActive]);

  useEffect(() => {
    const store = useWorkbenchTabsStore.getState();
    for (const tab of store.scopes[scopeKey]?.tabs ?? []) {
      const request = requests.find((item) => item.id === tab.requestId);
      if (tab.kind === "interactions" && request && request.title !== tab.title)
        store.update(scopeKey, tab.id, { title: request.title });
    }
  }, [requests, scopeKey]);

  const interactionActive = activeTab?.kind === "interactions" && !browsing;
  useEffect(() => {
    if (!runtimeSessionId || !runtime?.InteractionForm || interactionActive)
      return;
    const abort = new AbortController();
    let loading = false;
    const refresh = async () => {
      if (loading) return;
      loading = true;
      try {
        const response = await interactionApi.list(
          { agentId: scope.agentId, sessionId: runtimeSessionId },
          abort.signal,
        );
        if (!abort.signal.aborted)
          setRequests(
            response.requests.filter(
              (item) =>
                item.agent_id === scope.agentId &&
                item.session_id === runtimeSessionId,
            ),
          );
      } catch {
        /* The panel displays actionable API errors when opened. */
      } finally {
        loading = false;
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 10000);
    return () => {
      abort.abort();
      window.clearInterval(timer);
    };
  }, [
    scope.agentId,
    runtimeSessionId,
    runtime?.InteractionForm,
    interactionActive,
  ]);
  useEffect(() => {
    setRequests([]);
  }, [scope.agentId, runtimeSessionId]);

  const finishClose = (tabs: WorkbenchTab[]) => {
    fileStartTab.current = undefined;
    closingRef.current = true;
    for (const tab of tabs) {
      if (tab.kind === "files" && tab.filePath) {
        if (controller.current) controller.current.close(tab.filePath);
        else {
          const native = useCodingTabsStore.getState();
          native.closeTab(scopeKey, tab.filePath);
          if (native.activeTabByAgent[scopeKey] === tab.filePath)
            native.setActiveTab(
              scopeKey,
              useCodingTabsStore.getState().tabsByAgent[scopeKey]?.[0]?.path ??
                "",
            );
        }
      }
      if (tab.kind === "graph" && tab.id === activeRef.current?.id)
        controller.current?.showGraph(null);
    }
    const native = useCodingTabsStore.getState();
    const remaining = native.tabsByAgent[scopeKey] ?? [];
    if (
      native.activeTabByAgent[scopeKey] &&
      !remaining.some((tab) => tab.path === native.activeTabByAgent[scopeKey])
    )
      native.setActiveTab(scopeKey, remaining[0]?.path ?? "");
    useWorkbenchTabsStore.getState().close(
      scopeKey,
      tabs.map((tab) => tab.id),
    );
    closingRef.current = false;
    setRequestedFile(undefined);
    setBrowsing(false);
    setClosing([]);
    setCloseError("");
    // A save can finish after another tab has opened. Check both live stores.
    if (
      remaining.length === 0 &&
      useWorkbenchTabsStore.getState().scopes[scopeKey]?.tabs.length === 0 &&
      tabs.some((tab) => tab.kind === "files" || tab.target)
    ) {
      onLastFileClosed?.();
    }
  };
  const requestClose = (tabs: WorkbenchTab[]) => {
    const live = useCodingTabsStore.getState().tabsByAgent[scopeKey] ?? [];
    if (
      tabs.some((tab) =>
        live.some((file) => file.path === tab.filePath && file.dirty),
      )
    ) {
      setClosing(tabs);
      setCloseError("");
    } else finishClose(tabs);
  };
  const saveAndClose = async () => {
    if (saving) return;
    setSaving(true);
    setCloseError("");
    try {
      for (const tab of closing) {
        const file = useCodingTabsStore
          .getState()
          .tabsByAgent[scopeKey]?.find((item) => item.path === tab.filePath);
        if (file?.dirty) {
          if (!controller.current) throw new Error(t("files.loadFailed"));
          await controller.current.save(file.path);
        }
      }
      if (!alive.current) return;
      if (
        closing.some(
          (tab) =>
            useCodingTabsStore
              .getState()
              .tabsByAgent[scopeKey]?.some(
                (file) => file.path === tab.filePath && file.dirty,
              ),
        )
      )
        throw new Error(
          t(
            "workbench.tabs.changedDuringSave",
            "内容已变化，请检查后再次关闭。",
          ),
        );
      finishClose(closing);
    } catch (error) {
      if (alive.current)
        setCloseError(error instanceof Error ? error.message : String(error));
    } finally {
      if (alive.current) setSaving(false);
    }
  };
  const reopen = (tab: WorkbenchTab, startTabId?: string) => {
    fileStartTab.current = undefined;
    if (tab.kind === "files" && tab.target) {
      fileStartTab.current = startTabId;
      setBrowsing(true);
      setRequestedFile({ ...tab.target });
    } else {
      const store = useWorkbenchTabsStore.getState();
      if (startTabId && store.replaceStartTab(scopeKey, startTabId, tab)) {
        if (tab.kind === "terminal")
          useTerminalSurfaceStore.getState().setSessionOpen(scopeKey, false);
        setBrowsing(false);
      } else {
        store.open(scopeKey, tab);
        select(tab);
      }
    }
  };
  const hasBackground = pending.length + tasks.length > 0;
  const background = (startTabId?: string) =>
    hasBackground ? (
      <div className={styles.emptyRows}>
        {pending.map((request) => (
          <button
            type="button"
            key={request.id}
            className={styles.emptyRow}
            onClick={() =>
              openTool(
                "interactions",
                false,
                {
                  requestId: request.id,
                  title: request.title,
                },
                startTabId,
              )
            }
          >
            <ListChecks size={17} />
            <span>
              <strong>{request.title}</strong>
              <small>{t("workbench.empty.pending", "待填写")}</small>
            </span>
            <ArrowUpRight size={15} />
          </button>
        ))}
        {tasks.map((task) => (
          <button
            type="button"
            key={task.toolCallId}
            className={styles.emptyRow}
            onClick={() =>
              openTool(
                "agents",
                false,
                {
                  taskId: task.toolCallId,
                  title: task.taskSummary || task.toolName,
                },
                startTabId,
              )
            }
          >
            <Network size={17} />
            <span>
              <strong>{task.taskSummary || task.toolName}</strong>
              <small>{t("workbench.empty.running", "运行中")}</small>
            </span>
            <ArrowUpRight size={15} />
          </button>
        ))}
      </div>
    ) : undefined;
  const launch = (kind: WorkbenchMode) => openTool(kind, kind === "browser");
  const startContent = (startTabId: string) => (focusAddress: () => void) => (
    <WorkbenchStartPage
      recent={model.recent}
      onOpen={(kind) =>
        kind === "browser"
          ? focusAddress()
          : openTool(kind, false, {}, startTabId)
      }
      onReopen={(tab) => reopen(tab, startTabId)}
      background={background(startTabId)}
    />
  );
  const empty = (
    <WorkbenchStartPage
      empty
      recent={model.recent}
      onOpen={launch}
      onReopen={reopen}
      background={background()}
    />
  );
  const filesVisible =
    browsing || activeTab?.kind === "files" || activeTab?.kind === "graph";

  const fileAction = (action: "open" | "more") =>
    toolbarFile && (
      <WorkbenchFileActions
        action={action}
        file={toolbarFile}
        scope={scope}
        runtimeSessionId={runtimeSessionId}
        floating={state.presentation === "floating"}
        onTogglePresentation={onToggleFilePresentation}
        onBackToPreview={onBackToPreview}
      />
    );

  const secondaryPane = secondaryTab ? (
    <Panel key="secondary" id="secondary" minSize="20%" defaultSize="50%">
      <div
        className={styles.secondaryPane}
        id={`${idPrefix}-secondary`}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-${encodeURIComponent(
          secondaryTab.id,
        )}`}
      >
        <div className={styles.paneHeading}>
          {secondaryTab.title}
          <button
            type="button"
            aria-label={t("workbench.split.merge")}
            onClick={() => useWorkbenchTabsStore.getState().merge(scopeKey)}
          >
            ×
          </button>
        </div>
        {secondaryTab.kind === "files" ? (
          <div className={styles.portalHost} ref={setSecondaryHost} />
        ) : secondaryTab.kind === "graph" ? (
          <Suspense fallback={<div>{t("common.loading")}</div>}>
            <MemoryGraphView
              agentId={scope.agentId}
              root={secondaryTab.graphRoot ?? "wiki"}
              onOpenFile={(source, path) => {
                setRequestedFile({ source, path });
                setBrowsing(true);
              }}
            />
          </Suspense>
        ) : (
          <ToolTab
            tab={secondaryTab}
            active
            scope={scope}
            runtimeSessionId={runtimeSessionId}
            onOpenFiles={openFiles}
            onClose={() => requestClose([secondaryTab])}
            onRequestsChange={setRequests}
            browserStartContent={startContent(secondaryTab.id)}
          />
        )}
      </div>
    </Panel>
  ) : null;

  return (
    <>
      <WorkbenchTabBar
        idPrefix={idPrefix}
        tabs={model.tabs}
        activeId={browsing ? "" : model.activeId}
        changedPaths={new Set(Object.keys(nativeDiffs))}
        dirtyPaths={
          new Set(nativeTabs.filter((tab) => tab.dirty).map((tab) => tab.path))
        }
        onSelect={select}
        onClose={(tab) => requestClose([tab])}
        onCloseOthers={(tab) =>
          requestClose(model.tabs.filter((item) => item.id !== tab.id))
        }
        onCloseAll={() => requestClose(model.tabs)}
        secondaryId={secondaryTab?.id}
        onDragging={(active) => {
          setDropEdge("center");
          setDragging(active);
        }}
        verticalSplitOnly={verticalSplitOnly}
        onSplit={(tab, axis) =>
          useWorkbenchTabsStore.getState().split(scopeKey, tab.id, axis)
        }
        onMerge={() => useWorkbenchTabsStore.getState().merge(scopeKey)}
        onNew={() => openTool("browser", true)}
        indicators={{ interactions: pending.length, agents: tasks.length }}
        recent={model.recent}
        onReopen={(tab) => reopen(tab)}
        actions={
          <>
            {fileAction("more")}
            {panelActions && (
              <div className={styles.panelActions}>{panelActions}</div>
            )}
          </>
        }
      />
      <div className={workspaceStyles.workspace}>
        <WorkbenchNavigation
          mode={
            browsing
              ? "files"
              : activeTab?.kind === "graph"
              ? "files"
              : activeTab?.kind
          }
          onSelect={(kind) => openTool(kind)}
          indicators={{ interactions: pending.length, agents: tasks.length }}
        />
        <div className={styles.panes} ref={panesRef}>
          {dragging && (
            <div
              className={styles.dropTarget}
              data-edge={visibleDropEdge}
              onDragOver={(event) => {
                event.preventDefault();
                setDropEdge(
                  dropEdgeAt(
                    event.currentTarget,
                    event.clientX,
                    event.clientY,
                    verticalSplitOnly,
                  ),
                );
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                try {
                  const data = JSON.parse(
                    event.dataTransfer.getData(
                      "application/x-qwenpaw-workbench-tab",
                    ),
                  );
                  const tab = model.tabs.find((item) => item.id === data.id);
                  if (data.scope !== idPrefix || !tab) return;
                  const edge = dropEdgeAt(
                    event.currentTarget,
                    event.clientX,
                    event.clientY,
                    verticalSplitOnly,
                  );
                  if (edge === "center") {
                    useWorkbenchTabsStore.getState().merge(scopeKey);
                    select(tab);
                  } else
                    useWorkbenchTabsStore
                      .getState()
                      .split(
                        scopeKey,
                        tab.id,
                        edge === "top" || edge === "bottom"
                          ? "vertical"
                          : "horizontal",
                        edge === "top" || edge === "left",
                      );
                } catch {
                  /* Ignore unrelated or malformed drag data. */
                }
              }}
            >
              {t(`workbench.split.drop.${visibleDropEdge}`)}
            </div>
          )}
          <WorkbenchPaneGroup
            orientation={
              verticalSplitOnly ? "vertical" : model.splitAxis ?? "horizontal"
            }
            className={styles.paneGroup}
          >
            {model.splitBefore && secondaryPane}
            {secondaryTab && model.splitBefore && (
              <Separator
                className={styles.paneSeparator}
                aria-label={t("workbench.split.resize")}
              />
            )}
            <Panel key="primary" id="primary" minSize="20%">
              <div className={styles.content}>
                <div
                  className={styles.panel}
                  hidden={!filesVisible}
                  role="tabpanel"
                  id={`${idPrefix}-files`}
                  aria-labelledby={
                    activeTab?.kind === "files" || activeTab?.kind === "graph"
                      ? `${idPrefix}-tab-${encodeURIComponent(activeTab.id)}`
                      : undefined
                  }
                >
                  <Suspense
                    fallback={
                      <div className={workspaceStyles.empty}>
                        {t("common.loading")}
                      </div>
                    }
                  >
                    <FilesWorkspace
                      controllerRef={controllerReady}
                      secondaryFile={
                        secondaryTab?.kind === "files" &&
                        secondaryHost &&
                        secondaryTab.filePath
                          ? { path: secondaryTab.filePath, host: secondaryHost }
                          : undefined
                      }
                      fileOpenAction={
                        activeTab?.kind === "files" && fileAction("open")
                      }
                      unifiedTabs
                      emptyContent={empty}
                      initialTarget={requestedFile}
                      scope={scope}
                      active={filesVisible}
                      hideNavigator={state.kind !== "workspace" && !browsing}
                      onActiveTargetChange={onActiveTargetChange}
                      onFileActivated={fileActivated}
                      onGraphSelect={(root) => {
                        useWorkbenchTabsStore.getState().open(scopeKey, {
                          id: `graph:${root}`,
                          kind: "graph",
                          graphRoot: root,
                          title: t("workbench.tabs.memoryGraph", "记忆图谱"),
                        });
                        setBrowsing(false);
                      }}
                      onOpenBrowser={openBrowserFile}
                      onBrowseMemoryTag={onBrowseMemoryTag}
                      footerActions={footerActions}
                    />
                  </Suspense>
                </div>
                {!filesVisible && !activeTab && empty}
                {model.tabs
                  .filter(
                    (tab) =>
                      tab.kind !== "files" &&
                      tab.kind !== "graph" &&
                      tab.id !== secondaryTab?.id,
                  )
                  .map((tab) => (
                    <div
                      key={tab.id}
                      className={styles.panel}
                      role="tabpanel"
                      id={`${idPrefix}-panel-${encodeURIComponent(tab.id)}`}
                      aria-labelledby={`${idPrefix}-tab-${encodeURIComponent(
                        tab.id,
                      )}`}
                      hidden={browsing || tab.id !== model.activeId}
                    >
                      <ToolTab
                        tab={tab}
                        active={!browsing && tab.id === model.activeId}
                        scope={scope}
                        runtimeSessionId={runtimeSessionId}
                        onOpenFiles={openFiles}
                        onClose={() => requestClose([tab])}
                        browserStartContent={startContent(tab.id)}
                        browserFileAction={
                          tab.kind === "browser" &&
                          tab.id === activeTab?.id &&
                          fileAction("open")
                        }
                        onRequestsChange={setRequests}
                      />
                    </div>
                  ))}
                {!filesVisible && !activeTab && state.kind === "preview" && (
                  <footer className={workspaceStyles.documentFooter}>
                    {footerActions}
                  </footer>
                )}
              </div>
            </Panel>
            {secondaryTab && !model.splitBefore && (
              <Separator
                className={styles.paneSeparator}
                aria-label={t("workbench.split.resize")}
              />
            )}
            {!model.splitBefore && secondaryPane}
          </WorkbenchPaneGroup>
        </div>
      </div>
      <Modal
        open={!!closing.length}
        title={t("workbench.tabs.unsavedTitle", "保存更改后关闭？")}
        onCancel={() => {
          if (!saving) setClosing([]);
        }}
        closable={!saving}
        maskClosable={!saving}
        footer={
          <>
            <Button disabled={saving} onClick={() => setClosing([])}>
              {t("common.cancel", "取消")}
            </Button>
            <Button disabled={saving} onClick={() => finishClose(closing)}>
              {t("workbench.tabs.discard", "放弃更改并关闭")}
            </Button>
            <Button
              type="primary"
              loading={saving}
              onClick={() => void saveAndClose()}
            >
              {t("workbench.tabs.saveClose", "保存并关闭")}
            </Button>
          </>
        }
      >
        <p>{t("workbench.tabs.unsavedHint", "以下文件包含未保存的更改。")}</p>
        <ul>
          {closing
            .filter((tab) =>
              nativeTabs.some(
                (file) => file.path === tab.filePath && file.dirty,
              ),
            )
            .map((tab) => (
              <li key={tab.id}>{tab.title}</li>
            ))}
        </ul>
        {closeError && <Alert type="error" message={closeError} showIcon />}
      </Modal>
    </>
  );
}
