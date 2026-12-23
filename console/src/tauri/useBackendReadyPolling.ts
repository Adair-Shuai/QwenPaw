import { useCallback, useEffect, useRef, useState } from "react";
import {
  backendConsoleUrl,
  getBackendStartupError,
  initRuntimeApiBaseUrl,
  restartBackend,
  shouldUseTauriStartupGate,
} from "./backendRuntime";

export type BackendReadyStatus = "checking" | "ready" | "timeout" | "error";

export const BACKEND_POLL_INTERVAL_MS = 1000;
export const BACKEND_POLL_TIMEOUT_SECONDS = 1800;
export const BACKEND_REQUEST_TIMEOUT_MS = 2500;
export const BACKEND_STARTUP_ERROR_POLL_INTERVAL_MS = 3000;

export interface StartupProgress {
  ready: boolean;
  stage: string;
  message: string;
  progress: number;
  current?: number | null;
  total?: number | null;
  detail?: string | null;
  first_run?: boolean;
  error?: string | null;
  elapsed_seconds?: number;
}

async function isBackendHttpReady(apiBaseUrl: string): Promise<boolean> {
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    BACKEND_REQUEST_TIMEOUT_MS,
  );
  try {
    const response = await fetch(`${apiBaseUrl}/api/version`, {
      signal: controller.signal,
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface BackendReadyPollingState {
  shouldGate: boolean;
  status: BackendReadyStatus;
  elapsed: number;
  totalSec: number;
  errorMessage: string;
  readyUrl: string;
  startup: StartupProgress | null;
  retry: () => void;
}

export default function useBackendReadyPolling(): BackendReadyPollingState {
  const shouldGate = shouldUseTauriStartupGate();
  const [status, setStatus] = useState<BackendReadyStatus>("checking");
  const [elapsed, setElapsed] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [readyUrl, setReadyUrl] = useState("");
  const [startup, setStartup] = useState<StartupProgress | null>(null);
  const runRef = useRef(0);
  const cancelPollingRef = useRef<(() => void) | null>(null);

  const cancelPolling = useCallback(() => {
    runRef.current += 1;
    cancelPollingRef.current?.();
    cancelPollingRef.current = null;
  }, []);

  const showStartupFailure = useCallback(
    async (runId: number, fallbackStatus: BackendReadyStatus = "timeout") => {
      const startupError = await getBackendStartupError().catch(() => "");
      if (runRef.current !== runId) return;
      if (startupError) {
        setStartup(null);
        setErrorMessage(startupError);
        setStatus("error");
      } else {
        setStatus(fallbackStatus);
      }
    },
    [],
  );

  const startPolling = useCallback(() => {
    cancelPolling();
    const runId = runRef.current;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;

    cancelPollingRef.current = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      controller?.abort();
      controller = null;
    };

    setStatus("checking");
    setElapsed(0);
    setErrorMessage("");
    setReadyUrl("");
    setStartup(null);

    const start = Date.now();
    let lastStartupErrorCheckAt = 0;

    const checkStartupError = async (): Promise<boolean> => {
      const startupError = await getBackendStartupError().catch(() => "");
      if (runRef.current !== runId) return true;
      if (!startupError) return false;

      setStartup(null);
      setErrorMessage(startupError);
      setStatus("error");
      return true;
    };

    const poll = async () => {
      const apiBaseUrl = await initRuntimeApiBaseUrl().catch(() => "");
      if (runRef.current !== runId) return;

      if (apiBaseUrl) {
        try {
          // The sidecar is usable as soon as its lightweight HTTP endpoint
          // responds. Do not keep the entire WebView behind agent/plugin
          // warm-up; those stages expose their own progress after navigation.
          if (await isBackendHttpReady(apiBaseUrl)) {
            if (runRef.current !== runId) return;
            setReadyUrl(backendConsoleUrl(apiBaseUrl));
            setStatus("ready");
            return;
          }
          if (runRef.current !== runId) return;
          controller = new AbortController();
          const timeoutId = setTimeout(
            () => controller?.abort(),
            BACKEND_REQUEST_TIMEOUT_MS,
          );
          try {
            const res = await fetch(`${apiBaseUrl}/api/startup/status`, {
              signal: controller.signal,
              cache: "no-store",
            });
            if (runRef.current === runId && res.ok) {
              const progress = (await res.json()) as StartupProgress;
              if (runRef.current !== runId) return;
              setStartup(progress);
              if (progress.error) {
                setErrorMessage(progress.error);
                setStatus("error");
                return;
              }
              if (progress.ready) {
                setReadyUrl(backendConsoleUrl(apiBaseUrl));
                setStatus("ready");
                return;
              }
            }
          } finally {
            clearTimeout(timeoutId);
            controller = null;
          }
        } catch {
          // Backend not ready yet.
        }
      }

      if (runRef.current !== runId) return;
      const now = Date.now();
      const seconds = Math.round((now - start) / 1000);
      if (
        lastStartupErrorCheckAt === 0 ||
        now - lastStartupErrorCheckAt >= BACKEND_STARTUP_ERROR_POLL_INTERVAL_MS
      ) {
        lastStartupErrorCheckAt = now;
        if (await checkStartupError()) {
          return;
        }
      }

      if (runRef.current !== runId) return;
      if (seconds >= BACKEND_POLL_TIMEOUT_SECONDS) {
        if (await checkStartupError()) {
          return;
        }
        if (runRef.current !== runId) return;
        setStatus("timeout");
        return;
      }

      timer = setTimeout(poll, BACKEND_POLL_INTERVAL_MS);
    };

    void poll();
  }, [cancelPolling]);

  const retry = useCallback(() => {
    cancelPolling();
    const runId = runRef.current;
    setStatus("checking");
    setElapsed(0);
    setErrorMessage("");
    setReadyUrl("");
    setStartup(null);

    restartBackend()
      .then(() => {
        if (runRef.current !== runId) return;
        startPolling();
      })
      .catch(() => {
        void showStartupFailure(runId);
      });
  }, [cancelPolling, showStartupFailure, startPolling]);

  // Keep the clock moving while IPC or a slow HTTP probe is outstanding.
  // The shared runtime's uptime can predate this window by hours.
  useEffect(() => {
    if (!shouldGate || status !== "checking") return;
    const openedAt = performance.now();
    const interval = setInterval(() => {
      const seconds = Math.floor((performance.now() - openedAt) / 1000);
      setElapsed(seconds);
      // A stalled native call can prevent the polling loop from ever
      // reaching its own deadline. Invalidate that run before allowing retry.
      if (seconds >= BACKEND_POLL_TIMEOUT_SECONDS) {
        cancelPolling();
        setStatus("timeout");
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [cancelPolling, shouldGate, status]);

  useEffect(() => {
    if (!shouldGate) return undefined;

    startPolling();

    return cancelPolling;
  }, [cancelPolling, shouldGate, showStartupFailure, startPolling]);

  return {
    shouldGate,
    status,
    elapsed,
    totalSec: BACKEND_POLL_TIMEOUT_SECONDS,
    errorMessage,
    readyUrl,
    startup,
    retry,
  };
}
