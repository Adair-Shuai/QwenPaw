const PLUGIN_CHANGE_EVENT = "qwenpaw:plugins-changed";

export function notifyPluginChange(): void {
  window.dispatchEvent(new Event(PLUGIN_CHANGE_EVENT));
}

export function subscribeToPluginChanges(listener: () => void): () => void {
  window.addEventListener(PLUGIN_CHANGE_EVENT, listener);
  return () => window.removeEventListener(PLUGIN_CHANGE_EVENT, listener);
}

// The MCP settings panel dispatches its own event when disabling or
// uninstalling the plugin. The official catalog sends the generic event.
export function subscribeToMCPPluginChanges(listener: () => void): () => void {
  const unsubscribe = subscribeToPluginChanges(listener);
  window.addEventListener("qwenpaw:mcp-plugin-changed", listener);
  return () => {
    window.removeEventListener("qwenpaw:mcp-plugin-changed", listener);
    unsubscribe();
  };
}
