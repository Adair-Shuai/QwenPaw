import { compareVersions } from "../../utils/compareVersions";
import { notifyPluginChange } from "../../utils/pluginChangeEvents";
import { getApiUrl } from "../config";
import { buildAuthHeaders } from "../authHeaders";
import { isUGSciCatalogPlugin, UPSTREAM_PLUGIN_CDN } from "../../distribution";
import { ApiError } from "../request";
import { componentsApi } from "./components";
import type { InstallationOrigin } from "../types/community";
import { formatApiError, responseErrorMessage } from "../error";
import { requestWithPluginBusyConfirmation } from "../pluginBusy";

/** Matches the backend ``PluginType`` enum values. */
export type PluginType =
  | "tool"
  | "provider"
  | "hook"
  | "command"
  | "frontend"
  | "channel"
  | "memory"
  | "hub"
  | "app"
  | "general";

/**
 * A single plugin record returned by `GET /api/plugins`.
 */
export interface PendingPluginUpdate {
  version: string;
  source: string;
  sha256?: string;
  channel?: string;
  confirmation: "dependencies";
}

export interface PluginInfo {
  installation_origin?: InstallationOrigin | null;
  original_market_origin?: InstallationOrigin | null;
  market_source?: "platform" | "other" | "unknown" | "unverified";
  pending_update?: PendingPluginUpdate | null;
  id: string;
  name: string;
  version: string;
  description: string;
  author?: string;
  enabled: boolean;
  /** Whether the plugin is currently loaded in memory. */
  loaded: boolean;
  status?: string;
  diagnostics?: string[];
  /** Primary capability type declared in plugin.json. */
  plugin_type: PluginType;
  /** Frontend JS entry-point path (if any). */
  frontend_entry?: string;
  /**
   * Scoped market id (e.g. `@owner/name`) recorded when the plugin was
   * installed from the AgentScope plugin market; absent for local,
   * uploaded, or official-CDN installs.
   */
  market_id?: string;
}

export interface InstallPluginResult {
  diagnostics?: string[];
  id: string;
  name: string;
  version: string;
  description: string;
  author?: string;
  loaded: boolean;
  enabled?: boolean;
  status?: string;
  message: string;
}

export interface RepairPluginDependenciesResult {
  id: string;
  status: string;
  enabled: boolean;
  diagnostics: string[];
  message: string;
}

export interface DependencyUpgradeOperation {
  id: string;
  plugin_id: string;
  status:
    | "needs_confirmation"
    | "preparing"
    | "applying"
    | "waiting_restart"
    | "succeeded"
    | "failed"
    | "cancelled";
  changes: {
    name: string;
    current_version: string | null;
    target_version: string;
  }[];
  affected_instances: {
    plugin_id: string;
    instance_id: string | null;
    generation: number | null;
    origin: string;
    active: boolean;
  }[];
  requires_restart: boolean;
  message: string;
  result?: InstallPluginResult;
  error?: { code: string; message: string } | null;
  retryable?: boolean;
  instructions?: string[];
}

interface PluginErrorDetail {
  dependency_conflict?: unknown;
  code?: string;
  operation?: DependencyUpgradeOperation;
  instructions?: string[];
}

export class PluginApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly operation?: DependencyUpgradeOperation;
  readonly instructions: string[];
  readonly dependencyConflict?: unknown;

  constructor(message: string, status: number, detail: PluginErrorDetail = {}) {
    const instructions = Array.isArray(detail.instructions)
      ? detail.instructions.filter(
          (item): item is string => typeof item === "string" && Boolean(item),
        )
      : [];
    super(
      [message, ...instructions.filter((item) => !message.includes(item))].join(
        "\n",
      ),
    );
    this.name = "PluginApiError";
    this.status = status;
    this.code = detail.code;
    this.operation = detail.operation;
    this.instructions = instructions;
    this.dependencyConflict = detail.dependency_conflict;
  }
}

