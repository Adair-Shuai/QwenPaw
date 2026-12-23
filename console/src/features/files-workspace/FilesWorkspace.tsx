import { cloneElement } from "react";
import { preloadDocumentPreview } from "../../components/Workspace/renderers/documentPreviewLoaders";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  FileWarning,
  Files,
  GitBranch,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  type Ref,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button, Modal, Tooltip } from "antd";
import { useTranslation } from "react-i18next";
import { buildAuthHeaders } from "../../api/authHeaders";
import { projectDirectoryApi } from "../../api/modules/projectDirectory";
import { getPendingProjectDirectory } from "../project-directory/pendingProjectDirectory";
import { loadSessionProjectDirs } from "../project-directory/loadSessionProjectDirs";
import { listenForProjectDirectoryChanges } from "../project-directory/projectDirectoryChangeEvent";
import { UploadConflictError, workspaceApi } from "../../api/modules/workspace";
import { ApiError } from "../../api/request";
import { WorkspaceSaveConflict } from "../../api/workspaceErrors";
import GitPanel from "../../pages/Coding/GitPanel";
import TabbedEditor from "../../pages/Coding/TabbedEditor";
import {
  useCodingTabsStore,
  useActiveTabPathForScope,
  useTabsForScope,
  type EditorTab,
  type PendingDiff,
} from "../../stores/codingTabsStore";
import { useCodingMode } from "../../stores/codingModeStore";
import { downloadFileFromUrl } from "../../utils/downloadFileFromUrl";
import FilesNavigator, { type FileDropTarget } from "./FilesNavigator";
import ArtifactsWorkspace from "./ArtifactsWorkspace";
import { useSessionDeliverables } from "./useSessionDeliverables";
import MemoryGraphView from "./MemoryGraphView";
import LargeTextPreview, { LARGE_TEXT_BYTES } from "./LargeTextPreview";
import WorkspaceArtifactSaveDialog from "./WorkspaceArtifactSaveDialog";
import { isInlineGeneratedTab } from "./workspaceSavePath";
import { withDefaultFileView } from "./fileOpenModes";
import {
  UPDATE_FILE_PREVIEW_EVENT,
  type UpdateFilePreviewDetail,
} from "./openFilePreview";
import MemoryTagsNavigator from "./MemoryTagsNavigator";
import { useMemoryFileConfig } from "./useMemoryTagSupport";
import { fileTabPath, fileTabTarget, findOpenFileTab } from "./fileIdentity";
import { projectRootPath, workspaceRoots } from "./directorySources";
import { isDefaultWorkspaceMarkdown } from "./defaultWorkspaceMarkdown";
import {
  filesWorkspaceScopeKey,
  type FilesWorkspaceScope,
} from "./filesWorkspaceScope";
import {
  isAbsoluteLocalFilePath,
  toProjectRelativePath,
} from "./internalFileLinks";
import {
  revealTargetFromEditorTab,
  revealWorkspacePath,
} from "./workspaceReveal";
import type {
  FileMetadata,
  FileTarget,
  MemoryGraphRoot,
  WorkspaceRoot,
} from "./types";
import styles from "./FilesWorkspace.module.less";

export interface FilesWorkspaceController {
  select: (path: string) => void;
  close: (path: string) => void;
  save: (path: string) => Promise<void>;
  showFiles: () => void;
  showGraph: (root: MemoryGraphRoot | null) => void;
}

interface FilesWorkspaceProps {
  secondaryFile?: { path: string; host: HTMLElement };
  controllerRef?: Ref<FilesWorkspaceController>;
  unifiedTabs?: boolean;
  emptyContent?: ReactNode;
  onFileActivated?: (path: string) => void;
  onGraphSelect?: (root: MemoryGraphRoot) => void;
  initialTarget?: FileTarget;
  initialMemoryTag?: string;
  scope: FilesWorkspaceScope;
  hideNavigator?: boolean;
  active?: boolean;
  onActiveTargetChange?: (target: FileTarget | undefined) => void;
  onBrowseMemoryTag?: () => void;
  onOpenBrowser?: (tabPath: string) => void;
  fileOpenAction?: ReactNode;
  headerActions?: ReactNode;
  footerActions?: ReactNode;
}

function inferPreviewKind(
  path: string,
  contentType = "",
): FileMetadata["preview_kind"] {
  if (/\.(?:png|jpe?g|gif|webp|svg|ico|bmp)$/i.test(path)) return "image";
  if (/\.pdf$/i.test(path)) return "pdf";
  if (/\.csv$/i.test(path)) return "csv";
  if (
    contentType.startsWith("text/") ||
    /\.(?:md|mdx|txt|log|json|ya?ml|toml|xml|html?|css|less|scss|js|jsx|ts|tsx|py|java|go|rs|sh)$/i.test(
      path,
    ) ||
    !path.split("/").pop()?.includes(".")
  ) {
    return "text";
  }
  return "binary";
}

function loadedFileSize(file: {
  size?: number;
  content: string;
  previewKind: FileMetadata["preview_kind"];
}): number | undefined {
  return (
    file.size ??
    (file.previewKind === "text" || file.previewKind === "csv"
      ? new Blob([file.content]).size
      : undefined)
  );
}

