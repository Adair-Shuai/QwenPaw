import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";

function selecting(element: HTMLElement) {
  const selection = element.ownerDocument.getSelection();
  return (
    !!selection?.rangeCount &&
    !selection.isCollapsed &&
    selection.getRangeAt(0).intersectsNode(element)
  );
}

/** Allow dragging and double-clicking a filename without opening its preview. */
export function useReferenceClick(key: string) {
  const pending = useRef<number>();
  const start = useRef<{ x: number; y: number; blocked: boolean }>();
  useEffect(() => () => window.clearTimeout(pending.current), [key]);

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      window.clearTimeout(pending.current);
      start.current = {
        x: event.clientX,
        y: event.clientY,
        blocked: selecting(event.currentTarget),
      };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const origin = start.current;
      if (
        origin &&
        Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 4
      )
        origin.blocked = true;
    },
    activate<T extends HTMLElement>(
      event: MouseEvent<T>,
      open: (element: T) => void,
    ) {
      const element = event.currentTarget;
      const origin = start.current;
      start.current = undefined;
      window.clearTimeout(pending.current);
      // Keyboard and assistive technology activation need no click disambiguation.
      if (!event.detail) {
        open(element);
        return;
      }
      if (
        event.detail > 1 ||
        event.shiftKey ||
        origin?.blocked ||
        selecting(element)
      )
        return;
      pending.current = window.setTimeout(() => {
        if (element.isConnected && !selecting(element)) open(element);
      }, 320);
    },
  };
}
