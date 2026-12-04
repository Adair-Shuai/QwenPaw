let sdkReady: Promise<void> | undefined;

/** Start fetching the plugin API while the desktop host connects. */
export function preparePluginHost(): Promise<void> {
  return (sdkReady ??= import("./hostSdk/install")
    .then(({ installHostSdk }) => installHostSdk())
    .catch((error) => {
      sdkReady = undefined;
      throw error;
    }));
}
