/**
 * Per-entry scoping for frontend plugin modules.
 *
 * A plugin entry is evaluated as an ES module, so a top-level `await` can leave
 * an old build paused while a same-version reinstall has already installed a
 * newer runtime. The post-import generation check runs too late for side
 * effects made by that old module during evaluation. Each entry therefore gets
 * its own `window` and `globalThis` bindings whose `QwenPaw` namespace rejects
 * registrations once that entry's generation is no longer usable.
 */

import {
  PLUGIN_ENTRY_PREFIX,
  SCOPE_MAP_KEY,
  pluginEntryPrelude,
} from "./pluginEntryPrelude";
export { PLUGIN_ENTRY_PREFIX };

import {
  withPluginSdkDeclarationContext,
  type PluginSdkDeclaration,
} from "./registry/pluginSdk";
import {
  hasRouteRegistrationIdentities,
  menuRegistrationIdentities,
  routeRegistrationIdentities,
  type RouteRegistrationIdentity,
} from "./registry/types";
import { menuRegistry, routeRegistry } from "./registry/store";

interface PluginEntryScope {
  window: Window;
  global: typeof globalThis;
}

type ScopeMap = Map<string, PluginEntryScope>;

type ScopeHost = typeof globalThis & {
  [SCOPE_MAP_KEY]?: ScopeMap;
};

function scopeMap(): ScopeMap {
  const host = globalThis as ScopeHost;
  if (!host[SCOPE_MAP_KEY]) host[SCOPE_MAP_KEY] = new Map();
  return host[SCOPE_MAP_KEY]!;
}

export function wrapPluginEntrySource(source: string): string {
  return pluginEntryPrelude(source) + source;
}

declare const QWENPAW_NAVIGATION_SCOPES: Record<
  string,
  { length: number; sha256: string; prelude: string }
>;

/**
 * Avoid parsing both large navigation bundles on the WebView main thread.
 * The build used the same Acorn parser. Never trust a manifest revision or
 * URL alone: a desktop component update can replace the script independently.
 */
export async function cachedNavigationEntry(
  pluginId: string,
  source: string,
): Promise<string | undefined> {
  if (pluginId !== "ugsci" && pluginId !== "flowforge") return;
  if (typeof QWENPAW_NAVIGATION_SCOPES === "undefined") return;
  const entry = QWENPAW_NAVIGATION_SCOPES[pluginId];
  if (!entry || entry.length !== source.length) return;
  try {
    const hash = await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(source),
    );
    const digest = Array.from(new Uint8Array(hash), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    if (digest === entry.sha256) return entry.prelude + source;
  } catch {
    // Plain HTTP and older WebViews may lack SubtleCrypto. Parse normally.
  }
}

export function registerPluginEntryScope(
  url: string,
  scope: PluginEntryScope,
): void {
  scopeMap().set(url, scope);
}

export function unregisterPluginEntryScope(url: string): void {
  scopeMap().delete(url);
}

/**
 * Ensure an entry URL carries the scoping prelude.
 *
 * Production blob URLs already contain the wrapped blob. Tests (and any caller
 * that supplies a data URL directly) may hand back the raw module source; wrap
 * that URL too so the same generation guard applies.
 */
export function ensureScopedEntryUrl(url: string): string {
  const match = /^data:(?:text|application)\/javascript(?:;[^,]*)?,/.exec(url);
  if (!match) return url;
  const header = url.slice(0, match[0].length);
  let source: string;
  try {
    source = decodeURIComponent(url.slice(header.length));
  } catch {
    return url;
  }
  if (source.startsWith(PLUGIN_ENTRY_PREFIX)) return url;
  return `${header}${encodeURIComponent(wrapPluginEntrySource(source))}`;
}

const noopDisposable = { dispose: () => undefined };

function isQwenPawNamespace(
  value: unknown,
): value is Record<PropertyKey, unknown> {
  return value !== null && typeof value === "object";
}

