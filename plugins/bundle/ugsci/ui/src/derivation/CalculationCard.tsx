import type { ReactNode } from "react";
import { getHost } from "../core/runtime";

export interface CardMetric {
  label: string;
  value: string;
}

interface Props {
  title: string;
  metrics: CardMetric[];
  notice?: string;
  critical?: boolean;
  action: string;
  onOpen?: () => void;
  renderDetails?: () => ReactNode;
}

const muted =
  "var(--app-text-secondary, var(--ant-color-text-secondary, #626c76))";

// Only mount the detailed tree after the first open. Keep edited inputs alive
// across collapse/expand, without mounting any charts for untouched cards.
export function CalculationCard({
  title,
  metrics,
  notice,
  critical,
  action,
  onOpen,
  renderDetails,
}: Props) {
  const React = getHost().React;
  const [open, setOpen] = React.useState(false);
  const [visited, setVisited] = React.useState(false);
  const detailsId = React.useId();
  return (
    <section
      aria-label={title}
      className="qwenpaw-calculation-card"
      style={{
        minWidth: 0,
        maxWidth: "100%",
        boxSizing: "border-box",
        padding: "9px 13px",
        borderRadius: 12,
        border:
          "1px solid var(--app-border, var(--ant-color-border-secondary, #dfe3e6))",
        background: "var(--app-surface, var(--ant-color-bg-container, #fff))",
        color: "var(--app-text, var(--ant-color-text, #202628))",
        overflowWrap: "anywhere",
        fontSize: "var(--app-font-secondary, 13px)",
        lineHeight: 1.5,
      }}
    >
      <div
        style={{
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <strong style={{ flex: "1 1 9em", minWidth: 0, fontWeight: 600 }}>
          {title}
        </strong>
        <button
          type="button"
          data-calculation-action=""
          aria-expanded={renderDetails ? open : undefined}
          aria-controls={renderDetails ? detailsId : undefined}
          onClick={
            renderDetails
              ? () => {
                  setVisited(true);
                  setOpen(!open);
                }
              : onOpen
          }
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            cursor: "pointer",
            font: "inherit",
            border: 0,
            borderRadius: 6,
            padding: "2px 4px",
            minHeight: 28,
            color: "var(--app-accent-text, var(--ant-color-primary, #1762ae))",
            background: "transparent",
          }}
        >
          {open ? "收起详情" : action}
          <svg
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            style={{
              transform: renderDetails
                ? open
                  ? "rotate(-90deg)"
                  : "rotate(90deg)"
                : undefined,
            }}
          >
            <path
              d="m6 3 5 5-5 5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
      {!open && metrics.length > 0 && (
        <dl
          style={{
            margin: "5px 0 2px",
            display: "flex",
            flexWrap: "wrap",
            gap: "6px 10px",
          }}
        >
          {metrics.slice(0, 3).map(({ label, value }, index) => (
            <div key={index} style={{ flex: "1 1 6em", minWidth: 0 }}>
              <dt
                style={{
                  color: muted,
                  fontSize: "var(--app-font-caption, 12px)",
                }}
              >
                {label}
              </dt>
              <dd
                style={{
                  margin: 0,
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                  fontSize: value.length > 26 ? "1em" : "1.18em",
                }}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {notice && !open && (
        <div
          role="note"
          style={{
            marginTop: 5,
            fontSize: "var(--app-font-caption, 12px)",
            color: critical
              ? "var(--ant-color-error-text, #bf3333)"
              : "var(--ant-color-warning-text, #99600c)",
          }}
        >
          {notice}
        </div>
      )}
      {renderDetails && (
        <div
          id={detailsId}
          hidden={!open}
          style={{ minWidth: 0, overflowX: "auto" }}
        >
          {visited && renderDetails()}
        </div>
      )}
    </section>
  );
}
