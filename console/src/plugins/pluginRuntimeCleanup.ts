import { pluginSystem } from "./hostExternals";
import { chatExtensions } from "./registry/chatExtensions";
import { clearPluginSdkDeclaration } from "./registry/pluginSdk";
import { menuRegistry, routeRegistry, slotRegistry } from "./registry/store";
import { marketplaceExtensionRegistry } from "../pages/Market/marketplaceRegistry";
import { memoryBackendRegistry } from "./memoryBackends";
import { harnessRegistry } from "./harnesses";
import { settingsSearchRegistry } from "./settingsSearch";

/**
 * Remove every host-managed registration owned by one frontend plugin.
 *
 * The SDK declaration is part of that runtime: it says which capabilities the
 * build that is running may use. Leaving it behind after a disable or uninstall
 * kept `overrideTokens()` accepting the semantic roles for a plugin that is no
 * longer installed, so every teardown path — the settings UI, a catalog
 * refresh, the loader — has to go through this function.
 */
export function removePluginRuntime(
  pluginId: string,
  options: { preserveSdkDeclaration?: boolean } = {},
): void {
  // OpenUI also publishes an optional renderer shared with Run Center.
  // Revoke it with the owning plugin, including when its disposer fails.
  if (pluginId === "qwenpaw-openui" && typeof window !== "undefined") {
    const namespace = (
      window as unknown as {
        QwenPaw?: { openui?: { dispose?: () => void } };
      }
    ).QwenPaw;
    const runtime = namespace?.openui;
    try {
      runtime?.dispose?.();
    } catch (error) {
      console.warn("[PluginLoader] OpenUI cleanup failed", error);
    } finally {
      if (runtime && namespace?.openui === runtime) {
        delete namespace.openui;
        window.dispatchEvent(new Event("qwenpaw:openui-task-layout-ready"));
      }
    }
  }
  menuRegistry.removeBySource(pluginId);
  routeRegistry.removeBySource(pluginId);
  slotRegistry.removeBySource(pluginId);
  marketplaceExtensionRegistry.removeBySource(pluginId);
  pluginSystem.removePlugin(pluginId);
  chatExtensions.disposeAll(pluginId);
  memoryBackendRegistry.removeBySource(pluginId);
  harnessRegistry.disposeAll(pluginId);
  settingsSearchRegistry.removeBySource(pluginId);
  if (!options.preserveSdkDeclaration) clearPluginSdkDeclaration(pluginId);
}