function isConstructorFunction(value: unknown): boolean {
  return (
    typeof value === "function" &&
    Object.prototype.hasOwnProperty.call(value, "prototype")
  );
}

/**
 * Forward a browser-global property without breaking native constructors.
 *
 * Binding `URL` or `Array` removed their static methods (`createObjectURL`,
 * `isArray`), so constructors are passed through untouched. Plain methods keep
 * the real window as receiver, since WebIDL APIs reject the Proxy as `this`.
 */
function forwardWindowProperty(target: object, prop: PropertyKey): unknown {
  const value = Reflect.get(target, prop, target);
  if (typeof value !== "function") return value;
  if (isConstructorFunction(value)) return value;
  return value.bind(target);
}

interface DisposableHandle {
  dispose(): void;
}

function isDisposableHandle(value: unknown): value is DisposableHandle {
  return (
    value !== null &&
    (typeof value === "object" || typeof value === "function") &&
    typeof (value as DisposableHandle).dispose === "function"
  );
}

function registeredRoutePaths(
  apiPath: string,
  args: unknown[],
  defaultPawRoutePath?: string,
): string[] {
  if (apiPath.endsWith("ui.registerPage")) {
    const registration = args[0];
    if (registration && typeof registration === "object") {
      const path = (registration as { path?: unknown }).path;
      if (typeof path === "string" && path.trim()) {
        const trimmed = path.trim();
        return [trimmed.startsWith("/") ? trimmed : `/${trimmed}`];
      }
    }
    return defaultPawRoutePath ? [defaultPawRoutePath] : [];
  }
  if (apiPath !== "route.add" && apiPath !== "registerRoutes") return [];
  const value = args[1];
  const routes = Array.isArray(value) ? value : [value];
  const paths: string[] = [];
  for (const route of routes) {
    if (
      route &&
      typeof route === "object" &&
      typeof (route as { path?: unknown }).path === "string"
    ) {
      paths.push((route as { path: string }).path);
    }
  }
  return paths;
}

