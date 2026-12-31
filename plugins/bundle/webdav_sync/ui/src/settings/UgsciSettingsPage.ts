import { api, hasMenu, React, type Page } from "../runtime";
import { SyncPanel } from "./SyncPanel";

const plugin = "webdav_sync";

// Keep unfinished edits mounted when unrelated registry entries change.
function wrap(id: string, create: (Inner: Page) => Page) {
  const pages = new WeakMap<Page, Page>();
  api.route.wrap(plugin, id, (Inner) => {
    if (!pages.has(Inner)) pages.set(Inner, create(Inner));
    return pages.get(Inner)!;
  });
}

wrap(
  "ugsci.settings",
  (Inner) =>
    function UgsciSettingsPage(props) {
      return React.createElement(
        React.Fragment,
        null,
        React.createElement(Inner, props),
        React.createElement(SyncPanel),
      );
    },
);

// A direct settings link remains usable if the UGSci plugin isn't installed.
// Avoid claiming its route ID, which would prevent late registration.
wrap(
  "core.settings-center",
  (Inner) =>
    function SettingsCenter(props) {
      const path = (
        api.host.useLocation?.().pathname ?? window.location.pathname
      ).replace(/\/$/, "");
      // Uno also handles /settings/ugsci when UGSci isn't available. Leave
      // that fallback intact regardless of which extension wrapped first.
      const fallback = hasMenu(["uno.assistant"])
        ? "/settings/ugsci/webdav"
        : "/settings/ugsci";
      if (
        !props.routeId &&
        path === fallback &&
        !hasMenu(["ugsci.settings", "ugsci.experts", "ugsci.storage-dynamics"])
      ) {
        return React.createElement(SyncPanel, { standalone: true });
      }
      return React.createElement(Inner, props);
    },
);

api.settingsSearch?.register(plugin, [
  {
    id: "webdav-sync",
    routeId: "ugsci.settings",
    label: "WebDAV 云同步",
    groupPath: ["UGSci 设置", "云同步"],
    keywords: ["坚果云", "Nutstore", "WebDAV", "跨设备同步", "加密口令"],
    target: { targetId: "webdav-account", surface: "webdav-editor" },
  },
]);
