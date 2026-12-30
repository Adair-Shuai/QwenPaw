/**
 * hostExternals.ts
 *
 * Exposes shared host dependencies and a reactive plugin registry on
 * `window.QwenPaw` so plugin bundles can register routes and tool renderers
 * without bundling their own copies of React / antd.
 *
 * Call `installHostExternals()` once at application startup (main.tsx).
 */

import React from "react";
import type { IAgentScopeRuntimeWebUIOptions } from "@agentscope-ai/chat";

// Keep the renderer map aligned with the public chat SDK contract.
type ToolRendererMap = NonNullable<
  IAgentScopeRuntimeWebUIOptions["customToolRenderConfig"]
>;
import type { harnessNamespace } from "./harnesses";
import i18n from "../i18n";
import { expertChatModePreference } from "../utils/expertChatModePreference";
import { sidebarDensityPreference } from "../utils/sidebarDensityPreference";
import { ugsciStylePreference } from "../utils/ugsciStylePreference";
import ReactDOM from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type * as antd from "antd";
import type * as antdIcons from "@ant-design/icons";
import { getHostUiDependencies } from "./hostUiDependencies";
import { getApiUrl, getApiToken, getApiBaseUrl } from "../api/config";
import { useAgentStore } from "../stores/agentStore";
import {
  buildAuditNamespace,
  buildMenuNamespace,
  buildMarketplaceNamespace,
  buildRouteNamespace,
  buildSlotNamespace,
  type QwenPawAuditNamespace,
  type QwenPawMenuNamespace,
  type QwenPawMarketplaceNamespace,
  type QwenPawRouteNamespace,
  type QwenPawSlotNamespace,
} from "./registry/sdk";
import { menuRegistry, routeRegistry } from "./registry/store";
import {
  registerSimpleModeItem,
  registerSimpleModeItems,
} from "../layouts/registry/simpleModeWhitelist";
import { combineDisposables, type Disposable } from "./registry/types";
import type {
  Localized,
  HostAgentInfo,
  HostSessionInfo,
  HostThemeMode,
  QwenPawChatNamespace,
} from "./types/qwenpaw";
import { pawSdkFactory } from "./pawapp-sdk";
import type { PawSdkFactory } from "./pawapp-sdk/types";
import {
  memoryBackendNamespace,
  type MemoryBackendNamespace,
} from "./memoryBackends";
import {
  settingsSearchNamespace,
  type SettingsSearchNamespace,
} from "./settingsSearch";

// ─────────────────────────────────────────────────────────────────────────────
// Public types
// ─────────────────────────────────────────────────────────────────────────────

/** Shared host dependencies exposed to plugin bundles via `window.QwenPaw.host`. */
export interface HostExternals {
  expertChatMode?: typeof expertChatModePreference;
  sidebarDensity?: typeof sidebarDensityPreference;
  ugsciStyle?: typeof ugsciStylePreference;
  React: typeof React;
  ReactDOM: typeof ReactDOM;
  antd: typeof antd;
  antdIcons: typeof antdIcons;
  apiBaseUrl: string;
  getApiUrl: typeof getApiUrl;
  getApiToken: typeof getApiToken;
  // ── Hooks + helpers attached later by installHostSdk() ─────────────────────
  useTheme?: () => HostThemeMode;
  useLocale?: () => string;
  /** Reactive Agent labels, sharing native localization and custom-name rules. */
  useAgentDisplayName?: () => (agent: { id: string; name: string }) => string;
  useSelectedAgent?: () => HostAgentInfo;
  useCurrentSession?: () => HostSessionInfo | null;
  getSelectedAgentId?: () => string;
  getCurrentSessionId?: () => string | null;
  openExternalLink?: (url: string) => void;
  TableExplorerAction?: typeof import("../pages/Chat/TableExplorerAction").TableExplorerAction;
  fetch?: (path: string, init?: RequestInit) => Promise<Response>;
  /** Set the currently selected agent (updates Zustand store + persists). */
  setSelectedAgent?: (agentId: string) => void;
  /** Use the router that owns the plugin page, including desktop windows. */
  useNavigate?: typeof useNavigate;
  /** Reactive route parameters owned by the current host window. */
  useLocation?: typeof useLocation;
  /** Refresh agents, optionally forcing a post-mutation re-query. */
  refreshAgents?: (options?: { force?: boolean }) => Promise<void>;
  /** ReactMarkdown component for rendering markdown text. */
  ReactMarkdown?: typeof ReactMarkdown;
  /** remarkGfm plugin for ReactMarkdown. */
  remarkGfm?: typeof remarkGfm;
  /**
   * Load an allow-listed QwenPaw page for in-place plugin composition.
   * The page remains code-split and keeps its native state/validation logic.
   */
  loadBuiltinPage?: (
    page: BuiltinPageId,
  ) => Promise<React.ComponentType<BuiltinPageProps>>;
}