export function createScopedPluginScope(
  baseWindow: Window,
  pluginId: string,
  isCurrent: () => boolean,
  onRegistration?: (
    handle: DisposableHandle,
    routePaths: readonly string[],
    routeRegistrations: readonly RouteRegistrationIdentity[],
  ) => DisposableHandle | void,
  getSdkDeclaration?: () => PluginSdkDeclaration | undefined,
): PluginEntryScope {
  const base = baseWindow as Window & { QwenPaw?: unknown };
  const qwenPaw = base.QwenPaw;
  const boundNamespaceCache = new WeakMap<object, Map<string, object>>();
  const boundSdkCache = new WeakMap<object, object>();
  const namespaceProxyCache = new WeakMap<object, Map<string, object>>();
  // Registration identities accepted through this entry. Target-id removal
  // APIs consult these so a still-live entry can clean up its own routes and
  // menu items without deleting a sibling entry's registrations.
  const ownedRouteTokens = new Set<symbol>();
  const ownedMenuTokens = new Set<symbol>();

  function invokeInEntryContext(
    value: (...args: unknown[]) => unknown,
    owner: object,
    args: unknown[],
  ) {
    const invoke = () => Reflect.apply(value, owner, args);
    return getSdkDeclaration
      ? withPluginSdkDeclarationContext(pluginId, getSdkDeclaration(), invoke)
      : invoke();
  }

  function captureRegistration(
    result: unknown,
    fallbackPaths: readonly string[],
  ): unknown {
    if (isDisposableHandle(result)) {
      for (const registration of routeRegistrationIdentities(result)) {
        ownedRouteTokens.add(registration.token);
      }
      for (const registration of menuRegistrationIdentities(result)) {
        ownedMenuTokens.add(registration.token);
      }
    }
    if (!onRegistration || !isDisposableHandle(result)) return result;
    const registrations = routeRegistrationIdentities(result);
    const routePaths = hasRouteRegistrationIdentities(result)
      ? registrations.map((registration) => registration.path)
      : fallbackPaths;
    const wrapped = onRegistration(result, routePaths, registrations);
    return wrapped ?? result;
  }

  /**
   * Whether the target of a target-id removal still belongs to this entry.
   *
   * Once a route/menu id has live registrations, only the entry that owns one
   * of those registration tokens may remove it. An id nobody currently backs
   * is left to the registry's own no-op removal.
   */
  function targetBelongsToEntry(apiPath: string, targetId: string): boolean {
    const currentTokens =
      apiPath === "route.remove"
        ? routeRegistry.registrationTokens(targetId)
        : menuRegistry.registrationTokens(targetId);
    if (currentTokens.length === 0) return true;
    const ownedTokens =
      apiPath === "route.remove" ? ownedRouteTokens : ownedMenuTokens;
    return currentTokens.some((token) => ownedTokens.has(token));
  }

  function wrapBoundFunction(
    value: (...args: unknown[]) => unknown,
    owner: object,
    apiPath: string,
    defaultPawRoutePath?: string,
  ): unknown {
    return (...args: unknown[]) => {
      if (!isCurrent()) return noopDisposable;
      const result = invokeInEntryContext(value, owner, args);
      return captureRegistration(
        result,
        registeredRoutePaths(apiPath, args, defaultPawRoutePath),
      );
    };
  }

  function wrapBoundNamespace(
    owner: object,
    namespacePath: string,
    defaultPawRoutePath?: string,
  ): object {
    const cacheKey = `${namespacePath}\u0000${defaultPawRoutePath ?? ""}`;
    const cachedByPath = boundNamespaceCache.get(owner) ?? new Map();
    const cached = cachedByPath.get(cacheKey);
    if (cached) return cached;
    const methodCache = new Map<
      PropertyKey,
      { raw: unknown; wrapped: unknown }
    >();
    const proxy = new Proxy(owner, {
      get(target, prop) {
        const value = Reflect.get(target, prop, target);
        const segment = String(prop);
        const apiPath = `${namespacePath}.${segment}`;
        if (typeof value === "function") {
          const cachedMethod = methodCache.get(prop);
          if (cachedMethod && cachedMethod.raw === value) {
            return cachedMethod.wrapped;
          }
          const wrapped = wrapBoundFunction(
            value as (...args: unknown[]) => unknown,
            target,
            apiPath,
            defaultPawRoutePath,
          );
          methodCache.set(prop, { raw: value, wrapped });
          return wrapped;
        }
        if (isQwenPawNamespace(value)) {
          return wrapBoundNamespace(value, apiPath, defaultPawRoutePath);
        }
        return value;
      },
    });
    cachedByPath.set(cacheKey, proxy);
    boundNamespaceCache.set(owner, cachedByPath);
    return proxy;
  }

  function bindPawSdk(result: unknown, appId: string): unknown {
    if (!result || typeof result !== "object") return result;
    const sdk = result as Record<PropertyKey, unknown>;
    const cachedSdk = boundSdkCache.get(sdk);
    if (cachedSdk) return cachedSdk;
    const ui = Reflect.get(sdk, "ui", sdk);
    if (!isQwenPawNamespace(ui)) return result;
    const normalizedAppId =
      typeof sdk.appId === "string" && sdk.appId ? sdk.appId : appId;
    const boundUi = wrapBoundNamespace(
      ui,
      "paw.forApp.ui",
      normalizedAppId ? `/apps/${normalizedAppId}` : undefined,
    );
    const proxy = new Proxy(sdk, {
      get(target, prop) {
        if (prop === "ui") return boundUi;
        return Reflect.get(target, prop, target);
      },
    });
    boundSdkCache.set(sdk, proxy);
    return proxy;
  }

  function guardValue(value: unknown, owner: object, apiPath: string): unknown {
    if (typeof value === "function") {
      const callable = value as (...args: unknown[]) => unknown;
      if (apiPath === "route.remove" || apiPath === "menu.remove") {
        return (...args: unknown[]) => {
          // These APIs take a target id, not the owning plugin id, so they
          // need their own entry-validity check. A revoked entry must not be
          // able to delete a live sibling's registration; a live entry may
          // only remove a target that still carries one of its own tokens.
          if (!isCurrent()) return undefined;
          const targetId = typeof args[0] === "string" ? args[0] : "";
          if (!targetId || !targetBelongsToEntry(apiPath, targetId)) {
            return undefined;
          }
          return invokeInEntryContext(callable, owner, args);
        };
      }
      return (...args: unknown[]) => {
        // Registration APIs take the owning plugin id as their first argument.
        // A superseded build may still run after its reload; keep it from
        // overwriting the current runtime's routes, declarations and tokens.
        if (apiPath !== "paw.forApp" && args[0] === pluginId && !isCurrent()) {
          return noopDisposable;
        }
        const result = invokeInEntryContext(callable, owner, args);
        if (apiPath === "paw.forApp") {
          return bindPawSdk(result, typeof args[0] === "string" ? args[0] : "");
        }
        // Most registration calls return a Disposable that removes exactly the
        // registration they added. Record those handles while this entry runs
        // so a failed re-run can undo its own additions without touching the
        // healthy instance that was already live.
        return args[0] === pluginId
          ? captureRegistration(result, registeredRoutePaths(apiPath, args))
          : result;
      };
    }
    if (isQwenPawNamespace(value)) return wrapNamespace(value, false, apiPath);
    return value;
  }

  function wrapNamespace(
    owner: object,
    isRoot: boolean,
    namespacePath = "",
  ): object {
    const cacheKey = `${isRoot ? "root" : "nested"}\u0000${namespacePath}`;
    const cachedByKey = namespaceProxyCache.get(owner) ?? new Map();
    const cached = cachedByKey.get(cacheKey);
    if (cached) return cached;
    const propertyCache = new Map<
      PropertyKey,
      { raw: unknown; wrapped: unknown }
    >();
    const proxy = new Proxy(owner, {
      get(target, prop) {
        const value = Reflect.get(target, prop, target);
        // React, antd and the other shared host dependencies are not plugin
        // registrations; wrapping them would break component identities.
        if (isRoot && prop === "host") return value;
        const cachedProperty = propertyCache.get(prop);
        if (cachedProperty && cachedProperty.raw === value) {
          return cachedProperty.wrapped;
        }
        const segment = String(prop);
        const apiPath = namespacePath ? `${namespacePath}.${segment}` : segment;
        const wrapped = guardValue(value, target, apiPath);
        propertyCache.set(prop, { raw: value, wrapped });
        return wrapped;
      },
    });
    cachedByKey.set(cacheKey, proxy);
    namespaceProxyCache.set(owner, cachedByKey);
    return proxy;
  }

  const scopedQwenPaw = isQwenPawNamespace(qwenPaw)
    ? wrapNamespace(qwenPaw, true)
    : qwenPaw;
  const scopedRefs = {
    window: undefined as unknown as Window,
    global: undefined as unknown as typeof globalThis,
  };

  const windowProxy = new Proxy(baseWindow, {
    get(target, prop) {
      if (prop === "QwenPaw") return scopedQwenPaw;
      if (prop === "window" || prop === "self") return scopedRefs.window;
      if (prop === "globalThis") return scopedRefs.global;
      return forwardWindowProperty(target, prop);
    },
    set(target, prop, value) {
      return Reflect.set(target, prop, value, target);
    },
  });
  scopedRefs.window = windowProxy;

  const globalProxy = new Proxy(baseWindow, {
    get(target, prop) {
      if (prop === "window" || prop === "self") return scopedRefs.window;
      if (prop === "globalThis") return scopedRefs.global;
      if (prop === "QwenPaw") return scopedQwenPaw;
      return forwardWindowProperty(target, prop);
    },
    set(target, prop, value) {
      return Reflect.set(target, prop, value, target);
    },
  });
  const scopedGlobal = globalProxy as unknown as typeof globalThis;
  scopedRefs.global = scopedGlobal;

  return { window: scopedRefs.window, global: scopedGlobal };
}
