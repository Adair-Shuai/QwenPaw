import React from "react";
import { getHost } from "./runtime";

type Props = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
};

// Use the host router to keep BrowserRouter and the per-window OS router
// independent. Keep a real, same-origin href for opening in another tab.
export function Link({ to, onClick, ...props }: Props) {
  const host = getHost();
  const navigate = host.useNavigate?.();
  const pathname = host.useLocation?.().pathname;
  const current = window.location.pathname;
  const base =
    pathname && current.endsWith(pathname)
      ? current.slice(0, -pathname.length)
      : "";
  return (
    <a
      {...props}
      href={base + to}
      onClick={(event) => {
        onClick?.(event);
        if (
          !navigate ||
          event.defaultPrevented ||
          event.button !== 0 ||
          event.altKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.metaKey
        )
          return;
        event.preventDefault();
        navigate(to);
      }}
    />
  );
}
