import { useAutoSave } from "@/hooks/useAutoSave";
import { SettingsDrawer as Drawer } from "@/components/interaction/SettingsDrawer";
import {
  CapabilityConfig,
  useCapabilityWorkspace,
} from "@/components/interaction/CapabilityWorkspace";
import {
  Collapse,
  Form,
  Input,
  Switch,
  Button,
  Select,
  InputNumber,
} from "@agentscope-ai/design";
import { ChevronRight, Link as LinkOutlined } from "lucide-react";
import { Segmented, type FormInstance } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ACP_DEFAULT_STDIO_BUFFER_LIMIT_BYTES,
  type ACPAgentConfig,
  type ACPToolParseMode,
} from "../../../../api/types";
import { getWebsiteLang } from "../../../../layouts/constants";
import styles from "./ACPDrawer.module.less";
import { openExternalLink } from "../../../../utils/openExternalLink";

import type { MCPReadiness } from "@/components/MCPFeatureStatus";
import { ACPConnectionTest } from "./ACPConnectionTest";

interface ACPDrawerProps {
  agentId?: string | null;
  readiness?: MCPReadiness;
  surfaceId?: string;
  open: boolean;
  activeKey: string | null;
  isCreateMode?: boolean;
  form: FormInstance<Record<string, unknown>>;
  saving: boolean;
  initialValues?: ACPAgentConfig;
  canEditKey?: boolean;
  canDelete?: boolean;
  onClose: () => void;
  onSubmit: (
    values: Record<string, unknown>,
  ) => boolean | void | Promise<boolean | void>;
  onDelete?: (discardPendingEdits: () => void) => void;
}

function validProxyUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      /^(https?|socks5h?):\/\/[^\s/\\?#]+\/?$/i.test(value) &&
      !/:\/?$/.test(value) &&
      value.indexOf("@") === value.lastIndexOf("@") &&
      !!url.hostname &&
      url.port !== "0" &&
      (!url.pathname || url.pathname === "/")
    );
  } catch {
    return false;
  }
}

const TOOL_PARSE_MODE_OPTIONS: { value: ACPToolParseMode; label: string }[] = [
  { value: "call_title", label: "call_title" },
  { value: "update_detail", label: "update_detail" },
  { value: "call_detail", label: "call_detail" },
];

const ACP_DOC_SECTION_HASH = {
  zh: "如何配置外部-runner",
  en: "How-to-configure-external-runners",
} as const;

function getACPDocsUrl(lang: string): string {
  const websiteLang = getWebsiteLang(lang);
  const hash =
    websiteLang === "zh" ? ACP_DOC_SECTION_HASH.zh : ACP_DOC_SECTION_HASH.en;
  return `https://qwenpaw.agentscope.io/docs/acp-integration?lang=${websiteLang}#${hash}`;
}

function findInvalidEnvLine(value: unknown): string | null {
  const lines = String(value || "")
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);

  for (const line of lines) {
    const index = line.indexOf("=");
    if (index <= 0 || !line.slice(0, index).trim()) {
      return line;
    }
  }
  return null;
}

