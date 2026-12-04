let painted = false;
let release: (() => void) | undefined;
let pending: Promise<void> | undefined;

export function markChatPainted() {
  painted = true;
  release?.();
}

/** Give the initial chat a frame before importing optional plugin bundles.
 * Login, failed routes and background tabs must still finish plugin startup.
 */
export function waitForChatPaint(): Promise<void> {
  if (painted) return Promise.resolve();
  return (pending ??= new Promise<void>((resolve) => {
    const finish = () => {
      window.clearTimeout(timer);
      release = undefined;
      resolve();
    };
    const timer = window.setTimeout(finish, 1200);
    release = finish;
  }));
}
