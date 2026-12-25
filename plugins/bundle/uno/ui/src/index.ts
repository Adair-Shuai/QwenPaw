import React from "react";
import { api, hasMenu, type Disposable } from "./core/runtime";
import { useUnoStyles } from "./core/styles";
import UnoPage from "./pages/Uno";
import UnoNavIcon from "./pages/Uno/UnoNavIcon";
import { registerPreferences } from "./settings/UgsciSettingsPage";

const id = "uno.assistant";
function Uno() {
  useUnoStyles();
  return React.createElement(UnoPage);
}
function Icon({ size = 18 }: { size?: number }) {
  useUnoStyles();
  return React.createElement(UnoNavIcon, { size });
}

function register() {
  // The registry includes hidden entries. Honor customized sidebars and
  // never start a second badge monitor on hosts with the built-in page.
  if (hasMenu("core.uno") || hasMenu(id)) return;
  const registrations: Disposable[] = [];
  try {
    registrations.push(
      api.route.add("uno", { id, path: "/uno", label: "Uno", component: Uno }),
    );
    registerPreferences(registrations);
    registrations.push(
      api.menu.add("uno", {
        id,
        route: id,
        location: "primary.agentScoped",
        order: 3,
        label: () => "Uno",
        icon: Icon,
      }),
    );
  } catch (error) {
    for (const entry of registrations.reverse()) entry?.dispose();
    throw error;
  }
}

register();
