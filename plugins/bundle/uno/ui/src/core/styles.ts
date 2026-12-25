import { useInsertionEffect } from "react";

let style: HTMLStyleElement | undefined;
let clients = 0;

// The menu icon, settings and current page may be mounted independently.
export function useUnoStyles() {
  useInsertionEffect(() => {
    if (!style) {
      style = document.createElement("style");
      style.dataset.unoPlugin = "styles";
      style.textContent = UNO_PLUGIN_STYLES;
      document.head.appendChild(style);
    }
    clients++;
    return () => {
      if (--clients === 0) {
        style?.remove();
        style = undefined;
      }
    };
  }, []);
}
