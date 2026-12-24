/**
 * PluginContext.tsx
 *
 * Reactive plugin context for the host application.
 * Subscribes to the PluginSystem singleton and exposes plugin-registered
 * routes and tool renderers to any component via usePlugins().
 *
 *  const { toolRenderConfig, pluginRoutes, loading, error } = usePlugins();
 */

import React, { createContext, useContext, useEffect, useState } from "react";
import { pluginSystem } from "./hostExternals";
import { preparePluginHost } from "./preparePluginHost";
import { waitForChatPaint } from "../pages/Chat/chatFirstPaint";
import { isExpertChatStartup } from "../utils/expertChatModePreference";
import { loadAllPlugins } from "./usePluginLoader";
import { usePluginUpdateSync } from "./usePluginUpdateSync";
import { fetchBundledPluginStatus } from "../api/modules/plugin";
import { isDesktopApp } from "../tauri/backendRuntime";
import { reportPluginUiVerification } from "../tauri/uiVerification";
import type { PluginRouteDeclaration } from "./hostExternals";
import {
  routeRegistry,
  subscribe as registrySubscribe,
} from "./registry/store";

const STARTUP_RETRY_MS = 3_000;
const STARTUP_TIMEOUT_MS = 5 * 60_000;

/** Derive the legacy PluginRouteDeclaration[] shape from routeRegistry. */
function derivePluginRoutes(): PluginRouteDeclaration[] {
  // Include both legacy (registerRoutes shim) routes and any new route.add
  // registrations from a plugin source. Built-in `core.*` routes are excluded.
  return routeRegistry
    .snapshot()
    .filter((r) => r.source !== "core")
    .map((r) => ({
      path: r.path,
      component: r.Component,
      label: r.id,
      icon: "",
    }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Context shape
// ─────────────────────────────────────────────────────────────────────────────

export interface PluginContextValue {
  /** Map of tool-name → React component. Pass to `@agentscope-ai/chat`. */
  toolRenderConfig: Record<string, React.FC<Record<string, unknown>>>;
  /** Page routes registered by plugins. Inject into the router + sidebar. */
  pluginRoutes: PluginRouteDeclaration[];
  /** True until the initial plugin-load attempt completes. */
  loading: boolean;
  /** Non-null if one or more plugins failed to load. */
  error: string | null;
}

const PluginContext = createContext<PluginContextValue>({
  toolRenderConfig: {},
  pluginRoutes: [],
  loading: true,
  error: null,
});

// ─────────────────────────────────────────────────────────────────────────────
// Provider
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Wrap your application root with `<PluginProvider>` once.
 * All descendants can then call `usePlugins()` to access plugin-registered
 * routes and tool renderers.
 */
export function PluginProvider({
  children,
  startupFallback,
}: {
  children: React.ReactNode;
  startupFallback?: React.ReactNode;
}) {
  const [navigationReady, setNavigationReady] = useState(false);
  const [toolRenderConfig, setToolRenderConfig] = useState<
    Record<string, React.FC<Record<string, unknown>>>
  >(
    pluginSystem.getToolRenderConfig() as Record<
      string,
      React.FC<Record<string, unknown>>
    >,
  );
  const [pluginRoutes, setPluginRoutes] = useState<PluginRouteDeclaration[]>(
    derivePluginRoutes(),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startupComplete, setStartupComplete] = useState(false);
  usePluginUpdateSync(startupComplete);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let retryTimer: ReturnType<typeof setTimeout>;
    // Re-sync state whenever any plugin registers new capabilities — both
    // the legacy pluginSystem (toolRenderers) and the new registry
    // (routes via shim + direct route.add) notify on change.
    const syncRenderers = () => {
      setToolRenderConfig(
        pluginSystem.getToolRenderConfig() as Record<
          string,
          React.FC<Record<string, unknown>>
        >,
      );
    };
    const unsubA = pluginSystem.subscribe(syncRenderers);
    syncRenderers();
    let previousRoutes = routeRegistry.snapshot();
    const syncRoutes = () => {
      const currentRoutes = routeRegistry.snapshot();
      if (currentRoutes !== previousRoutes) {
        previousRoutes = currentRoutes;
        setPluginRoutes(derivePluginRoutes());
      }
    };
    const unsubB = registrySubscribe(syncRoutes);
    setPluginRoutes(derivePluginRoutes());

    // Share the startup screen with backend detection. If a plugin stalls,
    // release the shell and continue loading the other plugins in parallel.
    let finishNavigation!: () => void;
    const navigationReleased = new Promise<void>((resolve) => {
      finishNavigation = resolve;
    });
    const releaseNavigation = () => {
      clearTimeout(deadline);
      if (!signal.aborted) setNavigationReady(true);
      finishNavigation();
    };
    const deadline = setTimeout(
      releaseNavigation,
      isDesktopApp() ? 3000 : 1800,
    );
    const waitForNavigation = (registered: Promise<unknown>) => {
      void registered.then(releaseNavigation);
      if (isExpertChatStartup()) {
        return navigationReleased.then(waitForChatPaint);
      }
      return navigationReleased;
    };

    const timeoutAt = Date.now() + STARTUP_TIMEOUT_MS;
    let legacyPolls = 0;
    const load = async (initial = false) => {
      const hostSdkReady = preparePluginHost();
      // The manifest may arrive later than an SDK import failure. Handle
      // that rejection now and propagate it to each queued plugin.
      void hostSdkReady.catch(() => undefined);
      let retryScheduled = false;
      try {
        const { failed, pending } = await loadAllPlugins(
          hostSdkReady,
          initial ? waitForNavigation : undefined,
          signal,
        );
        if (signal.aborted) return;
        setError(failed.length > 0 ? failed.join("; ") : null);
        void reportPluginUiVerification();

        let delay = STARTUP_RETRY_MS;
        if (pending === undefined) {
          // Older desktop backends still expose a bare list. Their bundled
          // status is the only way to tell a partial startup from completion.
          const status = await fetchBundledPluginStatus().catch(() => null);
          if (status?.state === "ready") return;
          delay = ++legacyPolls <= 10 ? 300 : 1500;
        } else if (!pending) return;
        if (!signal.aborted && Date.now() + delay <= timeoutAt) {
          retryScheduled = true;
          retryTimer = setTimeout(() => void load(), delay);
        }
      } catch (loadError) {
        if (!signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Plugin initialization failed",
          );
        }
      } finally {
        if (initial) releaseNavigation();
        if (!signal.aborted) {
          setLoading(false);
          // Startup already polls pending entries. Avoid racing it with the
          // background update loop, but let the latter recover after timeout.
          if (!retryScheduled) setStartupComplete(true);
        }
      }
    };
    void load(true);

    return () => {
      controller.abort();
      clearTimeout(retryTimer);
      releaseNavigation();
      unsubA();
      unsubB();
    };
  }, []);

  return (
    <PluginContext.Provider
      value={{ toolRenderConfig, pluginRoutes, loading, error }}
    >
      {navigationReady || startupFallback === undefined
        ? children
        : startupFallback}
    </PluginContext.Provider>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Consumer hook
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Consume the global plugin context.
 *
 * ```tsx
 * const { toolRenderConfig, pluginRoutes, loading } = usePlugins();
 * ```
 */
export function usePlugins(): PluginContextValue {
  return useContext(PluginContext);
}
