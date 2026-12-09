import { getHost, type QwenPawHost } from "../core/runtime";
import { GenUiSettingsSection } from "../genui/GenUiSettingsPage";

function InterfaceStyleSettings({
  preference,
}: {
  preference: NonNullable<QwenPawHost["ugsciStyle"]>;
}) {
  const { React, antd } = getHost();
  const value = React.useSyncExternalStore(
    preference.subscribe,
    preference.get,
  );
  return React.createElement(
    "section",
    { "aria-labelledby": "ugsci-interface-style-title" },
    React.createElement(
      "h2",
      { id: "ugsci-interface-style-title" },
      "界面样式",
    ),
    React.createElement(
      "div",
      { className: "ugsci-pref-group" },
      React.createElement(
        "div",
        { className: "ugsci-pref-row" },
        React.createElement(
          "div",
          null,
          React.createElement("strong", null, "工作台布局"),
          React.createElement("p", null, "选择现有样式或 Minimax 的信息布局。"),
        ),
        React.createElement(antd.Segmented, {
          "aria-label": "界面样式",
          value,
          options: [
            { value: "default", label: "现有样式" },
            { value: "minimax", label: "Minimax" },
          ],
          onChange: preference.set,
        }),
      ),
    ),
  );
}

const settingsCss = `
.ugsci-pref { width:100%; min-width:0; color:var(--settings-ink,var(--app-text)); }
.ugsci-pref h1 { margin:0; font-size:2em; line-height:1.25; letter-spacing:-.035em; }
.ugsci-pref h2 { margin:24px 0 10px; font-size:1.15em; }
.ugsci-pref p { margin:4px 0 0; line-height:1.55; color:var(--settings-secondary,var(--app-text-secondary)); }
.ugsci-pref-group { border:1px solid var(--settings-line,var(--app-border)); border-radius:9px; overflow:hidden; }
.ugsci-pref-row { display:flex; align-items:center; justify-content:space-between; gap:18px; padding:14px 16px; min-height:54px; }
.ugsci-pref-row + .ugsci-pref-row { border-top:1px solid var(--settings-hairline,var(--app-border-subtle)); }
.ugsci-pref-status { display:inline-flex; align-items:center; gap:6px; flex-shrink:0; }
.ugsci-pref-status::before { content:""; width:7px; height:7px; border-radius:50%; background:currentColor; }
.ugsci-pref-status[data-state="on"] { color:var(--app-success-text); }
.ugsci-pref-status[data-state="warning"] { color:var(--app-warning-text); }
@media (max-width:560px) { .ugsci-pref-row { flex-wrap:wrap; gap:10px; } }
`;

/** UGSci preferences share the settings center route and host theme. */
export function UgsciSettingsPage() {
  const { React, ugsciStyle } = getHost();
  return React.createElement(
    "div",
    { className: "ugsci-pref" },
    React.createElement("style", null, settingsCss),
    React.createElement("h1", null, "UGSci 设置"),
    React.createElement("p", null, "管理工作台界面样式和生成式界面偏好。"),
    ugsciStyle &&
      React.createElement(InterfaceStyleSettings, { preference: ugsciStyle }),
    React.createElement(GenUiSettingsSection),
  );
}

/** Preserve bookmarks while keeping Settings Center as the visible destination. */
export function LegacyGenUiSettingsRedirect() {
  const { React } = getHost();
  React.useEffect(() => {
    window.history.replaceState({}, "", "/settings/ugsci");
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, []);
  return null;
}
