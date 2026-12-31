import type * as ReactTypes from "react";

export type Page = ReactTypes.ComponentType<{ routeId?: string }>;
type Menu = { id: string; route?: string; __children?: Menu[] };
interface PluginApi {
  host: {
    React: typeof ReactTypes;
    useLocation?(): { pathname: string };
    getApiUrl(path: string): string;
    getApiToken(): string | null;
    fetch(path: string, init: RequestInit): Promise<Response>;
  };
  menu: { snapshot(): Menu[] };
  route: {
    wrap(plugin: string, route: string, wrapper: (inner: Page) => Page): void;
  };
  settingsSearch?: {
    register(
      plugin: string,
      items: {
        id: string;
        routeId: string;
        label: string;
        groupPath: string[];
        keywords: string[];
        target: { targetId: string; surface: string };
      }[],
    ): void;
  };
}

export const api = (window as unknown as { QwenPaw: PluginApi }).QwenPaw;
export const React = api.host.React;

// Never forward an unsaved password or a resolution to a new login or server.
export function captureOwner() {
  const url = api.host.getApiUrl("/webdav-sync/settings");
  const token = api.host.getApiToken();
  return () =>
    api.host.getApiUrl("/webdav-sync/settings") === url &&
    api.host.getApiToken() === token;
}

export function hasMenu(names: string[], items = api.menu.snapshot()): boolean {
  return items.some(
    (item) =>
      names.includes(item.id) ||
      names.includes(item.route || "") ||
      (item.__children && hasMenu(names, item.__children)),
  );
}