export default function FilesWorkspace({
  controllerRef,
  secondaryFile,
  unifiedTabs = false,
  emptyContent,
  onFileActivated,
  onGraphSelect,
  initialTarget,
  initialMemoryTag,
  scope,
  hideNavigator = false,
  active = true,
  onActiveTargetChange,
  onBrowseMemoryTag,
  onOpenBrowser,
  fileOpenAction,
  headerActions,
  footerActions,
}: FilesWorkspaceProps) {
  const { t } = useTranslation();
  const { codingMode } = useCodingMode();
  const scopeKey = filesWorkspaceScopeKey(scope);
  const chatId = scope.kind === "session" ? scope.chatId : undefined;
  // Primitives rather than `scope`: the object is rebuilt by the parent on
  // every render, and callbacks keyed on it feed effects that would then
  // refetch and re-activate the initial tab on unrelated re-renders.
  const scopeKind = scope.kind;
  const agentId = scope.agentId;
  const { config: memoryConfig, getConfig: getMemoryConfig } =
    useMemoryFileConfig(agentId);
  const memoryTagsSupported = memoryConfig !== null;
  const sessionId = scope.kind === "session" ? scope.sessionId : "";
  const projectDirOverride =
    scope.kind === "session" && !scope.chatId
      ? getPendingProjectDirectory(scope.agentId, scope.sessionId) ??
        scope.projectDirOverride ??
        undefined
      : undefined;
  const effectiveScope: FilesWorkspaceScope =
    scope.kind === "session" ? { ...scope, projectDirOverride } : scope;
  const tabs = useTabsForScope(scopeKey);
  const activeTabPath = useActiveTabPathForScope(scopeKey);
  const activeTab = tabs.find((tab) => tab.path === activeTabPath);
  const activeTarget = activeTab ? fileTabTarget(activeTab) : undefined;
  const {
    clearProjectTabs,
    closeTab,
    openTab,
    refreshTab,
    setActiveTab,
    setTabContent,
    setTabDirty,
    setTabEtag,
    diffsByAgent,
  } = useCodingTabsStore();
  const hydratedTabs = useRef(new Set<string>());
  const revalidatedScope = useRef("");
  const revalidationSequence = useRef(new Map<string, number>());
  const mountedRef = useRef(false);
  const scopeKeyRef = useRef(scopeKey);
  scopeKeyRef.current = scopeKey;
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const targetsByTab = useRef(new Map<string, FileTarget>());
  useEffect(() => {
    const update = (event: Event) => {
      const detail = (event as CustomEvent<UpdateFilePreviewDetail>).detail;
      if (!detail?.id || !detail.patch) return;
      const { patch } = detail;
      const matchingTabs = (
        useCodingTabsStore.getState().tabsByAgent[scopeKey] ?? []
      ).filter(
        (tab) => tab.source === "artifact" && tab.artifact?.id === detail.id,
      );
      if (matchingTabs.length === 0) return;
      if (
        (patch.agentId && patch.agentId !== agentId) ||
        (patch.chatId && patch.chatId !== chatId) ||
        (patch.sessionId &&
          patch.sessionId !== sessionId &&
          !matchingTabs.some(
            (tab) => tab.artifact?.sessionId === patch.sessionId,
          ))
      )
        return;
      // Once an artifact streams an update, its current tab is the source of
      // truth. Drop the initial open-target snapshot rather than copying state.
      for (const [path, target] of targetsByTab.current) {
        if (target.artifact?.id === detail.id)
          targetsByTab.current.delete(path);
      }
      useCodingTabsStore
        .getState()
        .updateArtifactTabs(scopeKey, detail.id, patch);
    };
    window.addEventListener(UPDATE_FILE_PREVIEW_EVENT, update);
    return () => window.removeEventListener(UPDATE_FILE_PREVIEW_EVENT, update);
  }, [agentId, chatId, scopeKey, sessionId]);
  useEffect(() => {
    const tab = tabs.find((item) => item.path === activeTabPath);
    onActiveTargetChange?.(
      tab
        ? {
            ...(targetsByTab.current.get(tab.path) ?? {
              source: tab.source ?? "workspace",
              path: tab.displayPath ?? tab.path,
              root: tab.workspaceRoot,
              artifactUrl: tab.artifactUrl,
              artifact: tab.artifact,
            }),
            size: tab.size,
          }
        : undefined,
    );
  }, [activeTabPath, tabs, onActiveTargetChange]);
  const navigationSequence = useRef(0);
  const openTargetSequence = useRef(0);
  const [conflict, setConflict] = useState<{
    scope: string;
    path: string;
    content: string;
    disk: Awaited<ReturnType<typeof workspaceApi.loadFileText>> & {
      missing?: boolean;
    };
    resolve: () => void;
    reject: (error: Error) => void;
  } | null>(null);
  const conflictRef = useRef(conflict);
  const dismissConflict = () => {
    conflictRef.current?.reject(new WorkspaceSaveConflict("Save cancelled"));
    conflictRef.current = null;
    setConflict(null);
  };
  const [conflictError, setConflictError] = useState("");
  const [compare, setCompare] = useState(false);
  const [resolvingSave, setResolvingSave] = useState(false);
  useEffect(() => {
    const pending = conflictRef.current;
    if (
      pending?.scope === scopeKey &&
      !tabs.some((tab) => tab.path === pending.path)
    ) {
      pending.reject(new WorkspaceSaveConflict("File tab closed"));
      conflictRef.current = null;
      setConflict(null);
    }
  }, [tabs, scopeKey]);
  const navigatorDrop = useRef<FileDropTarget>(null);
  const [largePreview, setLargePreview] = useState<{
    scope: string;
    target: FileTarget;
    size: number;
    sequence: number;
  }>();
  const [loadError, setLoadError] = useState("");
  const [memoryGraphRoot, setMemoryGraphRoot] =
    useState<MemoryGraphRoot | null>(null);
  const [activity, setActivity] = useState<"files" | "git" | "deliverables">(
    "files",
  );
  const deliverables = useSessionDeliverables(
    scope.kind === "session" ? scope : undefined,
    active && !hideNavigator && activity === "deliverables",
  );
  const [memoryTagsActive, setMemoryTagsActive] = useState(false);
  const [navigatorCollapsed, setNavigatorCollapsed] = useState(false);
  const [selectedMemoryTag, setSelectedMemoryTag] = useState<string | null>(
    null,
  );
  const [memoryTagsRevision, setMemoryTagsRevision] = useState(0);
  const [mobilePane, setMobilePane] = useState<
    "navigator" | "source" | "document"
  >(tabs.length > 0 ? "document" : "navigator");
  const [directoryRevision, setDirectoryRevision] = useState(0);
  const [savedFileRevision, setSavedFileRevision] = useState(0);
  const [artifactSave, setArtifactSave] = useState<{
    scopeKey: string;
    path: string;
    root: WorkspaceRoot;
    rootLabel?: string;
    rootPath?: string;
    content: string;
    resolve: () => void;
    reject: (error: Error) => void;
  } | null>(null);
  const artifactSaveRef = useRef(artifactSave);
  artifactSaveRef.current = artifactSave;
  const [editorRevision, setEditorRevision] = useState(0);
  const [editorNavigation, setEditorNavigation] = useState<{
    path: string;
    line: number;
    endLine: number;
    column?: number;
    sequence: number;
  } | null>(null);
  const [citationNavigation, setCitationNavigation] = useState<{
    path: string;
    location: NonNullable<FileTarget["citation"]>;
    sequence: number;
    scopeKey: string;
  } | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setArtifactSave(null);
    setLargePreview(undefined);
    setConflict(null);
    return () => {
      conflictRef.current?.reject(
        new WorkspaceSaveConflict("Workspace scope closed"),
      );
      conflictRef.current = null;
      artifactSaveRef.current?.reject(new Error("Workspace scope closed"));
      artifactSaveRef.current = null;
    };
  }, [scopeKey, projectDirOverride]);

  useEffect(
    () =>
      listenForProjectDirectoryChanges((changedScopeKey, options) => {
        if (changedScopeKey === scopeKey) {
          setLargePreview(undefined);
          if (!options.preserveTabs) {
            openTargetSequence.current += 1;
            clearProjectTabs(scopeKey);
            setEditorRevision((current) => current + 1);
            setDirectoryRevision((current) => current + 1);
          }
        }
      }),
    [clearProjectTabs, scopeKey],
  );

  const resolveEditableTarget = useCallback(
    async (target: FileTarget): Promise<FileTarget> => {
      const absoluteReference =
        target.source === "workspace" && isAbsoluteLocalFilePath(target.path);
      if (
        (target.source !== "attachment" && !absoluteReference) ||
        !target.path
      ) {
        return target;
      }
      try {
        const agentInfo = await projectDirectoryApi.get();
        const workspaceDirectory = agentInfo.workspace_dir ?? agentInfo.path;
        const profilePath = absoluteReference
          ? toProjectRelativePath(target.path, workspaceDirectory)
          : null;
        if (profilePath && isDefaultWorkspaceMarkdown(profilePath)) {
          return {
            ...target,
            source: "profile",
            path: profilePath,
            root: "workspace",
          };
        }
        // An attachment can live under any directory the session is bound to,
        // so every one is a candidate — checking only the primary would leave
        // a file in an extra root stuck as a read-only historical artifact.
        const boundDirs =
          scopeKind === "session"
            ? (await loadSessionProjectDirs(agentId, sessionId, chatId)).dirs
            : [
                {
                  path: agentInfo.path,
                  label: null,
                  exists: true,
                  nested_with: null,
                },
              ];
        const directPath = toProjectRelativePath(target.path);
        const candidates: Array<{
          path: string;
          root: WorkspaceRoot;
        }> = [];
        const addCandidate = (path: string | null, root: WorkspaceRoot) => {
          if (
            path &&
            !candidates.some((item) => item.path === path && item.root === root)
          ) {
            candidates.push({ path, root });
          }
        };

        workspaceRoots(boundDirs).forEach((root) => {
          const directory =
            root === "workspace"
              ? workspaceDirectory
              : projectRootPath(root) ?? boundDirs[0]?.path ?? "";
          addCandidate(
            directPath ?? toProjectRelativePath(target.path, directory),
            root,
          );
        });

        for (const candidate of candidates) {
          try {
            if (!absoluteReference)
              await workspaceApi.getFileMetadata(
                candidate.path,
                chatId,
                candidate.root,
                projectDirOverride,
              );
            return {
              ...target,
              source: "workspace",
              path: candidate.path,
              root: candidate.root,
            };
          } catch {
            // Try the next visible directory root.
          }
        }
      } catch {
        // Keep historical attachments read-only when directory lookup fails.
      }
      if (absoluteReference)
        throw new Error("File is unavailable in the session directories");
      return target;
    },
    [agentId, chatId, projectDirOverride, scopeKind, sessionId],
  );

  const loadTarget = useCallback(
    async (target: FileTarget, knownMetadata?: FileMetadata) => {
      if (target.artifact?.textContent !== undefined) {
        return {
          content: target.artifact.textContent,
          previewKind: "text" as const,
          readOnly: true,
          etag: "",
          size: new Blob([target.artifact.textContent]).size,
        };
      }
      if (target.source === "profile") {
        return {
          content: (await workspaceApi.loadFile(target.path, agentId)).content,
          previewKind: "text" as const,
          readOnly: false,
          etag: "",
          size: undefined,
        };
      }
      if (
        target.source === "memory" ||
        target.source === "daily" ||
        target.source === "digest"
      ) {
        const section =
          target.source === "daily" || target.source === "digest"
            ? target.source
            : undefined;
        return {
          content: (
            await (section
              ? workspaceApi.loadMemoryFile(target.path, section)
              : workspaceApi.loadDailyMemory(target.path))
          ).content,
          previewKind: "text" as const,
          readOnly: false,
          etag: "",
          size: undefined,
        };
      }
      if (target.source === "workspace") {
        const metadata =
          knownMetadata ??
          (await workspaceApi.getFileMetadata(
            target.path,
            chatId,
            target.root,
            projectDirOverride,
          ));
        const isText =
          metadata.preview_kind === "text" || metadata.preview_kind === "csv";
        const loaded = isText
          ? await workspaceApi.loadFileText(
              target.path,
              chatId,
              target.root,
              projectDirOverride,
            )
          : null;
        return {
          content: loaded?.content ?? "",
          previewKind: metadata.preview_kind,
          readOnly: !isText || !!loaded?.readOnly,
          etag: loaded?.etag ?? metadata.etag,
          size: metadata.size,
        };
      }
      if (!target.artifactUrl) {
        throw new Error(`Missing artifact URL for ${target.source}`);
      }
      const response = await fetch(target.artifactUrl, {
        headers: buildAuthHeaders(),
      });
      if (!response.ok) throw new Error(`${response.status}`);
      const previewKind = inferPreviewKind(
        target.path,
        response.headers.get("Content-Type") ?? "",
      );
      return {
        content:
          previewKind === "text" || previewKind === "csv"
            ? await response.text()
            : "",
        previewKind,
        readOnly: true,
        etag: response.headers.get("ETag") ?? "",
        size: response.headers.has("Content-Length")
          ? Number(response.headers.get("Content-Length"))
          : undefined,
      };
    },
    [agentId, chatId, projectDirOverride],
  );

  const loadTab = useCallback(
    async (tabPath: string) => {
      const tab = tabsRef.current.find((item) => item.path === tabPath);
      const target =
        targetsByTab.current.get(tabPath) ??
        fileTabTarget(tab ?? { path: tabPath, content: "", dirty: false });
      return loadTarget(target);
    },
    [loadTarget],
  );

  const getLiveTab = useCallback(
    (tabPath: string) =>
      useCodingTabsStore
        .getState()
        .tabsByAgent[scopeKey]?.find((item) => item.path === tabPath),
    [scopeKey],
  );

  const isTabSnapshotCurrent = useCallback(
    (
      tabPath: string,
      snapshot: EditorTab | undefined,
      diffSnapshot: PendingDiff | undefined,
    ) => {
      if (!mountedRef.current || !snapshot) return false;
      const currentTab = getLiveTab(tabPath);
      const currentDiff =
        useCodingTabsStore.getState().diffsByAgent[scopeKey]?.[tabPath];
      // Diffs can change independently, including individual hunk decisions.
      return (
        scopeKeyRef.current === scopeKey &&
        currentTab === snapshot &&
        !currentTab.dirty &&
        currentDiff === diffSnapshot
      );
    },
    [getLiveTab, scopeKey],
  );

  const loadTabContent = useCallback(
    async (tabPath: string) => {
      const snapshot = getLiveTab(tabPath);
      const diffSnapshot =
        useCodingTabsStore.getState().diffsByAgent[scopeKey]?.[tabPath];
      const loaded = await loadTab(tabPath);
      if (!isTabSnapshotCurrent(tabPath, snapshot, diffSnapshot)) {
        throw new Error("File state changed while loading");
      }
      refreshTab(
        scopeKey,
        tabPath,
        loaded.content,
        loaded.etag,
        loadedFileSize(loaded),
        loaded.readOnly,
      );
      return loaded.content;
    },
    [getLiveTab, isTabSnapshotCurrent, loadTab, refreshTab, scopeKey],
  );

  const revalidateTab = useCallback(
    async (tabPath: string) => {
      const tab = getLiveTab(tabPath);
      const diffSnapshot =
        useCodingTabsStore.getState().diffsByAgent[scopeKey]?.[tabPath];
      const previewKind =
        tab?.previewKind ??
        inferPreviewKind(tab?.displayPath ?? tab?.path ?? tabPath);
      if (
        !tab ||
        tab.dirty ||
        (previewKind !== "text" && previewKind !== "csv")
      ) {
        return;
      }

      const sequence = (revalidationSequence.current.get(tabPath) ?? 0) + 1;
      revalidationSequence.current.set(tabPath, sequence);
      try {
        const loaded = await loadTab(tabPath);
        if (
          scopeKeyRef.current !== scopeKey ||
          revalidationSequence.current.get(tabPath) !== sequence ||
          !isTabSnapshotCurrent(tabPath, tab, diffSnapshot)
        ) {
          return;
        }
        refreshTab(
          scopeKey,
          tabPath,
          loaded.content,
          loaded.etag,
          loadedFileSize(loaded),
          loaded.readOnly,
        );
      } catch {
        if (
          mountedRef.current &&
          scopeKeyRef.current === scopeKey &&
          revalidationSequence.current.get(tabPath) === sequence &&
          isTabSnapshotCurrent(tabPath, tab, diffSnapshot)
        ) {
          setLoadError(t("files.loadFailed"));
        }
      }
    },
    [getLiveTab, isTabSnapshotCurrent, loadTab, refreshTab, scopeKey, t],
  );

  const activateTab = useCallback(
    (tabPath: string) => {
      // Selecting an existing tab also supersedes a file still being loaded.
      openTargetSequence.current += 1;
      revalidatedScope.current = scopeKey;
      setLoadError("");
      setMemoryGraphRoot(null);
      setActiveTab(scopeKey, tabPath);
      onFileActivated?.(tabPath);
      setMobilePane("document");
      // A restored, empty tab gets its first fetch from the hydration
      // effect. A second request here would load the same file twice.
      if (getLiveTab(tabPath)?.content || hydratedTabs.current.has(tabPath))
        void revalidateTab(tabPath);
    },
    [getLiveTab, onFileActivated, revalidateTab, scopeKey, setActiveTab],
  );

  const openTarget = useCallback(
    async (target: FileTarget, openFull = false) => {
      setLargePreview(undefined);
      const requestSequence = ++openTargetSequence.current;
      try {
        const resolvedTarget = withDefaultFileView(
          await resolveEditableTarget(target),
        );
        preloadDocumentPreview(
          resolvedTarget.path,
          resolvedTarget.preferredView,
        );
        const canAlias =
          resolvedTarget.source === "daily" ||
          resolvedTarget.source === "digest" ||
          resolvedTarget.source === "memory" ||
          (resolvedTarget.source === "workspace" &&
            resolvedTarget.root === "workspace");
        let memory = null;
        try {
          memory =
            canAlias && tabsRef.current.length ? await getMemoryConfig() : null;
        } catch (error) {
          // Exact identities remain usable offline. Without one, retry later
          // rather than opening a second buffer for a potentially dirty alias.
          if (!findOpenFileTab(tabsRef.current, resolvedTarget, null))
            throw error;
        }
        if (
          !mountedRef.current ||
          scopeKeyRef.current !== scopeKey ||
          requestSequence !== openTargetSequence.current
        )
          return;
        const existing = findOpenFileTab(
          tabsRef.current,
          resolvedTarget,
          memory,
        );
        const tabPath = existing?.path ?? fileTabPath(resolvedTarget);
        setCitationNavigation(
          resolvedTarget.citation
            ? {
                path: tabPath,
                location: resolvedTarget.citation,
                sequence: requestSequence,
                scopeKey,
              }
            : null,
        );
        if (resolvedTarget.line) {
          navigationSequence.current += 1;
          setEditorNavigation({
            path: tabPath,
            line: resolvedTarget.line,
            endLine: resolvedTarget.endLine ?? resolvedTarget.line,
            column: resolvedTarget.column,
            sequence: navigationSequence.current,
          });
        }
        if (existing) {
          if (
            existing.source === "artifact" &&
            !existing.artifact &&
            resolvedTarget.artifact
          )
            openTab(scopeKey, {
              ...existing,
              artifact: resolvedTarget.artifact,
            });
          if (existing.source === "artifact" && existing.artifact)
            targetsByTab.current.delete(tabPath);
          activateTab(tabPath);
          if (resolvedTarget.preferredView === "browser")
            onOpenBrowser?.(tabPath);
          return;
        }
        // Ordinary text opens can be paged. Preserve explicit navigation,
        // visualizations and any in-progress editor or review buffer.
        const metadata =
          resolvedTarget.source === "workspace" &&
          resolvedTarget.artifact?.textContent === undefined
            ? await workspaceApi.getFileMetadata(
                resolvedTarget.path,
                chatId,
                resolvedTarget.root,
                projectDirOverride,
              )
            : undefined;
        if (
          !mountedRef.current ||
          scopeKeyRef.current !== scopeKey ||
          requestSequence !== openTargetSequence.current
        )
          return;
        if (
          !openFull &&
          metadata &&
          metadata.size > LARGE_TEXT_BYTES &&
          (metadata.preview_kind === "text" ||
            metadata.preview_kind === "csv") &&
          !resolvedTarget.citation &&
          !resolvedTarget.line &&
          (!resolvedTarget.preferredView ||
            resolvedTarget.preferredView === "text") &&
          !useCodingTabsStore.getState().diffsByAgent[scopeKey]?.[tabPath]
        ) {
          setLoadError("");
          setLargePreview({
            scope: scopeKey,
            target: resolvedTarget,
            size: metadata.size,
            sequence: requestSequence,
          });
          return;
        }
        targetsByTab.current.set(tabPath, resolvedTarget);
        const loaded = await loadTarget(resolvedTarget, metadata);
        if (
          !mountedRef.current ||
          scopeKeyRef.current !== scopeKey ||
          requestSequence !== openTargetSequence.current
        )
          return;
        setLoadError("");
        openTab(scopeKey, {
          path: tabPath,
          displayPath: resolvedTarget.path,
          content: loaded.content,
          dirty: false,
          source: resolvedTarget.source,
          workspaceRoot: resolvedTarget.root,
          artifactUrl: resolvedTarget.artifactUrl,
          artifact: resolvedTarget.artifact,
          preferredView: resolvedTarget.preferredView,
          size: loadedFileSize(loaded),
          previewKind: loaded.previewKind,
          readOnly: loaded.readOnly,
          etag: loaded.etag,
        });
        revalidatedScope.current = scopeKey;
        setMemoryGraphRoot(null);
        setActiveTab(scopeKey, tabPath);
        onFileActivated?.(tabPath);
        setMobilePane("document");
        if (resolvedTarget.preferredView === "browser")
          onOpenBrowser?.(tabPath);
      } catch (error) {
        if (
          mountedRef.current &&
          scopeKeyRef.current === scopeKey &&
          requestSequence === openTargetSequence.current &&
          !(error instanceof DOMException && error.name === "AbortError")
        ) {
          setLoadError(t("files.loadFailed"));
        }
      }
    },
    [
      activateTab,
      chatId,
      projectDirOverride,
      getMemoryConfig,
      loadTarget,
      openTab,
      onOpenBrowser,
      onFileActivated,
      resolveEditableTarget,
      scopeKey,
      setActiveTab,
      t,
    ],
  );

  useEffect(() => {
    hydratedTabs.current.clear();
    revalidationSequence.current.clear();
    setMemoryTagsActive(false);
    setSelectedMemoryTag(null);
  }, [scopeKey]);

  const showMemoryTag = useCallback(
    (tag: string) => {
      onBrowseMemoryTag?.();
      setActivity("files");
      setMemoryTagsActive(true);
      setSelectedMemoryTag(tag);
      setMobilePane("navigator");
    },
    [onBrowseMemoryTag],
  );

  useEffect(() => {
    if (!chatId && projectDirOverride) {
      setActivity("files");
    }
  }, [chatId, projectDirOverride]);

  useEffect(() => {
    tabs.forEach((tab) => {
      // Inactive text buffers can be large. Keep refreshing non-text
      // metadata, visible editors and pending reviews on restore.
      const kind =
        tab.previewKind ?? inferPreviewKind(tab.displayPath ?? tab.path);
      if (
        (kind === "text" || kind === "csv") &&
        tab.path !== activeTabPath &&
        tab.path !== secondaryFile?.path &&
        !diffsByAgent?.[scopeKey]?.[tab.path]
      )
        return;
      if (tab.content || tab.dirty || hydratedTabs.current.has(tab.path)) {
        return;
      }
      hydratedTabs.current.add(tab.path);
      const diffSnapshot =
        useCodingTabsStore.getState().diffsByAgent[scopeKey]?.[tab.path];
      void loadTab(tab.path)
        .then((loaded) => {
          if (!isTabSnapshotCurrent(tab.path, tab, diffSnapshot)) return;
          refreshTab(
            scopeKey,
            tab.path,
            loaded.content,
            loaded.etag,
            loadedFileSize(loaded),
            loaded.readOnly,
          );
        })
        .catch(() => {
          if (!isTabSnapshotCurrent(tab.path, tab, diffSnapshot)) return;
          closeTab(scopeKey, tab.path);
          setLoadError(t("files.loadFailed"));
        });
    });
  }, [
    activeTabPath,
    secondaryFile?.path,
    diffsByAgent,
    closeTab,
    isTabSnapshotCurrent,
    loadTab,
    refreshTab,
    scopeKey,
    t,
    tabs,
  ]);

  useEffect(() => {
    let cancelled = false;
    if (initialTarget) {
      void openTarget(initialTarget).then(() => {
        if (!cancelled && initialMemoryTag) setMobilePane("navigator");
      });
    }
    return () => {
      cancelled = true;
      if (initialTarget) openTargetSequence.current += 1;
    };
  }, [initialTarget, initialMemoryTag, openTarget]);

  useEffect(() => {
    if (initialMemoryTag && memoryTagsSupported)
      showMemoryTag(initialMemoryTag);
  }, [initialMemoryTag, memoryTagsSupported, scopeKey, showMemoryTag]);

  useEffect(() => {
    if (!activeTabPath || revalidatedScope.current === scopeKey) return;
    revalidatedScope.current = scopeKey;
    const activeTab = tabsRef.current.find((tab) => tab.path === activeTabPath);
    // Empty restored tabs are already handled by the hydration effect above.
    if (activeTab?.content) void revalidateTab(activeTabPath);
  }, [activeTabPath, revalidateTab, scopeKey]);

  useEffect(() => {
    if (tabs.length === 0 && !memoryGraphRoot) {
      setNavigatorCollapsed(false);
      setMobilePane(activity === "git" && codingMode ? "source" : "navigator");
    }
  }, [activity, codingMode, memoryGraphRoot, tabs.length]);

  const handleClose = (path: string) => {
    openTargetSequence.current += 1;
    const index = tabs.findIndex((tab) => tab.path === path);
    closeTab(scopeKey, path);
    if (tabs.length === 1 && !memoryGraphRoot) {
      setMobilePane(activity === "git" && codingMode ? "source" : "navigator");
    }
    if (activeTabPath === path) {
      const nextPath = tabs[index + 1]?.path ?? tabs[index - 1]?.path ?? "";
      if (nextPath) activateTab(nextPath);
      else setActiveTab(scopeKey, "");
    }
  };

  const handleCloseOthers = (path: string) => {
    tabs.forEach((tab) => {
      if (tab.path !== path) closeTab(scopeKey, tab.path);
    });
    activateTab(path);
  };

  const readDiskVersion = (target: FileTarget) =>
    workspaceApi
      .loadFileText(target.path, chatId, target.root, projectDirOverride)
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 404) {
          return { content: "", etag: "", missing: true };
        }
        throw error;
      });

  const saveFile = async (path: string, content: string) => {
    const tab = tabsRef.current.find((item) => item.path === path);
    if (isInlineGeneratedTab(tab)) {
      if (artifactSaveRef.current) {
        throw new Error("An artifact save is already open");
      }
      return new Promise<void>((resolve, reject) => {
        const selected = navigatorDrop.current?.destination?.();
        // A file tied to a different root keeps its own scope. For an
        // unbound answer, offer the directory the user is looking at.
        const root = tab?.workspaceRoot ?? selected?.root ?? "project";
        const location = selected?.root === root ? selected : undefined;
        const name = tab?.displayPath ?? "reply.md";
        const request = {
          scopeKey,
          path:
            location?.path && !/[\\/]/.test(name)
              ? location.path + "/" + name
              : name,
          root,
          rootLabel: location?.label,
          rootPath: location?.rootPath,
          content,
          resolve,
          reject,
        };
        artifactSaveRef.current = request;
        setArtifactSave(request);
      });
    }
    const target = fileTabTarget(tab ?? { path, content, dirty: true });
    if (target.source === "workspace") {
      try {
        const saved = await workspaceApi.saveFileContent(
          target.path,
          content,
          tab?.etag,
          chatId,
          target.root,
          projectDirOverride,
        );
        setTabEtag(scopeKey, path, saved.etag);
      } catch (error) {
        if (
          !(error instanceof WorkspaceSaveConflict) ||
          !tab ||
          !mountedRef.current ||
          scopeKeyRef.current !== scopeKey ||
          getLiveTab(path) !== tab
        )
          throw error;
        const disk = await readDiskVersion(target);
        if (
          !mountedRef.current ||
          scopeKeyRef.current !== scopeKey ||
          getLiveTab(path) !== tab
        )
          throw error;
        await new Promise<void>((resolve, reject) => {
          conflictRef.current?.reject(
            new WorkspaceSaveConflict("Another save is open"),
          );
          const request = {
            scope: scopeKey,
            path,
            content,
            disk,
            resolve,
            reject,
          };
          conflictRef.current = request;
          setConflictError("");
          setCompare(false);
          // The comparison dialog is portaled outside the fullscreen editor.
          if (document.fullscreenElement?.matches("[data-document]"))
            void document.exitFullscreen();
          setConflict(request);
        });
      }
      return;
    }
    const { source, path: sourcePath } = target;
    if (source === "profile") {
      await workspaceApi.saveFile(sourcePath, content, agentId);
    } else if (source === "daily" || source === "digest") {
      await workspaceApi.saveMemoryFile(sourcePath, content, source);
    } else if (source === "memory") {
      await workspaceApi.saveDailyMemory(sourcePath, content);
    } else {
      throw new Error("This file cannot be saved in place");
    }
  };

  const resolveSave = async (overwrite: boolean) => {
    if (!conflict || resolvingSave || conflict.scope !== scopeKey) return;
    const { path, disk, content } = conflict;
    const tab = getLiveTab(path);
    if (!tab) return;
    const target = fileTabTarget(tab);
    setResolvingSave(true);
    setConflictError("");
    try {
      if (overwrite) {
        let saved;
        if (disk.missing) {
          const segments = target.path.split("/");
          const file = new File([content], segments.pop()!);
          // The normal upload admission reserves the missing name exclusively.
          await workspaceApi.uploadFiles(
            [file],
            segments.join("/"),
            undefined,
            chatId,
            target.root,
            projectDirOverride,
          );
          saved = await workspaceApi.loadFileText(
            target.path,
            chatId,
            target.root,
            projectDirOverride,
          );
          if (saved.content !== content)
            throw new WorkspaceSaveConflict(target.path);
        } else {
          saved = await workspaceApi.saveFileContent(
            target.path,
            content,
            disk.etag,
            chatId,
            target.root,
            projectDirOverride,
          );
        }
        if (conflictRef.current !== conflict || !getLiveTab(path)) return;
        setTabEtag(scopeKey, path, saved.etag);
        conflict.resolve();
        setSavedFileRevision((revision) => revision + 1);
      } else {
        const latest = await loadTab(path);
        if (conflictRef.current !== conflict || getLiveTab(path) !== tab)
          return;
        setTabDirty(scopeKey, path, false);
        refreshTab(
          scopeKey,
          path,
          latest.content,
          latest.etag,
          loadedFileSize(latest),
          latest.readOnly,
        );
        conflict.reject(new WorkspaceSaveConflict("Disk version reloaded"));
      }
      conflictRef.current = null;
      setConflict(null);
    } catch (error) {
      if (scopeKeyRef.current !== scopeKey) return;
      if (
        error instanceof WorkspaceSaveConflict ||
        error instanceof UploadConflictError
      ) {
        try {
          const latest = await readDiskVersion(target);
          if (conflictRef.current === conflict) {
            const updated = { ...conflict, disk: latest };
            conflictRef.current = updated;
            setConflict(updated);
            setConflictError(t("workspaceFix.changedAgain"));
            setCompare(true);
          }
        } catch (readError) {
          setConflictError(String(readError));
        }
      } else setConflictError(String(error));
    } finally {
      setResolvingSave(false);
    }
  };

  useImperativeHandle(controllerRef, () => ({
    select: activateTab,
    close: handleClose,
    showFiles: () => {
      setNavigatorCollapsed(false);
      setMobilePane("navigator");
    },
    showGraph: (root) => {
      setMemoryGraphRoot(root);
      if (root) setMobilePane("document");
    },
    save: async (path) => {
      const snapshot = tabsRef.current.find((tab) => tab.path === path);
      if (!snapshot) throw new Error(t("files.loadFailed"));
      await saveFile(path, snapshot.content);
      const current = useCodingTabsStore
        .getState()
        .tabsByAgent[scopeKey]?.find((tab) => tab.path === path);
      if (
        !mountedRef.current ||
        scopeKeyRef.current !== scopeKey ||
        !current ||
        current.content !== snapshot.content
      )
        throw new Error(
          t(
            "workbench.tabs.changedDuringSave",
            "内容已变化，请检查后再次关闭。",
          ),
        );
      setTabDirty(scopeKey, path, false);
      setMemoryTagsRevision((value) => value + 1);
    },
  }));

  useEffect(() => {
    if (conflict && !tabs.some((tab) => tab.path === conflict.path))
      dismissConflict();
  }, [conflict, tabs]);

  const encodingReadOnly =
    activeTab?.source === "workspace" &&
    activeTab.readOnly &&
    (activeTab.previewKind === "text" || activeTab.previewKind === "csv");
  const hasDocument = tabs.length > 0 || memoryGraphRoot !== null;
  const navigatorLabel = t(
    activity === "git"
      ? "files.sourceControl"
      : activity === "deliverables"
      ? "files.deliverables"
      : "files.navigator",
  );
  const navigatorControls = !hideNavigator && (
    <>
      {(headerActions || unifiedTabs) && hasDocument && (
        <Tooltip
          title={t(
            navigatorCollapsed ? "files.showNavigator" : "files.hideNavigator",
          )}
        >
          <button
            type="button"
            className={`${styles.iconButton} ${styles.desktopNavigatorToggle}`}
            aria-label={t(
              navigatorCollapsed
                ? "files.showNavigator"
                : "files.hideNavigator",
            )}
            aria-expanded={!navigatorCollapsed}
            onClick={() => setNavigatorCollapsed((collapsed) => !collapsed)}
          >
            {navigatorCollapsed ? (
              <PanelLeftOpen size={16} />
            ) : (
              <PanelLeftClose size={16} />
            )}
          </button>
        </Tooltip>
      )}
      <button
        type="button"
        className={styles.mobilePaneSwitch}
        aria-label={navigatorLabel}
        onClick={() => {
          setNavigatorCollapsed(false);
          setMobilePane(activity === "git" ? "source" : "navigator");
        }}
      >
        {activity === "git" ? (
          <GitBranch size={16} />
        ) : activity === "deliverables" ? (
          <PackageCheck size={16} />
        ) : (
          <Files size={16} />
        )}
        <span>{navigatorLabel}</span>
      </button>
    </>
  );
  const activeDiff = diffsByAgent?.[scopeKey]?.[activeTabPath];
  const revealFile = async (path: string) => {
    const tab = tabsRef.current.find((item) => item.path === path);
    const target = revealTargetFromEditorTab(tab, path);
    if (target)
      await revealWorkspacePath({ ...target, chatId, projectDirOverride });
  };

  const fileEditor = (
    <TabbedEditor
      key={`${scopeKey}:${editorRevision}`}
      tabs={tabs}
      previewActive={active}
      previewManagedUpdates
      emptyContent={emptyContent}
      hideTabBar={unifiedTabs}
      headerActions={headerActions}
      fileOpenAction={fileOpenAction}
      headerLeading={(headerActions || unifiedTabs) && navigatorControls}
      activeTabPath={activeTabPath}
      scopeKey={scopeKey}
      onTabSelect={activateTab}
      onTabClose={handleClose}
      onCloseOtherTabs={handleCloseOthers}
      onTabDirtyChange={(path, dirty) => setTabDirty(scopeKey, path, dirty)}
      onTabContentChange={(path, content) =>
        setTabContent(scopeKey, path, content)
      }
      onLoadFile={loadTabContent}
      chatId={chatId}
      projectDirOverride={projectDirOverride}
      navigation={editorNavigation}
      citationNavigation={
        citationNavigation?.scopeKey === scopeKey ? citationNavigation : null
      }
      onRevealFile={unifiedTabs ? undefined : revealFile}
      onMemoryTagClick={memoryTagsSupported ? showMemoryTag : undefined}
      onOpenFile={openTarget}
      onOpenHtmlInBrowser={onOpenBrowser ? openTarget : undefined}
      onFileSaved={() => setMemoryTagsRevision((value) => value + 1)}
      onDownloadFile={async (path) => {
        const tab = tabsRef.current.find((item) => item.path === path);
        const target = fileTabTarget(
          tab ?? { path, content: "", dirty: false },
        );
        const sourcePath = target.path;
        const filename = sourcePath.split("/").pop() ?? sourcePath;
        if (tab?.artifactUrl) {
          await downloadFileFromUrl(tab.artifactUrl, filename, {
            headers: buildAuthHeaders(),
            errorMessage: t("files.downloadFailed"),
          });
          return;
        }
        if (target.source === "workspace") {
          await downloadFileFromUrl(
            workspaceApi.getFileDownloadUrl(sourcePath, target.root),
            filename,
            {
              headers: {
                ...buildAuthHeaders(),
                ...(chatId ? { "X-Chat-Id": chatId } : {}),
                ...(!chatId && projectDirOverride
                  ? {
                      "X-Session-Project-Dir": projectDirOverride,
                    }
                  : {}),
              },
              errorMessage: t("files.downloadFailed"),
            },
          );
          return;
        }
        const blob = new Blob([tab?.content ?? ""], {
          type: "text/plain;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        anchor.click();
        URL.revokeObjectURL(url);
      }}
      onSaveFile={saveFile}
    />
  );

  return (
    <div
      className={`${styles.workspace} ${
        headerActions || unifiedTabs ? styles.workspaceDocked : ""
      }`}
      onDragOver={(e) => {
        if (navigatorDrop.current && e.dataTransfer.types.includes("Files"))
          e.preventDefault();
      }}
      onDrop={(e) => {
        if (navigatorDrop.current && e.dataTransfer.files.length) {
          e.preventDefault();
          navigatorDrop.current.upload(Array.from(e.dataTransfer.files));
        }
      }}
      data-mobile-pane={hideNavigator ? "document" : mobilePane}
    >
      <div
        className={styles.navigatorColumn}
        hidden={hideNavigator || navigatorCollapsed}
      >
        {(codingMode || scope.kind === "session") && !hideNavigator && (
          <nav
            className={styles.explorerNavigation}
            aria-label={t("files.workspace")}
          >
            <button
              type="button"
              className={activity === "files" ? styles.activityActive : ""}
              aria-label={t("files.navigator")}
              aria-pressed={activity === "files"}
              onClick={() => {
                setActivity("files");
                setMobilePane("navigator");
              }}
            >
              <Files size={15} />
              <span>{t("files.fileTab", "文件")}</span>
            </button>
            {scope.kind === "session" && (
              <button
                type="button"
                className={
                  activity === "deliverables" ? styles.activityActive : ""
                }
                aria-label={t("files.deliverables", "会话成果")}
                aria-pressed={activity === "deliverables"}
                onClick={() => {
                  setActivity("deliverables");
                  setMobilePane("navigator");
                }}
              >
                <PackageCheck size={15} />
                <span>{t("files.deliverables")}</span>
              </button>
            )}
            {codingMode && (chatId || !projectDirOverride) ? (
              <button
                type="button"
                className={activity === "git" ? styles.activityActive : ""}
                aria-label={t("files.sourceControl")}
                aria-pressed={activity === "git"}
                onClick={() => {
                  setActivity("git");
                  setMobilePane("source");
                }}
              >
                <GitBranch size={15} />
              </button>
            ) : null}
            {headerActions && (
              <div className={styles.navigatorPanelActions}>
                {headerActions}
              </div>
            )}
          </nav>
        )}
        {!hideNavigator &&
          (activity === "deliverables" && scope.kind === "session" ? (
            <div className={styles.navigatorPane}>
              {hasDocument && (
                <button
                  type="button"
                  className={styles.mobilePaneSwitch}
                  aria-label={t("files.openFilesLabel")}
                  onClick={() => setMobilePane("document")}
                >
                  <Files size={16} />
                  <span>{t("files.openFilesLabel")}</span>
                </button>
              )}
              <ArtifactsWorkspace
                scope={scope}
                persistedArtifacts={deliverables.artifacts}
                loading={deliverables.loading}
                error={
                  deliverables.error
                    ? deliverables.moreError
                      ? t(
                          "files.deliverablesMoreFailed",
                          "历史成果加载失败，请重试。",
                        )
                      : t(
                          "files.deliverablesLoadFailed",
                          "成果加载失败，请刷新重试。",
                        )
                    : undefined
                }
                onRefresh={deliverables.refresh}
                hasMore={deliverables.hasMore}
                loadingMore={deliverables.loadingMore}
                moreError={deliverables.moreError}
                onLoadMore={deliverables.loadMore}
                target={(() => {
                  const tab = tabs.find((item) => item.path === activeTabPath);
                  return tab
                    ? targetsByTab.current.get(tab.path) ?? {
                        source: tab.source ?? "workspace",
                        path: tab.displayPath ?? tab.path,
                        root: tab.workspaceRoot,
                        artifactUrl: tab.artifactUrl,
                        artifact: tab.artifact,
                      }
                    : undefined;
                })()}
                onSelect={(target) => {
                  setMemoryGraphRoot(null);
                  void openTarget(target);
                }}
              />
            </div>
          ) : activity === "files" || !codingMode ? (
            <div className={styles.navigatorPane}>
              {hasDocument && (
                <button
                  type="button"
                  className={styles.mobilePaneSwitch}
                  aria-label={t("files.openFilesLabel")}
                  onClick={() => setMobilePane("document")}
                >
                  <Files size={16} />
                  <span>{t("files.openFilesLabel")}</span>
                </button>
              )}
              <FilesNavigator
                dropRef={navigatorDrop}
                compact={Boolean(headerActions || unifiedTabs)}
                key={`${scopeKey}:${
                  projectDirOverride ?? ""
                }:${directoryRevision}:${savedFileRevision}`}
                scope={effectiveScope}
                selectedPath={
                  tabs.find((tab) => tab.path === activeTabPath)?.displayPath ??
                  activeTabPath
                }
                onSelect={(target) => {
                  setMemoryGraphRoot(null);
                  void openTarget(target);
                }}
                activeMemoryGraphRoot={memoryGraphRoot}
                onShowMemoryGraph={(root) => {
                  setMemoryGraphRoot(root);
                  onGraphSelect?.(root);
                  setMobilePane("document");
                }}
                onShowFiles={() => {
                  setMemoryTagsActive(false);
                  setMemoryGraphRoot(null);
                }}
                memoryTagsActive={memoryTagsSupported && memoryTagsActive}
                onShowMemoryTags={() => setMemoryTagsActive(true)}
                memoryTagsPanel={
                  memoryTagsSupported ? (
                    <MemoryTagsNavigator
                      key={`${scopeKey}:${selectedMemoryTag ?? ""}`}
                      agentId={agentId}
                      tag={selectedMemoryTag}
                      revision={memoryTagsRevision}
                      memoryConfig={memoryConfig}
                      selectedPath={activeTarget?.path ?? ""}
                      selectedSource={activeTarget?.source}
                      selectedRoot={activeTarget?.root}
                      onSelectTag={setSelectedMemoryTag}
                      onOpenFile={(target) => {
                        setMemoryGraphRoot(null);
                        void openTarget(target);
                      }}
                    />
                  ) : undefined
                }
              />
            </div>
          ) : (
            <aside className={styles.sourcePanel}>
              {hasDocument && (
                <button
                  type="button"
                  className={styles.mobilePaneSwitch}
                  aria-label={t("files.openFilesLabel")}
                  onClick={() => setMobilePane("document")}
                >
                  <ArrowLeft size={16} />
                  <span>{t("files.openFilesLabel")}</span>
                </button>
              )}
              <header>
                <GitBranch size={15} />
                <span>{t("files.sourceControl")}</span>
              </header>
              <GitPanel chatId={chatId} />
            </aside>
          ))}
      </div>
      <main className={styles.documentSurface}>
        {!headerActions && !unifiedTabs && navigatorControls}
        {!footerActions && encodingReadOnly && (
          <div role="status">{t("workspaceFix.encoding")}</div>
        )}
        {loadError && (
          <div className={styles.loadError} role="alert">
            <FileWarning size={24} />
            <span>{loadError}</span>
          </div>
        )}
        {memoryGraphRoot && (headerActions || unifiedTabs) && (
          <div className={styles.graphHeader}>
            {navigatorControls}
            <span className={styles.headerSpacer} />
            {headerActions}
          </div>
        )}
        <div className={styles.documentEditor}>
          {memoryGraphRoot ? (
            <MemoryGraphView
              agentId={scope.agentId}
              root={memoryGraphRoot}
              onOpenFile={(source, path) => {
                setMemoryGraphRoot(null);
                void openTarget({ source, path });
              }}
            />
          ) : (
            fileEditor
          )}
        </div>
        {footerActions && !memoryGraphRoot && (
          <footer className={styles.documentFooter}>
            <span className={styles.fileStatus}>
              {activeTab && (
                <>
                  <span>
                    {activeTab.readOnly
                      ? encodingReadOnly
                        ? t("workspaceFix.encoding")
                        : t("files.readOnly", "只读")
                      : isInlineGeneratedTab(activeTab)
                      ? t("files.generatedContent", "生成内容")
                      : activeTab.dirty
                      ? t("workspace.unsaved")
                      : activeDiff
                      ? t("files.agentChangedFile")
                      : t("workspace.saved")}
                  </span>
                  {activeTab.dirty && activeDiff && (
                    <span>{t("files.agentChangedFile")}</span>
                  )}
                  {hideNavigator && activeTab.size !== undefined && (
                    <span>
                      {t("files.previewSize", { size: activeTab.size })}
                    </span>
                  )}
                </>
              )}
            </span>
            <div className={styles.footerActions}>{footerActions}</div>
          </footer>
        )}
      </main>
      {largePreview?.scope === scopeKey &&
        largePreview.sequence === openTargetSequence.current && (
          <LargeTextPreview
            key={largePreview.sequence}
            target={largePreview.target}
            size={largePreview.size}
            chatId={chatId}
            projectDirOverride={projectDirOverride}
            onClose={() => setLargePreview(undefined)}
            onOpen={() => {
              if (
                scopeKeyRef.current === largePreview.scope &&
                openTargetSequence.current === largePreview.sequence
              )
                void openTarget(largePreview.target, true);
            }}
          />
        )}
      {conflict?.scope === scopeKey && getLiveTab(conflict.path) && (
        <Modal
          open
          title={t("workspaceFix.conflict", {
            path: getLiveTab(conflict.path)?.displayPath || conflict.path,
          })}
          closable={!resolvingSave}
          keyboard={!resolvingSave}
          maskClosable={!resolvingSave}
          onCancel={dismissConflict}
          footer={[
            <Button key="compare" onClick={() => setCompare(true)}>
              {t("workspaceFix.compare")}
            </Button>,
            <Button
              key="reload"
              disabled={resolvingSave || conflict.disk.missing}
              onClick={() => void resolveSave(false)}
            >
              {t("workspaceFix.reload")}
            </Button>,
            <Button
              key="save"
              danger
              disabled={!!conflict.disk.readOnly || resolvingSave}
              onClick={() => void resolveSave(true)}
            >
              {t(
                conflict.disk.missing
                  ? "workspaceFix.recreate"
                  : "workspaceFix.overwrite",
              )}
            </Button>,
          ]}
        >
          <p>
            {t(
              conflict.disk.missing
                ? "workspaceFix.fileMissing"
                : "workspaceFix.draftKept",
            )}
          </p>
          {conflictError && <p role="alert">{conflictError}</p>}
          {compare && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 12,
              }}
            >
              {[
                [t("workspaceFix.draft"), conflict.content],
                [t("workspaceFix.disk"), conflict.disk.content],
              ].map(([label, value]) => (
                <label key={label}>
                  {label}
                  <textarea
                    readOnly
                    rows={14}
                    style={{ width: "100%" }}
                    value={value}
                  />
                </label>
              ))}
            </div>
          )}
        </Modal>
      )}
      {artifactSave && artifactSave.scopeKey === scopeKey && (
        <WorkspaceArtifactSaveDialog
          suggestedPath={artifactSave.path}
          scopeKey={scopeKey}
          root={artifactSave.root}
          rootLabel={artifactSave.rootLabel}
          rootPath={artifactSave.rootPath}
          chatId={chatId}
          projectDirOverride={projectDirOverride}
          onCancel={() => {
            artifactSave.reject(new Error("Save cancelled"));
            artifactSaveRef.current = null;
            setArtifactSave(null);
          }}
          onSave={async (path) => {
            const request = artifactSave;
            const navigation = openTargetSequence.current;
            const separator = path.lastIndexOf("/");
            const result = await workspaceApi.uploadFiles(
              [
                new File([request.content], path.slice(separator + 1), {
                  type: "text/plain;charset=utf-8",
                }),
              ],
              separator < 0 ? "" : path.slice(0, separator),
              "rename",
              chatId,
              request.root,
              projectDirOverride,
            );
            const saved = result.files.find(
              (file) => file.status === "uploaded",
            );
            if (!saved) throw new Error("No file was saved");
            if (
              !mountedRef.current ||
              scopeKeyRef.current !== request.scopeKey ||
              artifactSaveRef.current !== request
            )
              return;
            artifactSaveRef.current = null;
            setArtifactSave(null);
            setSavedFileRevision((revision) => revision + 1);
            request.resolve();
            // A later file selection wins over a slow save finishing.
            if (openTargetSequence.current === navigation) {
              await openTarget({
                source: "workspace",
                path: saved.path,
                root: request.root,
              });
            }
          }}
        />
      )}
      {secondaryFile &&
        tabs.some((tab) => tab.path === secondaryFile.path) &&
        createPortal(
          cloneElement(fileEditor, {
            key: `secondary:${scopeKey}`,
            preserveModel: true,
            activeTabPath: secondaryFile.path,
            hideTabBar: true,
            fileOpenAction: undefined,
            headerLeading: undefined,
            headerActions: undefined,
            navigation: null,
            emptyContent: undefined,
            previewActive: true,
          }),
          secondaryFile.host,
        )}
    </div>
  );
}