export type BuiltinPageId = "tools" | "mcp" | "acp";

export interface BuiltinPageProps {
  /** Hide route-level chrome and adapt scrolling when composed by a plugin. */
  embedded?: boolean;
  /** Optional presentation copy owned by the composing plugin surface. */
  embeddedLabels?: Record<string, string>;
}

const BUILTIN_PAGE_LOADERS: Record<
  BuiltinPageId,
  () => Promise<React.ComponentType<BuiltinPageProps>>
> = {
  tools: () =>
    import("../pages/Agent/Tools").then(
      (module) => module.default as React.ComponentType<BuiltinPageProps>,
    ),
  mcp: () =>
    import("../pages/Agent/MCP").then(
      (module) => module.default as React.ComponentType<BuiltinPageProps>,
    ),
  acp: () =>
    import("../pages/Agent/ACP").then(
      (module) => module.default as React.ComponentType<BuiltinPageProps>,
    ),
};

export function loadBuiltinPage(
  page: BuiltinPageId,
): Promise<React.ComponentType<BuiltinPageProps>> {
  const loader = BUILTIN_PAGE_LOADERS[page];
  if (!loader) {
    return Promise.reject(new Error(`Unsupported built-in page: ${page}`));
  }
  return loader();
}

export interface PluginRouteDeclaration {
  /** Full URL path, e.g. "/plugin/my-plugin/dashboard". */
  path: string;
  component: React.ComponentType;
  /** Sidebar label, resolved in the current Console language. */
  label: Localized<string>;
  /** Optional page/browser title; older declarations retain the path fallback. */
  title?: Localized<string>;
  /** Emoji or short icon text. */
  icon?: string;
  /** Lower number = appears earlier in sidebar. Defaults to 0. */
  priority?: number;
}

export interface PluginRouteEntry {
  route: PluginRouteDeclaration;
  registrationId: symbol;
}

/** Internal per-plugin registration record. */
export interface PluginRegistration {
  pluginId: string;
  /** When true, this plugin's tool renderers are treated as fallback defaults.
   *  External (non-builtin) renderers for the same tool name take priority. */
  isBuiltin: boolean;
  routes: PluginRouteEntry[];
  toolRenderers: ToolRendererMap;
}

// ─────────────────────────────────────────────────────────────────────────────
// PluginSystem — reactive singleton
// ─────────────────────────────────────────────────────────────────────────────

class PluginSystem {
  private records = new Map<string, PluginRegistration>();
  private listeners = new Set<() => void>();

  // ── Write API ───────────────────────────────────────────────────────────

  addRoutes(pluginId: string, routes: PluginRouteDeclaration[]): Disposable {
    const rec = this._record(pluginId);
    const added: PluginRouteEntry[] = routes.map((route) => ({
      route,
      registrationId: Symbol("legacy-route"),
    }));
    rec.routes.push(...added);
    this._notify();
    let disposed = false;
    return {
      dispose: () => {
        if (disposed) return;
        disposed = true;
        let changed = false;
        for (const entry of added) {
          const index = rec.routes.findIndex(
            (candidate) => candidate.registrationId === entry.registrationId,
          );
          if (index >= 0) {
            rec.routes.splice(index, 1);
            changed = true;
          }
        }
        if (changed) this._notify();
      },
    };
  }

