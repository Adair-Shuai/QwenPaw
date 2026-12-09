import { apiFetch } from "../core/runtime";
import { getHost } from "../core/runtime";

type GenUiConfig = {
  enabled: boolean;
  persisted_enabled: boolean;
  overridden: boolean;
  channels: string[];
  allow_html: boolean;
  allow_actions: string[];
  backend_unavailable?: boolean;
};

const DEGRADED_CONFIG: GenUiConfig = {
  enabled: true,
  persisted_enabled: true,
  overridden: false,
  channels: ["response.append"],
  allow_html: false,
  allow_actions: [],
  backend_unavailable: true,
};

function publishConfig(value: GenUiConfig): void {
  const QP = (window as any).QwenPaw;
  if (QP) QP.genui = { ...(QP.genui || {}), config: value };
}

export function GenUiSettingsSection() {
  const React = getHost().React;
  const { Spin, Switch, message } = getHost().antd;
  const { useEffect, useState } = React;
  const [config, setConfig] = useState(null as GenUiConfig | null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const load = (notify = false) => {
      apiFetch<GenUiConfig>("/ugsci/genui/config")
        .then((value) => {
          if (active) {
            setConfig(value);
            publishConfig(value);
          }
        })
        .catch((error) => {
          if (!active) return;
          setConfig(DEGRADED_CONFIG);
          publishConfig(DEGRADED_CONFIG);
          if (notify) message.error(String(error));
          retryTimer = setTimeout(() => load(false), 30_000);
        });
    };
    load(true);
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  const update = async (enabled: boolean) => {
    setSaving(true);
    try {
      const value = await apiFetch<GenUiConfig>("/ugsci/genui/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      setConfig(value);
      publishConfig(value);
      message.success(
        value.overridden
          ? "设置已保存，但环境变量或插件配置正在覆盖它"
          : enabled
          ? "GenUI 已开启"
          : "GenUI 已关闭",
      );
    } catch (error) {
      message.error(`保存 GenUI 设置失败：${String(error)}`);
    } finally {
      setSaving(false);
    }
  };

  const effectiveDescription = !config
    ? ""
    : config.backend_unavailable
    ? "UGSci 后端当前不可用，正在使用兼容降级模式；设置不会写入。"
    : config.overridden
    ? "环境变量或插件配置覆盖了本地偏好。"
    : config.enabled
    ? "GenUI 当前有效；各 Agent 仍可显式关闭自己的 GenUI 工具"
    : "GenUI 已全局关闭；已有界面仍可查看，但 Agent 不会再生成或更新界面。";
  return React.createElement(
    "section",
    { "aria-labelledby": "ugsci-genui-title" },
    React.createElement("h2", { id: "ugsci-genui-title" }, "GenUI"),
    React.createElement(
      "div",
      { className: "ugsci-pref-group" },
      config === null
        ? React.createElement(
            "div",
            { className: "ugsci-pref-row" },
            React.createElement(Spin),
          )
        : React.createElement(
            React.Fragment,
            null,
            React.createElement(
              "div",
              { className: "ugsci-pref-row" },
              React.createElement(
                "div",
                null,
                React.createElement("strong", null, "启用 GenUI"),
                React.createElement(
                  "p",
                  null,
                  "允许智能体在对话中生成和更新表格、图表、表单与卡片。",
                ),
              ),
              React.createElement(Switch, {
                "aria-label": "启用 GenUI",
                checked: config.persisted_enabled,
                loading: saving,
                disabled: config.backend_unavailable,
                onChange: update,
              }),
            ),
            React.createElement(
              "div",
              { className: "ugsci-pref-row", role: "status" },
              React.createElement(
                "div",
                null,
                React.createElement("strong", null, "实际生效状态"),
                React.createElement("p", null, effectiveDescription),
              ),
              React.createElement(
                "span",
                {
                  className: "ugsci-pref-status",
                  "data-state":
                    config.backend_unavailable || config.overridden
                      ? "warning"
                      : config.enabled
                      ? "on"
                      : "off",
                },
                config.backend_unavailable
                  ? "不可用"
                  : config.overridden
                  ? config.enabled
                    ? "配置覆盖 · 开启"
                    : "配置覆盖 · 关闭"
                  : config.enabled
                  ? "已开启"
                  : "已关闭",
              ),
            ),
          ),
    ),
  );
}
