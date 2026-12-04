import App from "./App";
import DesktopWindowFrame from "./tauri/DesktopWindowFrame";
import { installHostExternals } from "./plugins/hostExternals";
import { preparePluginHost } from "./plugins/preparePluginHost";
import { installThemeTokenSync } from "./plugins/themeTokens";
import "./layouts/registry/builtinMenu";
import "./layouts/registry/builtinRoutes";
import { stripRouterBasename } from "./utils/navigationMode";

installHostExternals();
// Fetch the route code while the primary plugins register. Authentication
// and session resolution still happen before the chat itself can mount.
const initialPath = stripRouterBasename(window.location.pathname);
if (initialPath === "/" || /^\/chat(?:\/|$)/.test(initialPath)) {
  void import("./pages/Chat/index").catch(() => {});
}
// Subscribe the document to plugin theme-token registrations before any
// plugin module loads, so a plugin's tokens are in effect from its first
// render. The stylesheet is removed again when the last override is disposed.
installThemeTokenSync();
void preparePluginHost().catch((error) =>
  console.warn("Plugin host warmup failed", error),
);

// Built-in cards are fallback renderers. PluginSystem merges them below
// external renderers regardless of which module finishes loading first.
void import("./components/Chat/ToolCards/registerBuiltinCards")
  .then(({ registerBuiltinCards }) => registerBuiltinCards())
  .catch((error) => console.warn("Built-in tool card warmup failed", error));

export default function ConsoleApp(props: React.ComponentProps<typeof App>) {
  return (
    <DesktopWindowFrame>
      <App {...props} />
    </DesktopWindowFrame>
  );
}