async function pluginResponseError(response: Response, fallback: string) {
  const payload: unknown = await response.json().catch(() => null);
  const detail =
    payload && typeof payload === "object" && "detail" in payload
      ? payload.detail
      : null;
  return new PluginApiError(
    formatApiError(payload, fallback),
    response.status,
    detail && typeof detail === "object" ? detail : {},
  );
}

async function requestDependencyUpgrade(
  id: string,
  method: "GET" | "POST" | "DELETE",
): Promise<DependencyUpgradeOperation> {
  const path = `/plugins/dependency-upgrades/${encodeURIComponent(id)}${
    method === "POST" ? "/apply" : ""
  }`;
  const response = await fetch(getApiUrl(path), {
    method,
    headers: buildAuthHeaders(),
  });
  if (!response.ok) {
    throw await pluginResponseError(
      response,
      `Dependency upgrade failed (${response.status})`,
    );
  }
  return response.json();
}

export const fetchDependencyUpgrade = (id: string) =>
  requestDependencyUpgrade(id, "GET");

export const applyDependencyUpgrade = (id: string) =>
  requestDependencyUpgrade(id, "POST");

export const cancelDependencyUpgrade = (id: string) =>
  requestDependencyUpgrade(id, "DELETE");

export interface PluginStatus {
  diagnostics?: string[];
  clean?: boolean;
  needs_restart?: boolean;
  errors?: string[];
  id: string;
  loaded: boolean;
  status?: string;
  enabled: boolean;
  version?: string;
}

export type BundledPluginState =
  | "pending"
  | "running"
  | "files_ready"
  | "registry_ready"
  | "ready"
  | "error";

export interface BundledPluginStatus {
  state: BundledPluginState;
  installed: string[];
  error?: string | null;
  loaded_count?: number;
  active_frontend_count?: number;
}

/** Entry from ``GET /api/plugins/catalog`` (official CDN manifest). */
export interface OfficialPluginCatalogEntry {
  id: string;
  plugin_id: string;
  name: string;
  description: string;
  /** Locale-keyed descriptions, e.g. { "zh-CN": "...", "en-US": "..." } */
  description_i18n?: Record<string, string>;
  version: string;
  author: string;
  kind: string;
  size: string;
  sha256: string;
  install_url: string;
  installed: boolean;
  installed_version?: string;
  upgrade_available: boolean;
  channel?: string;
}

export interface PluginUpdateInfo {
  version: string;
  source: string;
  name: string;
  channel?: string;
  sha256?: string;
}

export interface OfficialPluginCatalog {
  updated_at: string | null;
  plugins: OfficialPluginCatalogEntry[];
  error?: string | null;
}

export type PluginCatalogSource = "qwenpaw" | "ugsci";

interface RemoteCatalogFile {
  id?: string;
  plugin_id?: string;
  name?: string | Record<string, string>;
  description?: string | Record<string, string>;
  version?: string;
  author?: string;
  platform?: string;
  size?: string;
  sha256?: string;
  url?: string;
  qwenpaw_version?: { min?: string; max?: string };
}

const QWENPAW_PLUGIN_CDN = UPSTREAM_PLUGIN_CDN;

function latestPerPlugin(
  plugins: OfficialPluginCatalogEntry[],
): OfficialPluginCatalogEntry[] {
  const latest = new Map<string, OfficialPluginCatalogEntry>();
  for (const entry of plugins) {
    const current = latest.get(entry.plugin_id);
    if (!current || compareVersions(entry.version, current.version) > 0) {
      latest.set(entry.plugin_id, entry);
    }
  }
  return [...latest.values()].sort((a, b) =>
    `${a.kind}:${a.name}`.localeCompare(`${b.kind}:${b.name}`),
  );
}

function localizedValue(
  value: string | Record<string, string> | undefined,
): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value["zh-CN"] || value.zh || value["en-US"] || value.en || "";
}

