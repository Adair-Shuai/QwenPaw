import {
  Component,
  cloneElement,
  createElement,
  type ReactElement,
  type ContextType,
  type ReactNode,
  type HTMLAttributes,
} from "react";
import { MessageWindowStateContext } from "./messageWindowState";

export const MESSAGE_WINDOW_LIMIT = 32;
export const RESPONSE_WINDOW_LIMIT = 128;
// History opens at the newest turn. Start with one typical screen, then
// expand from the measured viewport. Tool steps and tables keep their limits.
const HISTORY_INITIAL_ROWS = 10;
const SCROLLER =
  '[data-history-message-window="true"], [class*="chat-anywhere-message-list-bubble-scroll"]';
const windows = new WeakMap<HTMLElement, MeasuredMessageWindow>();

export function revealCachedMessage(
  scroll: HTMLElement,
  id: string,
  ready?: () => void,
): boolean {
  for (const root of scroll.querySelectorAll<HTMLElement>(
    "[data-measured-message-window]",
  )) {
    if (windows.get(root)?.reveal(id, ready)) return true;
  }
  return false;
}

interface Props {
  tableColumns?: number;
  cacheKey?: string;
  ids: string[];
  children: (index: number) => ReactNode;
  gap?: number;
  estimate?: number;
  fragmented?: boolean;
  initialEnd?: boolean;
  maxItems?: number;
}
interface Anchor {
  id: string;
  offset: number;
}

/** The data can grow; only a fixed number of message bodies is mounted. */
export class MeasuredMessageWindow extends Component<
  Props,
  { first?: string; count?: number }