  addToolRenderers(
    pluginId: string,
    renderers: ToolRendererMap,
    options?: { isBuiltin?: boolean },
  ): void {
    const rec = this._record(pluginId);
    if (options?.isBuiltin) rec.isBuiltin = true;
    Object.assign(rec.toolRenderers, renderers);
    this._notify();
  }

  removePlugin(pluginId: string): void {
    if (this.records.delete(pluginId)) this._notify();
  }

  // ── Read API (consumed by PluginContext / usePlugins) ────────────────────

  /** Merged map of all tool renderers across all plugins.
   *  Builtin renderers are applied first, then external plugin renderers
   *  overlay on top — so external plugins take priority over builtins. */
  getToolRenderConfig(): ToolRendererMap {
    const builtinRenderers: ToolRendererMap = {};
    const externalRenderers: ToolRendererMap = {};
    for (const rec of this.records.values()) {
      const target = rec.isBuiltin ? builtinRenderers : externalRenderers;
      Object.assign(target, rec.toolRenderers);
    }
    return { ...builtinRenderers, ...externalRenderers };
  }

  /** Flat list of all page routes across all plugins, sorted by priority. */
  getRoutes(): PluginRouteDeclaration[] {
    const out: PluginRouteDeclaration[] = [];
    for (const rec of this.records.values()) {
      out.push(...rec.routes.map((entry) => entry.route));
    }
    return out.sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
  }

  // ── Subscription ─────────────────────────────────────────────────────────

