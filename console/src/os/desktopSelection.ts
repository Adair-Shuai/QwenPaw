// Editors implement their own selection, including clicks beyond the last glyph.
const EDITOR =
  "input, textarea, select, [contenteditable], .monaco-editor, .xterm, .textLayer, [data-pdf-page]";

function dismissSelection(root: Element, origin?: Text) {
  const selection = root.ownerDocument.getSelection();
  if (
    !selection ||
    selection.isCollapsed ||
    (origin && selection.anchorNode !== origin) ||
    !root.contains(selection.anchorNode) ||
    !root.contains(selection.focusNode) ||
    selection.anchorNode?.parentElement?.closest(EDITOR)
  )
    return;
  selection.removeAllRanges();
}

export function guardDesktopSelection(desktop: HTMLElement) {
  let gesture: AbortController | undefined;
  const end = () => {
    gesture?.abort();
    gesture = undefined;
  };

  function down(event: MouseEvent) {
    end();
    const { target, button, shiftKey, ctrlKey, metaKey, altKey } = event;
    if (
      button !== 0 ||
      shiftKey ||
      ctrlKey ||
      metaKey ||
      altKey ||
      !(target instanceof Element) ||
      target.closest(EDITOR)
    )
      return;

    const surface = target.closest(".os-window-overlay-root");
    // A click on non-selectable wallpaper need not fire selectstart.
    if (target === desktop) dismissSelection(desktop);

    gesture = new AbortController();
    const { signal } = gesture;
    const capture = { capture: true, signal };
    window.addEventListener("blur", end, { signal });
    window.addEventListener("pointercancel", end, capture);
    window.addEventListener("keydown", end, capture);
    window.addEventListener("dragstart", end, capture);
    let text: Text | undefined;
    const distance = (e: MouseEvent) =>
      Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY);
    function up(e: MouseEvent) {
      end();
      const pixels = distance(e);
      if (surface && text && pixels > 0 && pixels <= 3 && !e.shiftKey)
        dismissSelection(surface, text);
    }
    window.addEventListener("mouseup", up, capture);

    function select(eventStart: Event) {
      if (eventStart.defaultPrevented) return;
      const origin = eventStart.target;
      if (origin instanceof Element && origin.closest(EDITOR)) return;
      // Chromium and WebKit target a Text node on glyphs and the layout
      // element on padding. Pointer capture alone doesn't stop WebKit from
      // selecting window contents while dragging the title or resize grips.
      if (!surface || !(origin instanceof Text)) {
        eventStart.preventDefault();
        dismissSelection(desktop);
        return;
      }

      // A slight slip across one character boundary is still a click.
      // Once a real drag starts, leave it alone even if it doubles back.
      if (event.detail !== 1) return;
      text = origin;
      function move(e: MouseEvent) {
        if (distance(e) > 3) end();
      }
      window.addEventListener("mousemove", move, capture);
    }
    desktop.addEventListener("selectstart", select, { once: true, signal });
  }

  desktop.addEventListener("mousedown", down, true);
  return () => {
    end();
    desktop.removeEventListener("mousedown", down, true);
  };
}
