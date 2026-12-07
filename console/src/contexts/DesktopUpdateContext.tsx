import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  checkDesktopUpdate,
  checkCachedUpdate,
  downloadDesktopUpdate,
  installDesktopUpdate,
  installDownloadedUpdate,
  onUpdateEvent,
  type UpdateConfirmationRequest,
  type UpdateError,
  type UpdateProgress,
} from "../tauri/desktopUpdate";
import UpdateConfirmation from "../tauri/UpdateConfirmation";
import { isDesktopApp } from "../tauri/backendRuntime";
import api from "../api";
import type { ComponentUpdateItem } from "../api/modules/components";

export type UpdatePhase =
  | "idle"
  | "checking"
  | "downloading"
  | "installing"
  | "downloaded"
  | "failed";

export type RefreshUpdatesScope = "all" | "components";

export interface RefreshUpdatesResult {
  available: boolean;
  hasCoreUpdate: boolean;
  /** False when a desktop-core update is present and components were skipped. */
  componentsChecked: boolean;
  componentsDisabled?: boolean;
  componentsDeferred?: boolean;
  componentCount: number;
  components: ComponentUpdateItem[];
  version: string;
  body: string;
}

interface ContextValue {
  phase: UpdatePhase;
  isBackground: boolean;
  hasCoreUpdate: boolean;
  /** Backwards-compatible alias used by existing desktop update consumers. */
  hasUpdate: boolean;
  componentUpdateCount: number;
  supportsLaterInstall: boolean;
  version: string;
  body: string;
  downloaded: number;
  total: number | null;
  throughputBps: number;
  error: UpdateError | null;
  checkWarning: string | null;
  startInstall: () => Promise<void>;
  startBackgroundDownload: () => Promise<void>;
  installDownloaded: () => Promise<void>;
  retry: () => Promise<void>;
  refreshUpdates: (
    scope?: RefreshUpdatesScope,
  ) => Promise<RefreshUpdatesResult>;
  queueComponentUpdates: () => Promise<boolean>;
  dismissFailure: () => void;
}

const DesktopUpdateContext = createContext<ContextValue | null>(null);

const THROUGHPUT_WINDOW_MS = 5_000;

function toErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return JSON.stringify(err);
}