  /** Subscribe to any registration change. Returns an unsubscribe function. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // ── Internals ────────────────────────────────────────────────────────────

  private _record(pluginId: string): PluginRegistration {
    if (!this.records.has(pluginId)) {
      this.records.set(pluginId, {
        pluginId,
        isBuiltin: false,
        routes: [],
        toolRenderers: {},
      });
    }
    return this.records.get(pluginId)!;
  }

  private _notify(): void {
    this.listeners.forEach((fn) => fn());
  }
}

/** Global singleton — imported by PluginContext to subscribe to changes. */
export const pluginSystem = new PluginSystem();

// ─────────────────────────────────────────────────────────────────────────────
// Global declarations
// ─────────────────────────────────────────────────────────────────────────────

/** Namespace object. */
export interface WindowNamespace {
  /** Shared host dependencies (React, antd, API helpers). */
  host: HostExternals;
  /**
   * Mutable module registry. Host modules are registered at startup.
   * Plugins can access and modify module exports to monkey-patch host functions.
   */
  modules: Record<string, Record<string, unknown>>;
  /** Register page routes for a plugin. Translates to menu.add + route.add. */
  registerRoutes?: (
    pluginId: string,
    routes: PluginRouteDeclaration[],
  ) => Disposable;
  /** Register tool-call renderers for a plugin. */
  registerToolRender?: (pluginId: string, renderers: ToolRendererMap) => void;
  /** Console-wide plugin Menu API. Attached by installHostExternals(). */
  menu?: QwenPawMenuNamespace;
  /** Console-wide plugin Route API. */
  route?: QwenPawRouteNamespace;
  /** Console-wide plugin Slot API (header.left, sider.bottom, …). */
  slot?: QwenPawSlotNamespace;
  /** Marketplace sections contributed by plugins. */
  marketplace?: QwenPawMarketplaceNamespace;
  /** Chat-surface customization API. Attached by installHostSdk(). */
  chat?: QwenPawChatNamespace;
  /** Override audit log (debug). Attached by installHostExternals(). */
  audit?: QwenPawAuditNamespace;
  /** Sidebar simple-mode whitelist API. Attached by installHostExternals(). */
  sidebar?: QwenPawSidebarNamespace;
  /** Workspace panel API (artifact renderers, open/close tabs). */
  workspace?: import("../components/Workspace/workspaceSdk").QwenPawWorkspaceNamespace;
  /** App-scoped PawApp SDK. */
  paw?: PawSdkFactory;
  /** Memory backend configuration UI contributed by memory plugins. */
  memoryBackends?: MemoryBackendNamespace;
  /** Backend-owned settings, attached by installHostSdk(). */
  harnesses?: typeof harnessNamespace;
  /** Searchable settings metadata contributed by plugins. */
  settingsSearch?: SettingsSearchNamespace;
}

/** Sidebar-related plugin API (simple-mode whitelist, etc.). */
export interface QwenPawSidebarNamespace {
  /** Register a single menu item ID for simple-mode visibility. */
  registerSimpleModeItem(id: string): void;
  /** Register multiple menu item IDs for simple-mode visibility. */
  registerSimpleModeItems(ids: string[]): void;
}

declare global {
  interface Window {
    QwenPaw: WindowNamespace;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Install (call once in main.tsx)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Synthesize the `plugins-group` parent menu the first time a legacy
 * `registerRoutes` call lands. Idempotent via menuRegistry snapshot check —
 * if a plugin (or test) has already created `plugins-group` (via the new API
 * or a prior synthesis call), we skip. No mutable module flag, so behaviour
 * is correct under test reset / hot reload.
 */
function ensurePluginsGroup(): void {
  const exists = menuRegistry
    .snapshot("primary.settings")
    .some((i) => i.id === "plugins-group");
  if (exists) return;
  menuRegistry.addBuiltin([
    {
      id: "plugins-group",
      location: "primary.settings",
      label: "Plugins",
      isGroup: true,
      order: 999,
    },
  ]);
}

export function installHostExternals(): void {
  // ── Global `process` polyfill ──────────────────────────────────────────
  // Some plugins bundle Node.js-aware libraries (e.g. @xyflow/react) that
  // reference `process` at runtime.  Without this polyfill those plugins
  // throw `ReferenceError: process is not defined` when loaded in the
  // browser.  Set it BEFORE any plugin bundle is imported so it is always
  // available, regardless of the plugin's own build config.
  const browserWindow = window as Window & {
    process?: {
      env: Record<string, string | undefined>;
      platform: string;
      versions: Record<string, string>;
      cwd: () => string;
    };
  };
  if (typeof browserWindow.process === "undefined") {
    browserWindow.process = {
      env: {
        NODE_ENV: import.meta.env.PROD ? "production" : "development",
      },
      platform: "browser",
      versions: {},
      cwd: () => "/",
    };
  }

  if (!window.QwenPaw) {
    window.QwenPaw = {} as WindowNamespace;
  }

  if (!window.QwenPaw.host) {
    window.QwenPaw.host = {
      React,
      ReactDOM,
      get antd() {
        return getHostUiDependencies().antd;
      },
      get antdIcons() {
        return getHostUiDependencies().antdIcons;
      },
      get apiBaseUrl() {
        return getApiBaseUrl();
      },
      getApiUrl,
      getApiToken,
      setSelectedAgent: (agentId: string) =>
        useAgentStore.getState().setSelectedAgent(agentId),
      refreshAgents: (options?: { force?: boolean }) =>
        useAgentStore.getState().refreshAgents(options),
      ReactMarkdown,
      remarkGfm,
      loadBuiltinPage,
    };
  } else if (!window.QwenPaw.host.loadBuiltinPage) {
    // Keep development hot reload and hosts created by older bootstraps
    // forward-compatible without replacing their existing dependencies.
    window.QwenPaw.host.loadBuiltinPage = loadBuiltinPage;
  }
  if (!window.QwenPaw.host.refreshAgents) {
    window.QwenPaw.host.refreshAgents = (options?: { force?: boolean }) =>
      useAgentStore.getState().refreshAgents(options);
  }
  window.QwenPaw.host.expertChatMode = expertChatModePreference;
  window.QwenPaw.host.sidebarDensity = sidebarDensityPreference;
  window.QwenPaw.host.ugsciStyle = ugsciStylePreference;
  window.QwenPaw.host.useNavigate = useNavigate;
  window.QwenPaw.host.useLocation = useLocation;

  // ── Console-wide extension API ─────────────────────────────────────────
  if (!window.QwenPaw.menu) window.QwenPaw.menu = buildMenuNamespace();
  if (!window.QwenPaw.route) window.QwenPaw.route = buildRouteNamespace();
  if (!window.QwenPaw.slot) window.QwenPaw.slot = buildSlotNamespace();
  if (!window.QwenPaw.marketplace) {
    window.QwenPaw.marketplace = buildMarketplaceNamespace();
  }
  if (!window.QwenPaw.audit) window.QwenPaw.audit = buildAuditNamespace();
  if (!window.QwenPaw.paw) window.QwenPaw.paw = pawSdkFactory;
  if (!window.QwenPaw.memoryBackends) {
    window.QwenPaw.memoryBackends = memoryBackendNamespace;
  }
  if (!window.QwenPaw.settingsSearch) {
    window.QwenPaw.settingsSearch = settingsSearchNamespace;
  }

  // ── Sidebar simple-mode whitelist API ──────────────────────────────────
  if (!window.QwenPaw.sidebar) {
    window.QwenPaw.sidebar = {
      registerSimpleModeItem,
      registerSimpleModeItems,
    };
  }

  // ── Back-compat shim ───────────────────────────────────────────────────
  // Legacy registerRoutes(pluginId, routes[]) fans out to:
  //   1. route.add with id = `legacy:<pluginId>:<path>`
  //   2. menu.add under the synthesized `plugins-group` (settings location).
  // Visual output matches the pre-refactor Sidebar plugins-group rendering.
  //
  // EXCEPTION: PawApp routes (path starting with `/apps/`) register the
  // route only — NO sidebar menu entry. PawApps are reachable exclusively
  // through the App Center, which renders them inline via routeRegistry.
  if (!window.QwenPaw.registerRoutes) {
    window.QwenPaw.registerRoutes = (pluginId, routes) => {
      const disposables: Disposable[] = [];
      try {
        for (const r of routes) {
          if (!r || typeof r.path !== "string") {
            throw new TypeError("registerRoutes requires a route.path string");
          }
          const id = `legacy:${pluginId}:${r.path.replace(/^\//, "")}`;
          disposables.push(
            routeRegistry.add(pluginId, {
              id,
              path: r.path,
              component: r.component,
              label: r.label,
              meta:
                r.title === undefined
                  ? undefined
                  : {
                      domain: "extensions",
                      title: r.title,
                      scope: "global",
                      layout: "standard",
                      navigation: "settings",
                    },
            }),
          );

          // PawApp pages are surfaced only in the App Center — never as a
          // standalone sidebar menu item.
          if (/^\/apps\//.test(r.path)) continue;

          ensurePluginsGroup();
          const label = r.label;
          disposables.push(
            menuRegistry.add(pluginId, {
              id,
              location: "primary.settings",
              parentId: "plugins-group",
              label:
                typeof label === "function"
                  ? () => label(i18n.resolvedLanguage ?? i18n.language ?? "en")
                  : label,
              // Emoji string in original API → wrap to match prior Sidebar font-size styling.
              icon: React.createElement(
                "span",
                { style: { fontSize: 16 } },
                r.icon,
              ),
              route: id,
              order: r.priority ?? 0,
            }),
          );
        }
        // Keep the legacy pluginSystem in sync so usePlugins().pluginRoutes still works
        // for any consumer that has not migrated yet (e.g. the chat-extension branch).
        disposables.push(pluginSystem.addRoutes(pluginId, routes));
        console.info(
          `[plugin:${pluginId}] registerRoutes → ${routes.length} route(s) (translated to menu+route)`,
        );
        return combineDisposables(...disposables);
      } catch (error) {
        for (const disposable of disposables.reverse()) {
          try {
            disposable.dispose();
          } catch {
            // Keep the original registration error.
          }
        }
        throw error;
      }
    };
  }

  if (!window.QwenPaw.registerToolRender) {
    window.QwenPaw.registerToolRender = (pluginId, renderers) => {
      pluginSystem.addToolRenderers(pluginId, renderers);
      console.info(
        `[plugin:${pluginId}] registerToolRender → ${Object.keys(
          renderers,
        ).join(", ")}`,
      );
    };
  }
}
