/**
 * usePluginLoader.ts — plugin loading utility
 *
 * Fetches the plugin list, then dynamically imports each frontend bundle
 * via a same-origin URL so plugins can self-register into the
 * `pluginSystem` singleton (hostExternals.ts).
 *
 * Exports `loadAllPlugins()` — the single function PluginContext calls —
 * plus `loadPawApp()` to mount one newly installed PawApp without a reload.
 */

import { getApiToken, getApiUrl } from "../api/config";
import { removePluginRuntime } from "./pluginRuntimeCleanup";
import { harnessRegistry, refreshHarnessCatalog } from "./harnesses";
import { subscribeToPluginChanges } from "../utils/pluginChangeEvents";
import { routeRegistry } from "./registry/store";
import { notifyPluginChange } from "../utils/pluginChangeEvents";
import { loadHostUiDependencies } from "./hostUiDependencies";
import {
  clearPluginSdkDeclarations,
  replacePluginSdkDeclarations,
} from "./registry/pluginSdk";

export interface PluginLoadSummary {
  loaded: number;
  failed: string[];
}

interface FrontendPluginInfo {
  id: string;
  name: string;
  enabled?: boolean;
  plugin_type?: string;
  frontend_entry?: string;
  version?: string;
  frontend_revision?: string;
  status?: string;
  harnesses?: string[];
  sdk_version?: string;
  sdk_capabilities?: string[];
}

// Plugin bundles register capabilities through global host APIs as a side
// effect. Re-executing the same bundle duplicates routes, menu items, chat
// slots, and React keys. Manifest refreshes must therefore be idempotent per
// plugin revision while still allowing an upgraded bundle to run.
const loadedPluginRevisions = new Map<string, string>();
let observedManifestRevision = "";

export class PawAppStartingError extends Error {
  name = "PawAppStartingError";
}

const loadingPlugins = new Map<string, Promise<void>>();
const pendingRequests = new Map<
  string,
  { intent: number; promise: Promise<void> }
>();
let manifestRequest = 0;
let lastSdkManifest = 0;
let intentSequence = 0;
const pluginIntents = new Map<string, number>();

let revision = 0;
let stopChanges: (() => void) | undefined;

function watchChanges(): void {
  if (stopChanges) return;
  const reconcile = () => {
    harnessRegistry.invalidateCatalog();
    void refreshHarnessCatalog()
      .then(async () => {
        const pending = new Set<string>();
        for (const row of harnessRegistry.getSnapshot()) {
          if (!row.plugin_id) continue;
          if (row.status !== "available") removePluginRuntime(row.plugin_id);
          else if (!harnessRegistry.getSettings(row.id))
            pending.add(row.plugin_id);
        }
        await Promise.allSettled([...pending].map(reloadFrontendPlugin));
      })
      .catch((error) =>
        console.warn("[PluginLoader] catalog refresh failed:", error),
      );
  };
  const stopPlugins = subscribeToPluginChanges(() => {
    revision += 1;
    reconcile();
  });
  window.addEventListener("qwenpaw:auth-changed", reconcile);
  stopChanges = () => {
    stopPlugins();
    window.removeEventListener("qwenpaw:auth-changed", reconcile);
  };
}

function isHarnessFrontend(plugin: FrontendPluginInfo): boolean {
  return (
    Boolean(plugin.harnesses?.length) ||
    harnessRegistry.getSnapshot().some((row) => row.plugin_id === plugin.id)
  );
}

function navigationPlugin(plugin: FrontendPluginInfo): boolean {
  return plugin.id === "ugsci" || plugin.id === "flowforge";
}

function canExecute(plugin: FrontendPluginInfo): boolean {
  const bundledEntry =
    navigationPlugin(plugin) &&
    plugin.status === "starting" &&
    plugin.frontend_entry === "ui/dist/index.js?bundled=1" &&
    !isHarnessFrontend(plugin);
  if (
    !plugin.frontend_entry ||
    plugin.enabled === false ||
    (plugin.status !== undefined && plugin.status !== "active" && !bundledEntry)
  )
    return false;
  const catalog = harnessRegistry.getSnapshot();
  const declared =
    plugin.harnesses ??
    catalog.filter((row) => row.plugin_id === plugin.id).map((row) => row.id);
  return declared.every((id) =>
    catalog.some(
      (row) =>
        row.id === id &&
        row.plugin_id === plugin.id &&
        row.status === "available",
    ),
  );
}

function clearRuntime(pluginId: string): void {
  removePluginRuntime(pluginId);
  loadedPluginRevisions.delete(pluginId);
}

