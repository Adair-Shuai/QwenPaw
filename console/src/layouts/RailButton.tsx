import {
  forwardRef,
  useId,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { Tooltip } from "antd";

type RailButtonProps = ComponentPropsWithoutRef<"button"> & {
  label: ReactNode;
  iconsOnly?: boolean;
};

// The button stays mounted when the dock moves. Forward the ref and events
// so the More popover and workspace picker keep their original anchor.
export const RailButton = forwardRef<HTMLButtonElement, RailButtonProps>(
  function RailButton({ label, iconsOnly, children, title, ...props }, ref) {
    const labelId = useId();
    const expanded = props["aria-expanded"];
    return (
      <Tooltip
        title={iconsOnly && !expanded ? label : null}
        placement="right"
        trigger={["hover", "focus"]}
        mouseEnterDelay={0.15}
        mouseLeaveDelay={0}
        destroyOnHidden
        arrow={false}
        styles={{ root: { pointerEvents: "none" } }}
      >
        <button
          ref={ref}
          type="button"
          aria-label={typeof label === "string" ? label : undefined}
          aria-labelledby={typeof label === "string" ? undefined : labelId}
          title={iconsOnly ? undefined : title}
          {...props}
        >
          {children}
          <span id={labelId} hidden={iconsOnly}>
            {label}
          </span>
        </button>
      </Tooltip>
    );
  },
);