export function DesktopUpdateProvider({ children }: { children: ReactNode }) {
  const [confirmation, setConfirmation] =
    useState<UpdateConfirmationRequest | null>(null);
  const [phase, setPhase] = useState<UpdatePhase>("idle");
  const [isBackground, setIsBackground] = useState(false);
  const [hasUpdate, setHasUpdate] = useState(false);
  const [componentUpdateCount, setComponentUpdateCount] = useState(0);
  const [supportsLaterInstall, setSupportsLaterInstall] = useState(false);
  const [version, setVersion] = useState("");
  const [body, setBody] = useState("");
  const [downloaded, setDownloaded] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const [throughputBps, setThroughputBps] = useState(0);
  const [error, setError] = useState<UpdateError | null>(null);
  const [checkWarning, setCheckWarning] = useState<string | null>(null);

  const samplesRef = useRef<{ t: number; downloaded: number }[]>([]);
  const cachedVersionRef = useRef<string | null>(null);
  const cacheProbeIdRef = useRef(0);
  const componentsDeferredRef = useRef(false);
  const componentsDisabledRef = useRef(false);
  const componentUpdatesRef = useRef<ComponentUpdateItem[]>([]);
  const compatibleDesktopVersionRef = useRef<string | null>(null);

  const refreshComponentUpdates = useCallback(async (): Promise<number> => {
    try {
      const result = await api.checkComponentUpdates();
      componentsDisabledRef.current = result.enabled === false;
      componentsDeferredRef.current = result.deferred === true;
      compatibleDesktopVersionRef.current =
        result.compatible_desktop_version ?? null;
      componentUpdatesRef.current = result.updates;
      setComponentUpdateCount(result.updates.length);
      return result.updates.length;
    } catch (err) {
      // Never leave a stale badge/action behind after the source could not be
      // checked. The caller still receives the error and can block install.
      setComponentUpdateCount(0);
      componentUpdatesRef.current = [];
      compatibleDesktopVersionRef.current = null;
      throw err;
    }
  }, []);

  const refreshDesktopUpdate = useCallback(async (): Promise<{
    available: boolean;
    version: string;
    body: string;
  }> => {
    if (!isDesktopApp()) {
      return { available: false, version: "", body: "" };
    }
    // A cache validated at startup may since have been installed or removed.
    // Let the native updater validate it again against the running desktop.
    ++cacheProbeIdRef.current;
    let cachedVersion: string | null = null;
    try {
      cachedVersion = await checkCachedUpdate();
    } catch (err) {
      console.warn("[updates] cached update check failed", err);
    }
    cachedVersionRef.current = cachedVersion;
    setPhase((previous) =>
      cachedVersion
        ? "downloaded"
        : previous === "downloaded" || previous === "failed"
        ? "idle"
        : previous,
    );
    setIsBackground(Boolean(cachedVersion));
    setError(null);

    const applyInfo = (
      info: {
        version: string;
        body?: string | null;
        supportsLaterInstall?: boolean;
      } | null,
    ) => {
      const nextVersion = cachedVersion || info?.version || "";
      // Cached installers and release notes must refer to the same release.
      const nextBody =
        info?.version === nextVersion ? info.body?.trim() ?? "" : "";
      setVersion(nextVersion);
      setBody(nextBody);
      setHasUpdate(Boolean(nextVersion));
      setSupportsLaterInstall(
        Boolean(cachedVersion || info?.supportsLaterInstall),
      );
      return {
        available: Boolean(nextVersion),
        version: nextVersion,
        body: nextBody,
      };
    };
    try {
      const info = await checkDesktopUpdate();
      return applyInfo(info);
    } catch (err) {
      console.warn("[updates] desktop update check failed", err);
      const cached = applyInfo(null);
      if (cached.available) return cached;
      throw err;
    }
  }, []);

  const refreshUpdates = useCallback(
    async (
      scope: RefreshUpdatesScope = "all",
    ): Promise<RefreshUpdatesResult> => {
      setCheckWarning(null);
      // Post-restart resume must probe signed components even if a leftover
      // desktop-core advertisement would otherwise skip that check.
      if (scope === "components") {
        const componentCount = await refreshComponentUpdates();
        return {
          available: componentCount > 0,
          hasCoreUpdate: false,
          componentsChecked: true,
          componentsDisabled: componentsDisabledRef.current,
          ...(componentsDeferredRef.current && { componentsDeferred: true }),
          componentCount,
          components: componentUpdatesRef.current,
          version: "",
          body: "",
        };
      }
      let core: { available: boolean; version: string; body: string } = {
        available: false,
        version: "",
        body: "",
      };
      let coreError: unknown = null;
      try {
        core = await refreshDesktopUpdate();
      } catch (err) {
        coreError = err;
      }
      if (core.available) {
        // Only a verified manifest for this exact desktop release can replace
        // the full updater. Legacy/incompatible/unavailable manifests retain
        // the bridge installer path; an explicitly cached installer stays usable.
        if (!cachedVersionRef.current && core.version) {
          try {
            const componentCount = await refreshComponentUpdates();
            if (compatibleDesktopVersionRef.current === core.version) {
              setHasUpdate(false);
              setVersion("");
              setBody("");
              setSupportsLaterInstall(false);
              return {
                available: componentCount > 0,
                hasCoreUpdate: false,
                componentsChecked: true,
                componentsDisabled: componentsDisabledRef.current,
                ...(componentsDeferredRef.current && {
                  componentsDeferred: true,
                }),
                componentCount,
                components: componentUpdatesRef.current,
                version: "",
                body: "",
              };
            }
          } catch (err) {
            console.warn(
              "[updates] component probe failed; desktop installer remains available",
              err,
            );
          }
        }
        setComponentUpdateCount(0);
        componentUpdatesRef.current = [];
        return {
          available: true,
          hasCoreUpdate: true,
          componentsChecked: false,
          componentCount: 0,
          components: [],
          version: core.version,
          body: core.body,
        };
      }
      let componentCount = 0;
      try {
        componentCount = await refreshComponentUpdates();
      } catch (err) {
        if (coreError) {
          throw new Error(
            `Desktop: ${toErrorMessage(
              coreError,
            )}; Components: ${toErrorMessage(err)}`,
          );
        }
        throw err;
      }
      if (coreError) {
        if (componentCount <= 0) {
          throw coreError instanceof Error
            ? coreError
            : new Error(`Desktop: ${toErrorMessage(coreError)}`);
        }
        setCheckWarning(`Desktop: ${toErrorMessage(coreError)}`);
      }
      return {
        available: componentCount > 0,
        hasCoreUpdate: false,
        componentsChecked: true,
        componentsDisabled: componentsDisabledRef.current,
        ...(componentsDeferredRef.current && { componentsDeferred: true }),
        componentCount,
        components: componentUpdatesRef.current,
        version: "",
        body: "",
      };
    },
    [refreshComponentUpdates, refreshDesktopUpdate],
  );

  // Probe only the local cache on mount. Remote core/component discovery is
  // deliberately owned by the version-number update button so startup never
  // contacts OSS or starts an update flow without an explicit user action.
  useEffect(() => {
    if (!isDesktopApp()) return;
    let cancelled = false;
    const cacheProbeId = ++cacheProbeIdRef.current;

    // Check if there's a cached (already downloaded) update on disk.
    checkCachedUpdate()
      .then((cachedVersion) => {
        if (
          cancelled ||
          cacheProbeId !== cacheProbeIdRef.current ||
          !cachedVersion
        )
          return;
        cachedVersionRef.current = cachedVersion;
        setVersion(cachedVersion);
        setHasUpdate(true);
        setSupportsLaterInstall(true);
        setPhase("downloaded");
        setIsBackground(true);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const queueComponentUpdates = useCallback(async () => {
    // Re-check immediately before queuing. Used only after the desktop core
    // is current; a source failure must not look like "nothing to install".
    const available = await refreshComponentUpdates();
    setCheckWarning(null);
    if (available <= 0) return false;
    const result = await api.queueAllComponentUpdates();
    const queued = result.queued.length > 0;
    if (queued) setComponentUpdateCount(0);
    return queued;
  }, [refreshComponentUpdates]);

  const handleProgress = useCallback((p: UpdateProgress) => {
    const now = Date.now();
    samplesRef.current.push({ t: now, downloaded: p.downloaded });
    samplesRef.current = samplesRef.current.filter(
      (s) => now - s.t <= THROUGHPUT_WINDOW_MS,
    );
    const oldest = samplesRef.current[0];
    const dt = oldest ? (now - oldest.t) / 1000 : 0;
    const dBytes = oldest ? p.downloaded - oldest.downloaded : 0;
    setPhase("downloading");
    setDownloaded(p.downloaded);
    setTotal(p.total ?? null);
    setThroughputBps(dt > 0 ? Math.max(0, dBytes / dt) : 0);
  }, []);

  const beginUpdate = useCallback((background: boolean) => {
    samplesRef.current = [];
    setIsBackground(background);
    setPhase("checking");
    setDownloaded(0);
    setTotal(null);
    setThroughputBps(0);
    setError(null);
  }, []);

  // Subscribe to Rust-side update:* events.
  useEffect(() => {
    if (!isDesktopApp()) return;
    let unlisten: (() => void) | null = null;
    let cancelled = false;
    onUpdateEvent({
      onCheckStart: () => setPhase("checking"),
      onDownloadProgress: handleProgress,
      onConfirmation: (request) => {
        setPhase("downloaded");
        setIsBackground(true);
        setConfirmation(request);
      },
      onCancelled: () => {
        setConfirmation(null);
        setPhase("downloaded");
        setIsBackground(true);
      },
      onInstallStart: () => {
        setConfirmation(null);
        setIsBackground(false);
        setPhase("installing");
      },
      onDownloadDone: (payload) => {
        ++cacheProbeIdRef.current;
        cachedVersionRef.current = payload.version;
        setHasUpdate(true);
        setPhase("downloaded");
        setVersion(payload.version);
        setBody("");
      },
      onError: (err) => {
        setConfirmation(null);
        if (err.stage === "install") setIsBackground(false);
        setPhase("failed");
        setError(err);
      },
    }).then((u) => {
      if (cancelled) u();
      else unlisten = u;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [handleProgress]);

  // Download while the workspace stays usable; confirm before installation.
  const startInstall = useCallback(async () => {
    beginUpdate(true);
    try {
      await installDesktopUpdate();
    } catch (err) {
      setPhase("failed");
      setError({ stage: "check", kind: "other", message: toErrorMessage(err) });
      throw err;
    }
  }, [beginUpdate]);

  // "Update Later" caches the update in the background, no UI takeover.
  const startBackgroundDownload = useCallback(async () => {
    beginUpdate(true);
    try {
      await downloadDesktopUpdate();
    } catch (err) {
      setPhase("failed");
      setError({ stage: "check", kind: "other", message: toErrorMessage(err) });
      throw err;
    }
  }, [beginUpdate]);

  // Install a previously downloaded update.
  const installDownloadedFn = useCallback(async () => {
    setIsBackground(true);
    setPhase("checking");
    setError(null);
    try {
      await installDownloadedUpdate();
    } catch (err) {
      setPhase("failed");
      setIsBackground(false);
      setError({
        stage: "install",
        kind: "other",
        message: toErrorMessage(err),
      });
      throw err;
    }
  }, []);

  const dismissFailure = useCallback(() => {
    setPhase("idle");
    setError(null);
    setIsBackground(false);
  }, []);

  const value = useMemo<ContextValue>(
    () => ({
      phase,
      isBackground,
      hasCoreUpdate: hasUpdate || phase === "downloaded",
      hasUpdate: hasUpdate || phase === "downloaded",
      componentUpdateCount,
      supportsLaterInstall,
      version,
      body,
      downloaded,
      total,
      throughputBps,
      error,
      checkWarning,
      startInstall,
      startBackgroundDownload,
      installDownloaded: installDownloadedFn,
      retry: startInstall,
      refreshUpdates,
      queueComponentUpdates,
      dismissFailure,
    }),
    [
      phase,
      isBackground,
      hasUpdate,
      componentUpdateCount,
      supportsLaterInstall,
      version,
      body,
      downloaded,
      total,
      throughputBps,
      error,
      checkWarning,
      startInstall,
      startBackgroundDownload,
      installDownloadedFn,
      dismissFailure,
      refreshUpdates,
      queueComponentUpdates,
    ],
  );

  return (
    <DesktopUpdateContext.Provider value={value}>
      {children}
      {confirmation && (
        <UpdateConfirmation
          key={confirmation.requestId}
          request={confirmation}
        />
      )}
    </DesktopUpdateContext.Provider>
  );
}

export function useDesktopUpdate(): ContextValue {
  const ctx = useContext(DesktopUpdateContext);
  if (!ctx) {
    throw new Error(
      "useDesktopUpdate must be used inside <DesktopUpdateProvider>",
    );
  }
  return ctx;
}
