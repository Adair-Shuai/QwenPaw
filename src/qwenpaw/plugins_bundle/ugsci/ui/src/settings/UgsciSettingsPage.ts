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
    {
      "aria-labelledby": "ugsci-interface-style-title",
      style: { marginBottom: 28 },
    },
    React.createElement(
      antd.Typography.Title,
      { level: 3, id: "ugsci-interface-style-title" },
      "界面样式",
    ),
    React.createElement(
      antd.Card,
      null,
      React.createElement(
        antd.Typography.Paragraph,
        null,
        "Minimax 提供一套可选的界面外观与信息布局，用于对比和调优；选择「现有样式」时界面保持原样。",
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
  );
}

/** UGSci preferences live here so new settings share the same entry point. */
export function UgsciSettingsPage() {
  const { React, antd, ugsciStyle } = getHost();
  return React.createElement(
    "div",
    { style: { width: "100%" } },
    React.createElement(antd.Typography.Title, { level: 2 }, "UGSci 设置"),
    React.createElement(
      antd.Typography.Paragraph,
      { type: "secondary", style: { marginBottom: 28 } },
      "集中管理 UGSci 的功能与偏好设置。",
    ),
    ugsciStyle &&
      React.createElement(InterfaceStyleSettings, {
        preference: ugsciStyle,
      }),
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
