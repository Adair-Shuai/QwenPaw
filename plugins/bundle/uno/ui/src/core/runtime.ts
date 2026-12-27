import type * as ReactTypes from "react";

type Control = ReactTypes.ComponentType<any>;
export type Disposable = { dispose(): void };
export type Wrapper = (Inner: Control) => Control;
export interface MenuEntry {
  id: string;
  route?: string;
  location?: string;
  label?: () => string;
  icon?: Control;
  order?: number;
  __children?: MenuEntry[];
}
export interface PluginApi {
  host: {
    React: typeof ReactTypes;
    antd: Record<string, Control>;
    getApiUrl(path: string): string;
    getApiToken(): string;
    fetch?(path: string, init?: RequestInit): Promise<Response>;
    useLocale?(): string;
    useNavigate?(): (path: string) => void;
    useLocation?(): { pathname: string; search?: string };
  };
  route: {
    add(
      source: string,
      route: { id: string; path: string; label: string; component: Control },
    ): Disposable;
    wrap(source: string, targetId: string, wrapper: Wrapper): Disposable;
  };
  menu: {
    add(source: string, item: MenuEntry): Disposable;
    snapshot(location?: string): MenuEntry[];
  };
}

export const api = (window as unknown as { QwenPaw: PluginApi }).QwenPaw;
export const getHost = () => api.host;
export function hasMenu(id: string) {
  const matches = (item: MenuEntry): boolean =>
    item.id === id || item.route === id || !!item.__children?.some(matches);
  return api.menu.snapshot().some(matches);
}

// Defer auth and URL resolution until each request so target and login changes
// take effect immediately. No credentials or response bodies are persisted.
export function hostFetch(path: string, init: RequestInit = {}) {
  const host = getHost();
  if (host.fetch) return host.fetch(path, init);
  const headers = new Headers(init.headers);
  const token = host.getApiToken();
  if (token) headers.set("Authorization", "Bearer " + token);
  if (init.body && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  return fetch(host.getApiUrl(path), { ...init, headers });
}
