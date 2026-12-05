import { getHost, type QwenPawHost } from "../core/runtime";
import { GenUiSettingsSection } from "../genui/GenUiSettingsPage";

function SidebarDensitySettingsSection({
  preference,
}: {
  preference: NonNullable<QwenPawHost["sidebarDensity"]>;
}) {
  const { React, antd } = getHost();
  const density = React.useSyncExternalStore(
    preference.subscribe,
    preference.get,
  );
  return React.createElement(
    "section",
    {
      "aria-labelledby": "ugsci-sidebar-density-title",
      style: { marginBottom: 28 },
    },
    React.createElement(
      antd.Typography.Title,
      { level: 3, id: "ugsci-sidebar-density-title" },
      "侧边栏",
    ),
    React.createElement(
      antd.Card,
      null,
      React.createElement(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            flexWrap: "wrap",
          },
        },
        React.createElement(
          "div",
          null,
          React.createElement(
            antd.Typography.Text,
            { strong: true },
            "图标紧凑程度",
          ),
          React.createElement(
            antd.Typography.Paragraph,
            { type: "secondary", style: { margin: "4px 0 0" } },
            "调整功能导航的图标间距。默认中等，可显示更多入口，修改后自动保存。",
          ),
        ),
        React.createElement(antd.Segmented, {
          "aria-label": "侧边栏图标紧凑程度",
          value: density,
          options: [
            { value: "comfortable", label: "宽松" },
            { value: "medium", label: "中等" },
            { value: "compact", label: "紧凑" },
          ],
          onChange: preference.set,
        }),
      ),
    ),
  );
}

function ChatNavigationSettings({
  preference,
}: {
  preference: NonNullable<QwenPawHost["expertChatMode"]>;
}) {
  const { React, antd } = getHost();
  const value = React.useSyncExternalStore(
    preference.subscribe,
    preference.get,
  );
  return React.createElement(
    "section",
    { "aria-labelledby": "ugsci-chat-mode", style: { marginBottom: 28 } },
    React.createElement(
      antd.Typography.Title,
      { level: 3, id: "ugsci-chat-mode" },
      "聊天导航",
    ),
    React.createElement(
      antd.Card,
      null,
      React.createElement(
        antd.Typography.Paragraph,
        null,
        "专家会话在聊天页显示会话、历史和联系人，可从联系人发起私聊或创建专家群聊。",
      ),
      React.createElement(antd.Segmented, {
        "aria-label": "聊天导航模式",
        // Segmented skips onChange for the checked radio. Selecting classic
        // again still commits that choice over an old development preview URL.
        onClick: (event: { target: EventTarget | null }) => {
          const input = event.target;
          if (input instanceof HTMLInputElement && input.closest("label")?.querySelector("[data-chat-mode]")?.getAttribute("data-chat-mode") === value) {
            preference.set(value);
          }
        },
        value,
        options: [
          { value: "classic", label: React.createElement("span", { "data-chat-mode": "classic" }, "经典布局") },
          { value: "experts", label: React.createElement("span", { "data-chat-mode": "experts" }, "专家会话") },
        ],
        onChange: preference.set,
      }),
    ),
  );
}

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
  const { React, antd, sidebarDensity, expertChatMode, ugsciStyle } =
    getHost();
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
    expertChatMode &&
      React.createElement(ChatNavigationSettings, {
        preference: expertChatMode,
      }),
    sidebarDensity &&
      React.createElement(SidebarDensitySettingsSection, {
        preference: sidebarDensity,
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