/** Startup, refresh and explicit reload share one lifecycle per plugin. */
function enqueue(
  pluginId: string,
  operation: () => Promise<void>,
): Promise<void> {
  const previous = loadingPlugins.get(pluginId);
  const next = (previous ? previous.catch(() => undefined) : Promise.resolve())
    .then(operation)
    .finally(() => {
      if (loadingPlugins.get(pluginId) === next)
        loadingPlugins.delete(pluginId);
    });
  loadingPlugins.set(pluginId, next);
  return next;
}

function authHeaders(): Record<string, string> {
  const token = getApiToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function resolveUrl(pluginId: string, apiPath: string): string {
  return getApiUrl(`frontend_plugin/${pluginId}/files/${apiPath}`);
}

export async function fetchFrontendPlugins(
  pawAppId?: string,
): Promise<FrontendPluginInfo[]> {
  const request = ++intentSequence;
  const query = pawAppId ? `?pawapp_id=${encodeURIComponent(pawAppId)}` : "";
  const response = await fetch(getApiUrl(`/frontend_plugin${query}`), {
    headers: authHeaders(),
  });
  if (!response.ok) {
    if (pawAppId && response.status === 503) {
      const body = await response.json().catch(() => null);
      if (body?.detail?.code === "PAWAPP_DISCOVERING") {
        throw new PawAppStartingError(`PawApp is starting: ${pawAppId}`);
      }
    }
    throw new Error(`Failed to list frontend plugins (${response.status})`);
  }
  const plugins: FrontendPluginInfo[] = await response.json();
  // Startup, app discovery and hot updates fetch the same catalog. An older
  // response must not revoke or restore capabilities after a newer one.
  if (request < lastSdkManifest) return plugins;
  lastSdkManifest = request;
  replacePluginSdkDeclarations(
    plugins.map((plugin) => ({
      id: plugin.id,
      sdkVersion: plugin.sdk_version,
      sdkCapabilities: plugin.sdk_capabilities,
    })),
  );
  return plugins;
}

/** Fetch authenticated scripts before evaluating them once. An evaluation
 * error can follow partial registration, so it must never trigger a second
 * import of the same code. Direct import is only a pre-evaluation fallback. */
function requirePawAppFrontend(pluginId: string, plugin?: FrontendPluginInfo) {
  if (!plugin?.frontend_entry || plugin.plugin_type !== "app") {
    throw new Error(`PawApp frontend plugin not found: ${pluginId}`);
  }
  if (
    plugin.status === "registered" &&
    plugin.enabled !== false &&
    !isHarnessFrontend(plugin)
  ) {
    throw new PawAppStartingError(`PawApp is starting: ${pluginId}`);
  }
  if (
    plugin.enabled === false ||
    (plugin.status !== undefined && plugin.status !== "active")
  ) {
    throw new Error(`PawApp frontend plugin is unavailable: ${pluginId}`);
  }
}

export async function checkPawAppFrontend(
  appId: string,
  entryPage: string,
): Promise<void> {
  if (hasAppRoute(appId, entryPage)) return;
  const plugins = await fetchFrontendPlugins(appId);
  requirePawAppFrontend(
    appId,
    plugins.find((plugin) => plugin.id === appId),
  );
}

async function executePluginScript(
  entryUrl: string,
  version?: string,
  prefetchedResponse?: Promise<Response | undefined>,
  assertExecutable?: () => void,
): Promise<void> {
  // Versioned URLs re-use the WebView disk cache between launches while still
  // invalidating immediately after a plugin upgrade.
  const versionedUrl = version
    ? `${entryUrl}${entryUrl.includes("?") ? "&" : "?"}v=${encodeURIComponent(
        version,
      )}`
    : entryUrl;

  // Strategy 1: Fetch + Blob URL import (most reliable in Tauri WebView).
  const response = await (prefetchedResponse ??
    fetchPluginScript(versionedUrl));

  // An HTTP error is authoritative. A direct import would request the same
  // resource again and can mask the useful status with a module-loader error.
  if (response && !response.ok) {
    throw new Error(`HTTP ${response.status} for ${entryUrl}`);
  }

  if (response) {
    const jsText = await response.text();
    await loadHostUiDependencies();
    assertExecutable?.();
    const blobUrl = URL.createObjectURL(
      new Blob([jsText], { type: "text/javascript" }),
    );
    try {
      await import(/* @vite-ignore */ blobUrl);
      return;
    } finally {
      URL.revokeObjectURL(blobUrl);
    }
  }

  // Strategy 2: Direct same-origin dynamic import (fallback).
  // In some environments (e.g. web dev mode), this may work when the
  // Blob URL approach doesn't.
  await loadHostUiDependencies();
  assertExecutable?.();
  await import(/* @vite-ignore */ versionedUrl);
}

function fetchPluginScript(
  versionedUrl: string,
): Promise<Response | undefined> {
  return fetch(versionedUrl, {
    headers: authHeaders(),
    cache: "default",
  }).catch((fetchError) => {
    console.warn(
      `[PluginLoader] Failed to fetch ${versionedUrl}, will try direct import fallback:`,
      fetchError,
    );
    return undefined;
  });
}

interface LoadPluginOptions {
  force?: boolean;
  expectedType?: "app";
  entryPage?: string;
}

function hasAppRoute(pluginId: string, entryPage?: string): boolean {
  return routeRegistry
    .snapshot()
    .some(
      (route) =>
        route.source === pluginId &&
        route.path.startsWith("/apps/") &&
        (!entryPage || route.path === entryPage),
    );
}

async function executeFrontendPlugin(
  plugin: FrontendPluginInfo,
  options: LoadPluginOptions = {},
  prefetchedResponse?: Promise<Response | undefined>,
): Promise<void> {
  const version = plugin.frontend_revision || plugin.version || "0";
  const started = revision;
  const assertExecutable = () => {
    if (started !== revision || !canExecute(plugin))
      throw new Error(
        `Plugin became unavailable before execution: ${plugin.id}`,
      );
  };
  try {
    assertExecutable();
    if (options.force || loadedPluginRevisions.get(plugin.id) !== version) {
      clearRuntime(plugin.id);
      await executePluginScript(
        resolveUrl(plugin.id, plugin.frontend_entry!),
        version,
        prefetchedResponse,
        assertExecutable,
      );
    }
    if (
      options.expectedType === "app" &&
      !hasAppRoute(plugin.id, options.entryPage)
    ) {
      throw new Error(`PawApp ${plugin.id} did not register its app route`);
    }
    loadedPluginRevisions.set(plugin.id, version);
  } catch (error) {
    clearRuntime(plugin.id);
    throw error;
  }
}

/** Load every installed frontend plugin during Console startup. */
export async function loadAllPlugins(
  beforeExecute?: Promise<unknown>,
  waitForNavigation?: (registered: Promise<unknown>) => Promise<void>,
): Promise<PluginLoadSummary> {
  watchChanges();
  const request = ++intentSequence;
  manifestRequest = request;
  let plugins: FrontendPluginInfo[];
  try {
    plugins = await fetchFrontendPlugins();
  } catch (error) {
    console.warn("[PluginLoader] failed to fetch plugin list:", error);
    return { loaded: 0, failed: [] };
  }
  if (request !== manifestRequest) return { loaded: 0, failed: [] };
  const schedule = (plugin: FrontendPluginInfo) => {
    if ((pluginIntents.get(plugin.id) ?? 0) > request) return Promise.resolve();
    pluginIntents.set(plugin.id, request);
    const revision = plugin.frontend_revision || plugin.version || "0";
    const entryUrl = resolveUrl(plugin.id, plugin.frontend_entry!);
    const prefetched =
      loadedPluginRevisions.get(plugin.id) === revision
        ? undefined
        : fetchPluginScript(
            `${entryUrl}${
              entryUrl.includes("?") ? "&" : "?"
            }v=${encodeURIComponent(revision)}`,
          );
    return enqueue(plugin.id, async () => {
      await beforeExecute;
      if (request !== manifestRequest) return;
      await executeFrontendPlugin(plugin, {}, prefetched);
    });
  };

  // On first paint the two primary navigation plugins get the network and
  // main thread first. Use the same per-revision execution queue as reloads.
  const earlyLoads = new Map<string, Promise<void>>();
  if (waitForNavigation) {
    for (const plugin of plugins) {
      if (
        navigationPlugin(plugin) &&
        !isHarnessFrontend(plugin) &&
        canExecute(plugin)
      ) {
        // Start the shared UI imports alongside the first navigation script.
        // executePluginScript still waits for them before evaluating it.
        if (!earlyLoads.size) void loadHostUiDependencies().catch(() => {});
        earlyLoads.set(plugin.id, schedule(plugin));
      }
    }
    await waitForNavigation(Promise.allSettled(earlyLoads.values()));
  }
  if (plugins.some(isHarnessFrontend))
    await refreshHarnessCatalog().catch(() => {});
  // A slow earlier manifest must not restore plugins removed by a newer one.
  if (request !== manifestRequest) return { loaded: 0, failed: [] };
  observedManifestRevision = JSON.stringify(
    plugins
      .map((plugin) => [
        plugin.id,
        plugin.frontend_revision || plugin.version,
        plugin.enabled,
      ])
      .sort(),
  );
  const loadable = plugins.filter(canExecute);
  const loadableIds = new Set(loadable.map((plugin) => plugin.id));
  const removals = [
    ...new Set([...loadedPluginRevisions.keys(), ...loadingPlugins.keys()]),
  ]
    .filter(
      (id) => !loadableIds.has(id) && (pluginIntents.get(id) ?? 0) <= request,
    )
    .map((id) => {
      pluginIntents.set(id, request);
      return enqueue(id, async () => {
        if (pluginIntents.get(id) === request) clearRuntime(id);
      });
    });
  const loads = loadable.map(
    (plugin) => earlyLoads.get(plugin.id) ?? schedule(plugin),
  );
  const [results] = await Promise.all([
    Promise.allSettled(loads),
    Promise.all(removals),
  ]);
  const failed = results.flatMap((result, index) =>
    result.status === "rejected"
      ? [`${loadable[index].id}: ${result.reason}`]
      : [],
  );
  return { loaded: loadable.length - failed.length, failed };
}

function loadFrontendPlugin(
  pluginId: string,
  options: LoadPluginOptions = {},
): Promise<void> {
  watchChanges();
  const key = `${pluginId}:${!!options.force}:${options.expectedType || ""}:${
    options.entryPage || ""
  }`;
  const pending = pendingRequests.get(key);
  if (pending && pending.intent === pluginIntents.get(pluginId))
    return pending.promise;
  const intent = ++intentSequence;
  pluginIntents.set(pluginId, intent);
  const promise = enqueue(pluginId, async () => {
    const plugins = await fetchFrontendPlugins(
      options.expectedType === "app" ? pluginId : undefined,
    );
    const plugin = plugins.find((item) => item.id === pluginId);
    if (options.expectedType === "app") {
      try {
        requirePawAppFrontend(pluginId, plugin);
      } catch (error) {
        clearRuntime(pluginId);
        throw error;
      }
    }
    if (plugin && isHarnessFrontend(plugin))
      await refreshHarnessCatalog().catch(() => {});
    if (!plugin || !canExecute(plugin)) {
      clearRuntime(pluginId);
      if (options.expectedType === "app") {
        throw new Error(`PawApp frontend plugin not found: ${pluginId}`);
      }
      return;
    }
    if (options.expectedType && plugin.plugin_type !== options.expectedType) {
      clearRuntime(pluginId);
      throw new Error(`PawApp frontend plugin not found: ${pluginId}`);
    }
    await executeFrontendPlugin(plugin, options);
  }).finally(() => {
    if (pendingRequests.get(key)?.promise === promise)
      pendingRequests.delete(key);
  });
  pendingRequests.set(key, { intent, promise });
  return promise;
}

/** Load one newly installed PawApp without reloading the page. */
export function loadPawApp(
  appId: string,
  entryPage?: string,
  options: { force?: boolean } = {},
): Promise<void> {
  return loadFrontendPlugin(appId, {
    ...options,
    expectedType: "app",
    entryPage,
  });
}

/** Force reload an installed PawApp after an update. */
export function reloadPawApp(appId: string, entryPage?: string): Promise<void> {
  return loadFrontendPlugin(appId, {
    expectedType: "app",
    entryPage,
    force: true,
  });
}

/** Ensure a frontend is present, joining any installation reload in flight. */
export function ensureFrontendPlugin(pluginId: string): Promise<void> {
  return loadFrontendPlugin(pluginId);
}

/** Reload a frontend plugin after installation or update. */
export function reloadFrontendPlugin(pluginId: string): Promise<boolean> {
  return loadFrontendPlugin(pluginId, { force: true }).then(() => true);
}

/** Revoke unavailable UI after an authoritative backend state change. */
export function unloadFrontendPlugin(
  pluginId: string,
  beforeRemove?: () => void,
): Promise<void> {
  pluginIntents.set(pluginId, ++intentSequence);
  return enqueue(pluginId, async () => {
    try {
      beforeRemove?.();
    } finally {
      clearRuntime(pluginId);
    }
  });
}

/** Reset pending loads between unit tests. */
export function resetPawAppLoaderForTests(): void {
  loadingPlugins.clear();
  stopChanges?.();
  stopChanges = undefined;
  revision = 0;
  pendingRequests.clear();
  loadedPluginRevisions.clear();
  observedManifestRevision = "";
  manifestRequest = 0;
  lastSdkManifest = 0;
  clearPluginSdkDeclarations();
  intentSequence = 0;
  pluginIntents.clear();
}

/** Observe backend hot updates in every open browser and native window. */
export async function synchronizeFrontendPlugins(): Promise<void> {
  const previous = JSON.stringify([...loadedPluginRevisions]);
  const previousManifest = observedManifestRevision;
  await loadAllPlugins();
  if (
    JSON.stringify([...loadedPluginRevisions]) !== previous ||
    observedManifestRevision !== previousManifest
  )
    notifyPluginChange();
}