export function ACPDrawer({
  agentId,
  open,
  surfaceId,
  readiness = "ready",
  activeKey,
  isCreateMode = false,
  form,
  saving,
  initialValues,
  canEditKey = false,
  canDelete = false,
  onClose,
  onSubmit,
  onDelete,
}: ACPDrawerProps) {
  const { t, i18n } = useTranslation();
  const focused = useCapabilityWorkspace();
  const Editor = focused ? CapabilityConfig : Drawer;
  const [formRevision, setFormRevision] = useState(0);
  const proxyMode = Form.useWatch("proxy_mode", form) ?? "inherit";
  const transport = Form.useWatch("transport", form);
  const remote = isCreateMode ? transport === "ssh" : !!initialValues?.ssh;
  const enabled = Form.useWatch("enabled", form);
  const runnerName = Form.useWatch("agentKey", form);
  const command = Form.useWatch("command", form);
  const args = Form.useWatch("argsText", form);
  const legacyCodex =
    activeKey === "codex" &&
    initialValues?.args.length === 2 &&
    command === "npx" &&
    args === "-y\n@zed-industries/codex-acp";
  const { schedule, requestClose, flush, discard } = useAutoSave(async () => {
    if (isCreateMode) return;
    const values = form.getFieldsValue(true);
    try {
      await form.validateFields();
    } catch {
      return false;
    }
    return await onSubmit(values);
  });
  const onEdit = () => {
    setFormRevision((revision) => revision + 1);
    if (!isCreateMode) schedule();
  };

  return (
    <Editor
      surfaceId={surfaceId}
      title={
        isCreateMode
          ? t("acp.createTitle")
          : activeKey
          ? `${t("acp.editTitle")}: ${activeKey}`
          : t("acp.editTitle")
      }
      open={open}
      onClose={() => void requestClose(onClose)}
      {...(focused
        ? {
            onCancel: () => void requestClose(onClose),
            autoSave: !isCreateMode,
          }
        : {})}
      width={640}
      footer={
        canDelete || isCreateMode ? (
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <div>
              {canDelete ? (
                <Button danger onClick={() => onDelete?.(discard)}>
                  {t("common.delete")}
                </Button>
              ) : null}
            </div>
            {isCreateMode && (
              <div
                style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}
              >
                <Button onClick={onClose}>{t("common.cancel")}</Button>
                <Button
                  type="primary"
                  loading={saving}
                  onClick={() => form.submit()}
                >
                  {t("common.create")}
                </Button>
              </div>
            )}
          </div>
        ) : undefined
      }
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        className={styles.form}
        initialValues={initialValues}
        onValuesChange={onEdit}
        onFinish={onSubmit}
      >
        <Form.Item
          name="agentKey"
          hidden={!canEditKey}
          label={t("acp.agentKey")}
          rules={[
            { required: true, message: t("acp.agentKeyRequired") },
            {
              pattern: /^[A-Za-z0-9_-]+$/,
              message: t("acp.agentKeyInvalid"),
            },
          ]}
        >
          <Input placeholder="my_custom_runner" disabled={!canEditKey} />
        </Form.Item>

        <div className={styles.switchRow}>
          <span>
            {t("acp.enabled")}
            {readiness !== "ready" && " · " + t("mcpFeature." + readiness)}
          </span>
          <Form.Item name="enabled" valuePropName="checked" noStyle>
            <Switch
              disabled={readiness !== "ready"}
              aria-label={t("acp.enabled")}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="transport"
          label={t("acp.ssh.location")}
          hidden={!isCreateMode}
        >
          <Segmented
            options={[
              { value: "local", label: t("acp.ssh.local") },
              { value: "ssh", label: t("acp.ssh.remote") },
            ]}
          />
        </Form.Item>
        {remote && (
          <>
            <Form.Item
              name="sshHost"
              label={t("acp.ssh.host")}
              extra={t("acp.ssh.hostHelp")}
              rules={[
                {
                  required: true,
                  pattern:
                    /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*@)?[A-Za-z0-9_][A-Za-z0-9_.-]*$/,
                  message: t("acp.ssh.invalidHost"),
                },
              ]}
            >
              <Input
                placeholder="dev@build"
                maxLength={255}
                autoComplete="off"
              />
            </Form.Item>
            <Form.Item
              name="sshCwd"
              label={t("acp.ssh.cwd")}
              extra={t("acp.ssh.cwdHelp")}
              rules={[
                {
                  required: true,
                  pattern: /^\/[^\r\n]*$/,
                  message: t("acp.ssh.invalidCwd"),
                },
              ]}
            >
              <Input
                placeholder="/srv/projects/demo"
                maxLength={4096}
                autoComplete="off"
              />
            </Form.Item>
          </>
        )}
        <Form.Item
          name="command"
          label={t("acp.command")}
          rules={[{ required: true, message: t("acp.commandRequired") }]}
        >
          <Input placeholder="qwen" />
        </Form.Item>

        <Form.Item
          name="argsText"
          label={t("acp.args")}
          tooltip={t("acp.argsHelp")}
        >
          <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} />
        </Form.Item>

        <div className={styles.formTopActions}>
          {legacyCodex && (
            <div className={styles.upgrade}>
              <span>{t("acp.adapterDeprecated")}</span>
              <Button
                size="small"
                onClick={() => {
                  form.setFieldValue(
                    "argsText",
                    "-y\n@agentclientprotocol/codex-acp",
                  );
                  onEdit();
                }}
              >
                {t("acp.upgradeAdapter")}
              </Button>
            </div>
          )}
          <Button
            type="text"
            size="small"
            icon={<LinkOutlined size="1em" />}
            onClick={() => openExternalLink(getACPDocsUrl(i18n.language))}
            title={t("acp.docsHelp")}
            className={styles.docs}
            style={{ color: "var(--app-accent)" }}
          >
            {t("acp.docs")}
          </Button>
        </div>

        <Form.Item
          name="proxy_mode"
          hidden={remote}
          label={t("acp.proxyMode")}
          extra={t(
            proxyMode === "inherit"
              ? "acp.proxyInheritHelp"
              : "acp.proxyOverrideHelp",
          )}
        >
          <Segmented
            options={[
              { value: "inherit", label: t("acp.proxyInherit") },
              { value: "disabled", label: t("network.modeDisabled") },
              { value: "custom", label: t("network.modeCustom") },
            ]}
          />
        </Form.Item>
        {!remote && proxyMode === "custom" && (
          <Form.Item
            name="custom_proxy_url"
            label={t("acp.proxyUrl")}
            rules={[
              {
                validator: async (_, value) => {
                  if (!validProxyUrl(String(value || "").trim())) {
                    throw new Error(t("acp.check.error.invalid_proxy"));
                  }
                },
              },
            ]}
          >
            <Input.Password
              autoComplete="off"
              placeholder={t("network.proxyUrlPlaceholder")}
            />
          </Form.Item>
        )}

        {open && !isCreateMode && agentId && activeKey && (
          <ACPConnectionTest
            key={`${agentId}:${activeKey}`}
            agentId={agentId}
            runner={activeKey}
            disabled={
              !enabled || readiness !== "ready" || runnerName !== activeKey
            }
            form={form}
            flush={flush}
            formRevision={formRevision}
          />
        )}

        {!remote && (
          <>
            <div className={styles.switchRow}>
              <span>{t("acp.trusted")}</span>
              <Form.Item name="trusted" valuePropName="checked" noStyle>
                <Switch aria-label={t("acp.trusted")} />
              </Form.Item>
            </div>
            <p className={styles.trustHint}>{t("acp.trustedHelp")}</p>
          </>
        )}

        <Collapse
          ghost
          className={styles.advanced}
          expandIcon={({ isActive }) => (
            <ChevronRight
              size={16}
              style={{ transform: isActive ? "rotate(90deg)" : undefined }}
            />
          )}
          items={[
            {
              key: "advanced",
              label: t("common.advancedSettings"),
              forceRender: true,
              children: (
                <>
                  <Form.Item
                    name="envText"
                    hidden={remote}
                    label={t("acp.env")}
                    tooltip={t("acp.envHelp")}
                    rules={[
                      {
                        validator: async (_, value) => {
                          const invalidLine = findInvalidEnvLine(value);
                          if (invalidLine) {
                            throw new Error(
                              t("acp.envInvalidLine", { line: invalidLine }),
                            );
                          }
                        },
                      },
                    ]}
                  >
                    <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} />
                  </Form.Item>

                  <Form.Item
                    name="tool_parse_mode"
                    label={t("acp.toolParseMode")}
                    rules={[
                      {
                        required: true,
                        message: t("acp.toolParseModeRequired"),
                      },
                    ]}
                  >
                    <Select
                      options={TOOL_PARSE_MODE_OPTIONS.map((option) => ({
                        ...option,
                        label: t(`acp.toolParseModes.${option.value}`),
                      }))}
                    />
                  </Form.Item>

                  <Form.Item
                    name="stdio_buffer_limit_bytes"
                    label={t("acp.stdioBufferLimit")}
                    tooltip={t("acp.stdioBufferLimitHelp")}
                    rules={[
                      {
                        required: true,
                        message: t("acp.stdioBufferLimitRequired"),
                      },
                      {
                        type: "number",
                        min: 1,
                        message: t("acp.stdioBufferLimitMin"),
                      },
                    ]}
                  >
                    <InputNumber
                      style={{ width: "100%" }}
                      min={1}
                      step={1024}
                      placeholder={String(ACP_DEFAULT_STDIO_BUFFER_LIMIT_BYTES)}
                    />
                  </Form.Item>
                </>
              ),
            },
          ]}
        />
      </Form>
    </Editor>
  );
}