> {
  static contextType = MessageWindowStateContext;
  declare context: ContextType<typeof MessageWindowStateContext>;
  state: { first?: string; count?: number } = {
    // A response can gain earlier blocks before the reader first scrolls.
    first: this.props.fragmented ? this.props.ids[0] : undefined,
  };
  private root: HTMLElement | null = null;
  private scroll: HTMLElement | null = null;
  private observer?: ResizeObserver;
  private viewportObserver?: ResizeObserver;
  private heights = new Map<string, number>();
  private offsets: number[] = [];
  private fragmentEstimate?: number;
  private start = 0;
  private end = 0;
  private frame = 0;
  private mounted = false;

  private get minimum() {
    return this.props.initialEnd ? HISTORY_INITIAL_ROWS : MESSAGE_WINDOW_LIMIT;
  }

  private updateOffsets() {
    const { ids, gap = 0, estimate = 240 } = this.props;
    const offsets = [0];
    ids.forEach((id, i) =>
      offsets.push(
        offsets[i] +
          (this.heights.get(id) ?? this.fragmentEstimate ?? estimate) +
          (i + 1 < ids.length ? gap : 0),
      ),
    );
    this.offsets = offsets;
  }

  private rows() {
    return Array.from(this.root?.children ?? []).filter(
      (node): node is HTMLElement =>
        node instanceof HTMLElement && node.hasAttribute("data-window-row"),
    );
  }

  private anchor(): Anchor | null {
    if (!this.scroll) return null;
    // Reverse lists already keep the newest edge at zero. Restoring a row
    // here pulls the reader away on each line break until bottom follow runs.
    if (
      this.scroll.className.includes("bubble-list-order-desc") &&
      this.scroll.scrollTop >= -2
    )
      return null;
    const viewport = this.scroll.getBoundingClientRect();
    const top = viewport.top;
    const row = this.rows().find((node) => {
      const bounds = node.getBoundingClientRect();
      return bounds.bottom > top && bounds.top < viewport.bottom;
    });
    return row
      ? {
          id: row.dataset.windowRow!,
          offset: row.getBoundingClientRect().top - top,
        }
      : null;
  }

  private restore(anchor: Anchor | null) {
    if (!anchor || !this.scroll) return;
    const row = this.rows().find(
      (node) => node.dataset.windowRow === anchor.id,
    );
    if (!row) return;
    const delta =
      row.getBoundingClientRect().top -
      this.scroll.getBoundingClientRect().top -
      anchor.offset;
    if (Math.abs(delta) > 0.5) this.scroll.scrollTop += delta;
  }

  private measure = () => {
    if (!this.mounted) return false;
    let changed = false;
    for (const row of this.rows()) {
      const height =
        row.getBoundingClientRect().height -
        (Number.parseFloat(row.style.paddingBottom) || 0);
      const previousHeight = this.heights.get(row.dataset.windowRow!);
      if (
        height > 0 &&
        (previousHeight === undefined ||
          Math.abs(previousHeight - height) > 0.5)
      ) {
        this.heights.set(row.dataset.windowRow!, height);
        // A newly mounted overscan row that matches its estimate does not
        // move a spacer. Avoid scheduling a second frame after navigation.
        const estimate =
          previousHeight ?? this.fragmentEstimate ?? this.props.estimate ?? 240;
        if (
          (this.props.fragmented && this.fragmentEstimate === undefined) ||
          height !== estimate
        )
          changed = true;
      }
    }
    if (!changed) return false;
    // A first estimate changes every unmounted fragment's spacer, so
    // restore the pre-commit anchor exactly once when we learn it.
    if (this.props.fragmented && this.fragmentEstimate === undefined) {
      const heights = Array.from(this.heights.values());
      this.fragmentEstimate = Math.min(
        this.props.estimate ?? 240,
        heights.reduce((sum, height) => sum + height, 0) / heights.length,
      );
      this.forceUpdate(this.onScroll);
      return true;
    }
    // Mounted rows already occupy their real height. Neither spacer includes
    // them, so re-render only when the visible range actually changes.
    this.updateOffsets();
    this.onScroll();
    this.notifyRendered();
    return true;
  };

  private notifyRendered() {
    this.root?.dispatchEvent(
      new Event("chat-message-window-rendered", { bubbles: true }),
    );
  }

  private updateRange = () => {
    if (!this.root || !this.scroll || this.props.ids.length <= this.minimum)
      return;
    const viewport = this.scroll.getBoundingClientRect();
    const bounds = this.root.getBoundingClientRect();
    if (
      this.scroll.clientHeight > 0 &&
      (bounds.bottom <= viewport.top || bounds.top >= viewport.bottom)
    )
      return;
    const relativeTop = viewport.top - bounds.top;
    let low = 0;
    let high = this.props.ids.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (this.offsets[middle + 1] <= relativeTop) low = middle + 1;
      else high = middle;
    }
    const overscan = this.props.initialEnd ? 4 : 8;
    const relativeBottom = relativeTop + this.scroll.clientHeight;
    let visibleEnd = low;
    while (
      visibleEnd < this.props.ids.length &&
      this.offsets[visibleEnd] < relativeBottom
    ) {
      visibleEnd += 1;
    }
    const count = Math.min(
      this.props.maxItems ?? MESSAGE_WINDOW_LIMIT,
      Math.max(
        this.minimum,
        Math.min(this.props.ids.length, visibleEnd + overscan) -
          Math.max(0, low - overscan),
      ),
    );
    const start = Math.min(
      Math.max(0, low - overscan),
      Math.max(0, this.props.ids.length - count),
    );
    if (start !== this.start || count !== (this.state.count ?? this.minimum))
      this.setState({ first: this.props.ids[start], count });
  };

  private onScroll = () => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.updateRange);
  };

  componentDidMount() {
    this.mounted = true;
    if (this.root) windows.set(this.root, this);
    this.scroll = this.root?.closest<HTMLElement>(SCROLLER) ?? null;
    this.scroll?.addEventListener("scroll", this.onScroll, { passive: true });
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(this.measure);
      this.observe();
      if (this.props.initialEnd && this.scroll) {
        this.viewportObserver = new ResizeObserver(this.onScroll);
        this.viewportObserver.observe(this.scroll);
      }
    }
    if (!this.measure()) this.onScroll();
  }

  private observe() {
    this.observer?.disconnect();
    this.rows().forEach((row) => this.observer?.observe(row));
  }

  getSnapshotBeforeUpdate(): Anchor | null {
    return this.anchor();
  }

  componentDidUpdate(_previous: Props, _state: unknown, anchor: Anchor | null) {
    this.restore(anchor);
    this.observe();
    if (this.measure()) return;
    if (_previous.ids !== this.props.ids) this.onScroll();
    this.notifyRendered();
  }

  componentWillUnmount() {
    this.mounted = false;
    cancelAnimationFrame(this.frame);
    this.scroll?.removeEventListener("scroll", this.onScroll);
    this.observer?.disconnect();
    this.viewportObserver?.disconnect();
    if (this.root) windows.delete(this.root);
  }

  reveal(id: string, ready?: () => void): boolean {
    const index = this.props.ids.indexOf(id);
    if (index < 0) return false;
    const start = Math.max(
      0,
      Math.min(index - 4, this.props.ids.length - this.minimum),
    );
    this.setState({ first: this.props.ids[start] }, ready);
    return true;
  }

  render() {
    if (this.props.cacheKey && this.context) {
      const saved = this.context.heights.get(this.props.cacheKey);
      if (saved) this.heights = saved;
      else this.context.heights.set(this.props.cacheKey, this.heights);
    }
    const { ids, gap = 0 } = this.props;
    const count = this.state.count ?? this.minimum;
    const previousFirst = this.state.first;
    const index = previousFirst ? ids.indexOf(previousFirst) : -1;
    this.start = Math.max(
      0,
      Math.min(
        ids.length - count,
        index >= 0 ? index : this.props.initialEnd ? ids.length - count : 0,
      ),
    );
    this.end = Math.min(ids.length, this.start + count);
    this.updateOffsets();
    const spacer = (height: number, key: string) =>
      this.props.tableColumns ? (
        <tr key={key} aria-hidden="true">
          <td
            colSpan={this.props.tableColumns}
            style={{ height, padding: 0, border: 0 }}
          />
        </tr>
      ) : (
        <div key={key} aria-hidden="true" style={{ height }} />
      );
    return createElement(
      this.props.tableColumns ? "tbody" : "div",
      {
        ref: (node: HTMLElement | null) => {
          this.root = node;
        },
        "data-measured-message-window": "true",
      },
      [
        spacer(this.offsets[this.start], "before"),
        ...ids.slice(this.start, this.end).map((id, offset) => {
          const index = this.start + offset;
          const child = this.props.children(index);
          if (this.props.tableColumns)
            return cloneElement(
              child as ReactElement<
                HTMLAttributes<HTMLTableRowElement> & {
                  "data-window-row"?: string;
                }
              >,
              { key: id, "data-window-row": id },
            );
          return (
            <div
              key={id}
              data-window-row={id}
              style={{
                display: "flow-root",
                paddingBottom: index + 1 < ids.length ? gap : 0,
              }}
            >
              {child}
            </div>
          );
        }),
        spacer(
          this.end < ids.length
            ? this.offsets[ids.length] - this.offsets[this.end]
            : 0,
          "after",
        ),
      ],
    );
  }
}
