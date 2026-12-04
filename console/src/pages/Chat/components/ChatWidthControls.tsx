import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { RefObject } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  CHAT_CONTENT_WIDTH_STORAGE_KEY,
  CHAT_WIDE_MODE_CHANGE_EVENT,
} from "@/utils/chatLayoutPreference";
import styles from "../index.module.less";
import { MESSAGE_VIEWPORT_SELECTOR } from "../messageScroll";

const MIN_WIDTH = 640;
const EDGE_SPACE = 176;
const KEY_STEP = 24;
const MIN_COLUMN_WIDTH = MIN_WIDTH + KEY_STEP + 64;
const HANDLE_WIDTH = 10;
const HANDLE_OFFSET = 24;
const EDGE_CLEARANCE = 10;
const MESSAGE_SCROLLPORT = ".qwenpaw-chat-anywhere-message-list-bubble-scroll";

type Geometry = {
  viewport: HTMLElement | null;
  available: number;
  content: number;
  center: number;
};

function readWidth(): number | null {
  try {
    const value = Number(localStorage.getItem(CHAT_CONTENT_WIDTH_STORAGE_KEY));
    return Number.isFinite(value) && value >= MIN_WIDTH ? value : null;
  } catch {
    return null;
  }
}

export default function ChatWidthControls({
  rootRef,
}: {
  rootRef: RefObject<HTMLDivElement | null>;
}) {
  const { t } = useTranslation();
  const drag = useRef<{
    target: HTMLDivElement;
    pointer: number;
    x: number;
    width: number;
  } | null>(null);
  const [preferred, setPreferred] = useState(readWidth);
  const [preview, setPreview] = useState<number | null>(null);
  const [{ viewport, available, content, center }, setGeometry] =
    useState<Geometry>({
      viewport: null,
      available: 0,
      content: 0,
      center: 0,
    });
  const canResize = available >= MIN_COLUMN_WIDTH;
  // Keep a small adjustment range when only the safe drag gutters fit.
  const maxWidth = Math.max(MIN_WIDTH + KEY_STEP, available - EDGE_SPACE);
  const clamp = (width: number) =>
    Math.round(Math.min(maxWidth, Math.max(MIN_WIDTH, width)));
  const requested = preview ?? preferred;
  const customWidth = canResize && requested !== null ? clamp(requested) : null;
  const displayed = customWidth ?? content;

  const endDrag = useCallback(() => {
    const start = drag.current;
    if (!start) return;
    drag.current = null;
    setPreview(null);
    start.target.removeAttribute("data-dragging");
    start.target.style.removeProperty("--chat-width-pointer-y");
    if (start.target.hasPointerCapture?.(start.pointer)) {
      start.target.releasePointerCapture(start.pointer);
    }
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let scrollport: HTMLElement | null = null;
    let viewport: HTMLElement | null = null;
    const measure = () => {
      const available = (viewport ?? root).clientWidth;
      let content = 0;
      let center = available / 2;
      if (viewport && scrollport) {
        const css = getComputedStyle(scrollport);
        const leftPadding = Number.parseFloat(css.paddingLeft) || 0;
        const rightPadding = Number.parseFloat(css.paddingRight) || 0;
        content = scrollport.clientWidth - leftPadding - rightPadding;
        center =
          scrollport.getBoundingClientRect().left -
          viewport.getBoundingClientRect().left +
          scrollport.clientLeft +
          leftPadding +
          content / 2;
      }
      if (available < MIN_COLUMN_WIDTH) endDrag();
      const next = { viewport, available, content, center };
      setGeometry((previous) =>
        previous.viewport === next.viewport &&
        previous.available === next.available &&
        previous.content === next.content &&
        previous.center === next.center
          ? previous
          : next,
      );
    };
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    const trackViewport = () => {
      if (scrollport && root.contains(scrollport)) return;
      const next = root.querySelector<HTMLElement>(MESSAGE_SCROLLPORT);
      // The welcome screen has no scrollport. Mutations in its composer,
      // menus or extensions must not force a full layout on every update.
      if (next === scrollport) return;
      if (viewport) observer?.unobserve(viewport);
      if (scrollport) {
        observer?.unobserve(scrollport);
        endDrag();
      }
      scrollport = next;
      viewport =
        scrollport?.closest<HTMLElement>(MESSAGE_VIEWPORT_SELECTOR) ?? null;
      if (viewport) observer?.observe(viewport);
      if (scrollport) observer?.observe(scrollport, { box: "border-box" });
      measure();
    };
    observer?.observe(root);
    const mounts = new MutationObserver(trackViewport);
    mounts.observe(root, { childList: true, subtree: true });
    if (!observer) window.addEventListener("resize", measure);
    trackViewport();
    if (!observer && !scrollport) measure();
    return () => {
      mounts.disconnect();
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [rootRef, endDrag]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || customWidth === null) return;
    root.style.setProperty("--chat-content-width", `${customWidth}px`);
    root.setAttribute("data-chat-custom-width", "");
    return () => {
      root.style.removeProperty("--chat-content-width");
      root.removeAttribute("data-chat-custom-width");
    };
  }, [customWidth, rootRef]);

  function storeWidth(width: number | null) {
    endDrag();
    setPreferred(width);
    try {
      if (width === null)
        localStorage.removeItem(CHAT_CONTENT_WIDTH_STORAGE_KEY);
      else localStorage.setItem(CHAT_CONTENT_WIDTH_STORAGE_KEY, String(width));
    } catch {
      // The active page can still resize when storage is unavailable.
    }
  }

  useEffect(() => {
    const reset = () => {
      endDrag();
      setPreferred(null);
    };
    window.addEventListener(CHAT_WIDE_MODE_CHANGE_EVENT, reset);
    return () => window.removeEventListener(CHAT_WIDE_MODE_CHANGE_EVENT, reset);
  }, [endDrag]);

  const label = t("chat.resizeConversation", "Resize message width");
  const hint = t(
    "chat.resizeConversationHint",
    "Drag to resize. Double-click to reset.",
  );

  if (!canResize || !viewport || content <= 0) return null;

  return createPortal(
    <div className={styles.chatWidthControls}>
      {([-1, 1] as const).map((direction) => {
        const edge = center + (direction * displayed) / 2;
        const gutter = direction === -1 ? edge : available - edge;
        const clearance = Math.min(
          HANDLE_OFFSET,
          gutter - HANDLE_WIDTH - EDGE_CLEARANCE,
        );
        if (clearance < 0) return null;
        const left =
          direction === -1 ? edge - clearance - HANDLE_WIDTH : edge + clearance;
        return (
          <div
            key={direction}
            className={styles.chatWidthHandle}
            data-chat-width-handle={direction === -1 ? "left" : "right"}
            style={{ left }}
            role="separator"
            tabIndex={0}
            aria-label={label}
            aria-orientation="vertical"
            aria-valuemin={MIN_WIDTH}
            aria-valuemax={Math.max(maxWidth, displayed)}
            aria-valuenow={Math.max(MIN_WIDTH, displayed)}
            title={hint}
            onPointerDown={(event) => {
              if (event.button !== 0 || drag.current) return;
              event.preventDefault();
              event.currentTarget.focus({ preventScroll: true });
              event.currentTarget.setPointerCapture(event.pointerId);
              event.currentTarget.setAttribute("data-dragging", "");
              drag.current = {
                target: event.currentTarget,
                pointer: event.pointerId,
                x: event.clientX,
                width: displayed,
              };
            }}
            onPointerMove={(event) => {
              const start = drag.current;
              if (start?.pointer === event.pointerId) {
                const y =
                  event.clientY -
                  event.currentTarget.getBoundingClientRect().top;
                event.currentTarget.style.setProperty(
                  "--chat-width-pointer-y",
                  `${y}px`,
                );
                const delta = event.clientX - start.x;
                setPreview(
                  delta === 0
                    ? null
                    : clamp(start.width + 2 * direction * delta),
                );
              }
            }}
            onPointerUp={(event) => {
              const start = drag.current;
              if (start?.pointer !== event.pointerId) return;
              const delta = event.clientX - start.x;
              const width = clamp(start.width + 2 * direction * delta);
              if (delta !== 0 && width !== start.width) storeWidth(width);
              else endDrag();
            }}
            onPointerCancel={(event) => {
              if (drag.current?.pointer === event.pointerId) endDrag();
            }}
            onLostPointerCapture={(event) => {
              if (drag.current?.pointer === event.pointerId) endDrag();
            }}
            onDoubleClick={() => storeWidth(null)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && drag.current) {
                endDrag();
                event.preventDefault();
                event.stopPropagation();
                return;
              }
              if (drag.current) return;
              let width: number | null;
              switch (event.key) {
                case "ArrowLeft":
                  width = clamp(displayed - direction * KEY_STEP);
                  break;
                case "ArrowRight":
                  width = clamp(displayed + direction * KEY_STEP);
                  break;
                case "Home":
                  width = MIN_WIDTH;
                  break;
                case "End":
                  width = maxWidth;
                  break;
                case "Delete":
                  width = null;
                  break;
                default:
                  return;
              }
              event.preventDefault();
              event.stopPropagation();
              if (width !== displayed) storeWidth(width);
            }}
          />
        );
      })}
    </div>,
    viewport,
  );
}
