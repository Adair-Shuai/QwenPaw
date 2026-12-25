import React from "react";
import {
  api,
  getHost,
  hasMenu,
  type Disposable,
  type Wrapper,
} from "../core/runtime";
import { useUnoStyles } from "../core/styles";
import { UnoSettingsSection } from "./UnoSettingsSection";
import "./settings.less";

function UnoPreferences({ standalone = false }: { standalone?: boolean }) {
  useUnoStyles();
  return React.createElement(
    "div",
    {
      className:
        "ugsci-pref uno-plugin-settings" +
        (standalone ? " uno-standalone" : ""),
    },
    standalone && React.createElement("h1", null, "UGSci 设置"),
    React.createElement(UnoSettingsSection),
  );
}

// Rebuilding an unrelated route must not remount a settings form in progress.
function stable(wrapper: Wrapper): Wrapper {
  const cache = new WeakMap<Parameters<Wrapper>[0], ReturnType<Wrapper>>();
  return (Inner) => {
    let wrapped = cache.get(Inner);
    if (!wrapped) {
      wrapped = wrapper(Inner);
      cache.set(Inner, wrapped);
    }
    return wrapped;
  };
}

export function registerPreferences(registrations: Disposable[]) {
  // A route wrapper can be registered before its target. The registry owns
  // both wrappers and removes them together with the Uno source.
  registrations.push(
    api.route.wrap(
      "uno",
      "ugsci.settings",
      stable(
        (Inner) =>
          function IntegratedPreferences(props) {
            return React.createElement(
              React.Fragment,
              null,
              React.createElement(Inner, props),
              React.createElement(UnoPreferences),
            );
          },
      ),
    ),
  );
  registrations.push(
    api.route.wrap(
      "uno",
      "core.settings-center",
      stable(
        (Inner) =>
          function SettingsBridge(props) {
            const path =
              getHost().useLocation?.().pathname ?? window.location.pathname;
            // These are registry entries, independent of sidebar visibility. If the
            // optional UGSci extension is absent the host would redirect to General.
            if (
              path.replace(/\/$/, "") === "/settings/ugsci" &&
              !props.routeId &&
              !hasMenu("ugsci.experts") &&
              !hasMenu("ugsci.storage-dynamics") &&
              !hasMenu("ugsci.settings")
            ) {
              return React.createElement(UnoPreferences, { standalone: true });
            }
            return React.createElement(Inner, props);
          },
      ),
    ),
  );
}