function isCompatible(entry: RemoteCatalogFile, appVersion: string): boolean {
  if (!appVersion || !entry.qwenpaw_version) return true;
  // Stable bounds use the upcoming release; an explicit beta minimum
  // preserves the API boundary between beta builds, as the backend does.
  const installedVersion = appVersion.trim().replace(/^v/i, "");
  const hostVersion = installedVersion.replace(
    /^(\d+\.\d+\.\d+)[.-]?(?:alpha|beta|rc|a|b)\.?\d+(?:\+.*)?$/i,
    "$1",
  );
  const { min, max } = entry.qwenpaw_version;
  const lowerVersion =
    min && /(?:alpha|beta|rc|a|b)[.-]?\d+(?:\+.*)?$/i.test(min)
      ? installedVersion
      : hostVersion;
  if (min && compareVersions(lowerVersion, min) < 0) return false;
  if (max && compareVersions(hostVersion, max) >= 0) return false;
  return true;
}

async function installedVersionMap(): Promise<Map<string, string>> {
  const plugins = await fetchPlugins();
  const installed = new Map<string, string>();
  for (const plugin of plugins) {
    const current = installed.get(plugin.id);
    if (!current || compareVersions(plugin.version, current) > 0) {
      installed.set(plugin.id, plugin.version);
    }
  }
  return installed;
}

/**
 * Fetch the list of loaded plugins from the backend.
 */
export async function fetchPlugins(): Promise<PluginInfo[]> {
  const response = await fetch(getApiUrl("/plugins"), {
    headers: buildAuthHeaders(),
  });

  if (!response.ok) {
    console.warn("[plugin] Failed to fetch plugin list:", response.status);
    return [];
  }

  return response.json();
}

/** Persist enabled state through the host's existing lifecycle endpoint. */
export async function setPluginEnabled(
  pluginId: string,
  enabled: boolean,
  options?: { retryOnly?: true },
): Promise<PluginStatus> {
  const action = options?.retryOnly ? "retry-load" : "enabled";
  const response = await requestWithPluginBusyConfirmation(
    (interruptTasks) =>
      fetch(getApiUrl(`/plugins/${encodeURIComponent(pluginId)}/${action}`), {
        method: "POST",
        headers: { ...buildAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          ...(interruptTasks ? { interrupt_tasks: true } : {}),
        }),
      }),
    enabled ? "update" : "disable",
  );
  if (!response.ok)
    throw await pluginResponseError(
      response,
      `Activation failed (${response.status})`,
    );
  const result = await response.json();
  notifyPluginChange({
    pluginId,
    reason: enabled ? "enabled" : "disabled",
  });
  return result;
}

/**
 * Fetch the backend's bundled-plugin preparation state. The desktop HTTP
 * server becomes reachable before plugin discovery finishes, so callers must
 * not treat an early disk-scan response as the final runtime state.
 */
export async function fetchBundledPluginStatus(): Promise<BundledPluginStatus> {
  const response = await fetch(getApiUrl("/plugins/bundled/status"), {
    headers: buildAuthHeaders(),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Plugin startup status failed (${response.status})`);
  }

  return response.json();
}

/**
 * Install a plugin from a local path or HTTP(S) URL via hot-reload.
 */
export async function fetchPluginCatalog(): Promise<OfficialPluginCatalog> {
  const response = await fetch(getApiUrl("/plugins/catalog"), {
    headers: buildAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error(
      await responseErrorMessage(
        response,
        `Failed to load plugin catalog (${response.status})`,
      ),
    );
  }

  return response.json();
}

export async function fetchUGSciPluginCatalog(): Promise<OfficialPluginCatalog> {
  const [catalog, installed] = await Promise.all([
    fetchPluginCatalog(),
    installedVersionMap(),
  ]);
  const plugins = latestPerPlugin(catalog.plugins ?? [])
    .filter((entry) => isUGSciCatalogPlugin(entry))
    .map((entry) => {
      const installedVersion = installed.get(entry.plugin_id);
      return {
        ...entry,
        installed: Boolean(installedVersion),
        installed_version: installedVersion,
        upgrade_available: Boolean(
          installedVersion &&
            compareVersions(entry.version, installedVersion) > 0,
        ),
      };
    });
  return { ...catalog, plugins };
}

export async function fetchQwenPawPluginCatalog(): Promise<OfficialPluginCatalog> {
  const [mainResponse, installed, versionResponse] = await Promise.all([
    fetch(`${QWENPAW_PLUGIN_CDN}/metadata/index.json`, { cache: "no-store" }),
    installedVersionMap(),
    fetch(getApiUrl("/version"), { headers: buildAuthHeaders() }).catch(
      () => null,
    ),
  ]);
  if (!mainResponse.ok) {
    throw new Error(`Failed to load QwenPaw catalog (${mainResponse.status})`);
  }
  const main = await mainResponse.json();
  const indexPath = main?.products?.plugins?.index_url;
  if (typeof indexPath !== "string" || !indexPath.startsWith("/")) {
    throw new Error("Invalid QwenPaw plugin catalog index");
  }
  const appVersion = versionResponse?.ok
    ? String((await versionResponse.json())?.version ?? "")
    : "";
  const indexResponse = await fetch(`${QWENPAW_PLUGIN_CDN}${indexPath}`, {
    cache: "no-store",
  });
  if (!indexResponse.ok) {
    throw new Error(`Failed to load QwenPaw plugins (${indexResponse.status})`);
  }
  const index = await indexResponse.json();
  const files = Object.values(index?.files ?? {}) as RemoteCatalogFile[];
  const plugins = files
    .filter((entry) => entry && isCompatible(entry, appVersion))
    .filter(
      (entry) => typeof entry.url === "string" && entry.url.startsWith("/"),
    )
    .map((entry) => {
      const pluginId = String(entry.plugin_id || entry.id || "");
      const catalogVersion = String(entry.version || "0.0.0");
      const installedVersion = installed.get(pluginId);
      const descriptions =
        typeof entry.description === "object" ? entry.description : undefined;
      return {
        id: String(entry.id || `${pluginId}-${catalogVersion}`),
        plugin_id: pluginId,
        name: localizedValue(entry.name) || pluginId,
        description: localizedValue(entry.description),
        description_i18n: descriptions,
        version: catalogVersion,
        author: String(entry.author || ""),
        kind: String(entry.platform || ""),
        size: String(entry.size || ""),
        sha256: String(entry.sha256 || ""),
        install_url: `${QWENPAW_PLUGIN_CDN}${entry.url}`,
        installed: Boolean(installedVersion),
        installed_version: installedVersion,
        upgrade_available: Boolean(
          installedVersion &&
            compareVersions(catalogVersion, installedVersion) > 0,
        ),
      } satisfies OfficialPluginCatalogEntry;
    });
  return {
    updated_at: String(index?.updated_at ?? "") || null,
    plugins: latestPerPlugin(plugins),
    error: null,
  };
}

export interface RuntimePluginReplaceResult {
  id: string;
  name: string;
  version: string;
  restart_required: boolean;
  loaded?: boolean;
  enabled?: boolean;
  status?: string;
  diagnostics?: string[];
  backup_path?: string;
  queued?: boolean;
}

export async function replaceInstalledPlugin(options: {
  source: string;
  pluginId: string;
  installedVersion?: string;
  version?: string;
  sha256?: string;
  deferIfNeeded?: boolean;
}): Promise<RuntimePluginReplaceResult> {
  const response = await requestWithPluginBusyConfirmation(
    (interruptTasks) =>
      fetch(getApiUrl("/plugins/replace"), {
        method: "POST",
        headers: {
          ...buildAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          source: options.source,
          plugin_id: options.pluginId,
          installed_version: options.installedVersion,
          version: options.version,
          sha256: options.sha256,
          ...(options.deferIfNeeded ? { defer_if_needed: true } : {}),
          ...(interruptTasks ? { interrupt_tasks: true } : {}),
        }),
      }),
    "update",
  );
  if (!response.ok) {
    throw await pluginResponseError(
      response,
      `Plugin upgrade failed (${response.status})`,
    );
  }
  const result = await response.json();
  notifyPluginChange();
  return result;
}

/** Minimal catalog fields needed to upgrade an installed UGSci plugin. */
export interface UGSciUpgradeSource {
  plugin_id: string;
  version: string;
  install_url?: string;
  sha256?: string;
  upgrade_available?: boolean;
}

export type UGSciUpgradeResult =
  | { method: "queued" }
  | {
      method: "replaced";
      version: string;
      loaded?: boolean;
      enabled?: boolean;
      status?: string;
      restart_required?: boolean;
    }
  | { method: "up-to-date" }
  | { method: "core-update-required" };

/**
 * Upgrade an installed UGSci plugin/app.
 *
 * Primary path: signed hot loading with downloaded restart fallback.
 * Fallback: the sha256-verified `/plugins/replace` hot swap,
 * used only when the signed path says the component is not managed (HTTP
 * 409). Network/5xx errors and an up-to-date signed answer do not fall
 * through to hot replace.
 */
function isUnmanagedComponentError(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 409) {
    return false;
  }
  if (error.reason === "not_managed") {
    return true;
  }
  // Legacy string details from older backends.
  return !error.reason && /not managed/i.test(error.message);
}

/**
 * Signed updates exist but require a newer desktop core. This must never
 * fall through to the hot-replace path: the newer plugin can depend on the
 * newer core. The UI should direct the user to the desktop update instead.
 */
function isCoreBelowMinimumError(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.status !== 409) {
    return false;
  }
  if (error.reason === "core_below_minimum") {
    return true;
  }
  return !error.reason && /core version is below/i.test(error.message);
}

function requireUGSciUpgradeDigest(sha256: string | undefined): string {
  const digest = (sha256 || "").trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(digest)) {
    throw new Error("UGSci catalog upgrade is missing a SHA-256 digest");
  }
  return digest;
}

export async function upgradeInstalledUGSciPlugin(
  entry: UGSciUpgradeSource,
): Promise<UGSciUpgradeResult> {
  try {
    const result = await componentsApi.queueComponentUpdate(
      entry.plugin_id,
      true,
    );
    if (result.dependency_operation) {
      throw new PluginApiError(
        result.dependency_operation.message ||
          "Shared dependencies require confirmation",
        409,
        {
          code: "DEPENDENCY_UPGRADE_REQUIRED",
          operation: result.dependency_operation,
        },
      );
    }
    if (result.queued) return { method: "queued" };
    if (result.updated && result.version) {
      notifyPluginChange();
      return {
        method: "replaced",
        version: result.version,
        loaded: result.loaded,
        enabled: result.enabled,
        status: result.status,
        restart_required: result.restart_required,
      };
    }
    // Signed path answered; do not hot-replace just because the catalog is newer.
    return { method: "up-to-date" };
  } catch (error) {
    if (isCoreBelowMinimumError(error)) {
      return { method: "core-update-required" };
    }
    if (!isUnmanagedComponentError(error)) {
      throw error;
    }
  }
  if (!entry.upgrade_available || !entry.install_url) {
    return { method: "up-to-date" };
  }
  const replaced = await replaceInstalledPlugin({
    source: entry.install_url,
    pluginId: entry.plugin_id,
    version: entry.version,
    sha256: requireUGSciUpgradeDigest(entry.sha256),
    deferIfNeeded: true,
  });
  if (replaced.queued) return { method: "queued" };
  return {
    method: "replaced",
    version: replaced.version,
    loaded: replaced.loaded,
    enabled: replaced.enabled,
    status: replaced.status,
    restart_required: replaced.restart_required,
  };
}

/** Keep every catalog upgrade on the verified update path. */
export async function upgradeInstalledPlugin(
  pluginId: string,
  update: PluginUpdateInfo,
): Promise<UGSciUpgradeResult> {
  if (update.channel === "ugsci") {
    return upgradeInstalledUGSciPlugin({
      plugin_id: pluginId,
      version: update.version,
      install_url: update.source,
      sha256: update.sha256,
      upgrade_available: true,
    });
  }
  const replaced = await replaceInstalledPlugin({
    pluginId,
    source: update.source,
    version: update.version,
    sha256: update.sha256,
    deferIfNeeded: true,
  });
  if (replaced.queued) return { method: "queued" };
  return {
    method: "replaced",
    version: replaced.version,
    loaded: replaced.loaded,
    enabled: replaced.enabled,
    status: replaced.status,
    restart_required: replaced.restart_required,
  };
}

export async function installPlugin(
  source: string,
  options?: { force?: boolean },
): Promise<InstallPluginResult> {
  const response = await requestWithPluginBusyConfirmation(
    (interruptTasks) =>
      fetch(getApiUrl("/plugins/install"), {
        method: "POST",
        headers: {
          ...buildAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          source,
          force: options?.force ?? false,
          ...(interruptTasks ? { interrupt_tasks: true } : {}),
        }),
      }),
    "update",
  );

  if (!response.ok) {
    throw await pluginResponseError(
      response,
      `Install failed (${response.status})`,
    );
  }

  const result = await response.json();
  notifyPluginChange({
    pluginId: result.id,
    reason: "installed",
    localReloadHandled: true,
  });
  return result;
}

/**
 * Install a plugin from a local ZIP file via hot-reload.
 */
export async function uploadPlugin(file: File): Promise<InstallPluginResult> {
  const form = new FormData();
  form.append("file", file);

  const response = await requestWithPluginBusyConfirmation(
    (interruptTasks) =>
      fetch(
        getApiUrl(
          `/plugins/upload?force=true${
            interruptTasks ? "&interrupt_tasks=true" : ""
          }`,
        ),
        {
          method: "POST",
          headers: buildAuthHeaders(),
          body: form,
        },
      ),
    "update",
  );

  if (!response.ok) {
    throw await pluginResponseError(
      response,
      `Upload failed (${response.status})`,
    );
  }

  const result = await response.json();
  notifyPluginChange({
    pluginId: result.id,
    reason: "installed",
    localReloadHandled: true,
  });
  return result;
}

export async function repairPluginDependencies(
  pluginId: string,
): Promise<RepairPluginDependenciesResult> {
  const response = await fetch(
    getApiUrl(`/plugins/${encodeURIComponent(pluginId)}/repair-dependencies`),
    { method: "POST", headers: buildAuthHeaders() },
  );
  if (!response.ok) {
    throw await pluginResponseError(
      response,
      `Dependency repair failed (${response.status})`,
    );
  }
  const result = await response.json();
  notifyPluginChange({
    pluginId: result.id,
    reason: "changed",
  });
  return result;
}

/**
 * Uninstall (hot-unload + delete) a plugin by ID.
 */
export async function uninstallPlugin(pluginId: string): Promise<void> {
  const response = await requestWithPluginBusyConfirmation(
    (interruptTasks) =>
      fetch(
        getApiUrl(
          `/plugins/${pluginId}${
            interruptTasks ? "?interrupt_tasks=true" : ""
          }`,
        ),
        { method: "DELETE", headers: buildAuthHeaders() },
      ),
    "uninstall",
  );

  if (!response.ok) {
    throw new Error(
      await responseErrorMessage(
        response,
        `Uninstall failed (${response.status})`,
      ),
    );
  }
  notifyPluginChange({
    pluginId,
    reason: "uninstalled",
  });
}

/**
 * Fetch the runtime status of a single plugin.
 */
export async function fetchPluginStatus(
  pluginId: string,
): Promise<PluginStatus> {
  const response = await fetch(getApiUrl(`/plugins/${pluginId}/status`), {
    headers: buildAuthHeaders(),
  });

  if (!response.ok) {
    throw new Error(
      await responseErrorMessage(
        response,
        `Status fetch failed (${response.status})`,
      ),
    );
  }

  return response.json();
}
