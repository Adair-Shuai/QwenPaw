import { CapabilityWorkspace } from "@/components/interaction/CapabilityWorkspace";
import { Input, Empty } from "antd";
import { SharedModal } from "@/components/interaction/SharedModal";
import { Cascade } from "@/components/interaction/Cascade";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button, Form, Modal, Select } from "@agentscope-ai/design";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { PageHeader } from "@/components/PageHeader";
import {
  MCPFeatureStatus,
  type MCPReadiness,
} from "@/components/MCPFeatureStatus";
import api from "../../../api";
import { useAppMessage } from "../../../hooks/useAppMessage";
import {
  ACP_DEFAULT_STDIO_BUFFER_LIMIT_BYTES,
  type ACPAgentConfig,
  type ACPConfig,
  type ACPNodeRuntimeCandidate,
  type ACPNodeRuntimeStatus,
} from "../../../api/types";
import { useAgentStore } from "../../../stores/agentStore";
import { isDesktopTauriRuntime } from "../../../utils/openExternalLink";
import { parseErrorDetail } from "../../../utils/error";
import { ACPCard } from "./components/ACPCard";
import { ACPDrawer } from "./components/ACPDrawer";
import {
  readACPForm,
  stringifyArgs,
  stringifyEnv,
} from "./components/acpFormValues";
import styles from "../../Control/Channels/index.module.less";
import stylesACP from "./index.module.less";
import { useSettingsSearchSurface } from "@/pages/SettingsCenter/SettingsSearchRequest";

const BUILTIN_ACP_ORDER = [
  "opencode",
  "qwen_code",
  "claude_code",
  "codex",
] as const;
const OTHER_NODE_VALUE = "__other_node__";
const NODE_RUNTIME_LABEL_KEYS: Record<string, string> = {
  bundled: "acp.nodeRuntime.bundled",
  system: "acp.nodeRuntime.system",
  custom: "acp.nodeRuntime.custom",
};
const NODE_RUNTIME_REASON_KEYS: Record<string, string> = {
  node_missing: "acp.nodeRuntimeReason.nodeMissing",
  npx_missing: "acp.nodeRuntimeReason.npxMissing",
  system_node_missing: "acp.nodeRuntimeReason.systemNodeMissing",
  version_check_failed: "acp.nodeRuntimeReason.versionCheckFailed",
};

function isBuiltinACPAgent(key: string): boolean {
  return BUILTIN_ACP_ORDER.includes(key as (typeof BUILTIN_ACP_ORDER)[number]);
}

function isConfigConflict(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  return status === 409 || status === 412;
}

type FilterType = "all" | "builtin" | "custom";

function formatNodeOption(
  candidate: ACPNodeRuntimeCandidate,
  t: TFunction,
): string {
  const label = t(
    NODE_RUNTIME_LABEL_KEYS[candidate.key] || NODE_RUNTIME_LABEL_KEYS.custom,
  );
  const version = candidate.node_version ? ` (${candidate.node_version})` : "";
  const reason = formatNodeReason(candidate.reason_code, t);
  const detail = candidate.available
    ? candidate.node_path
    : [candidate.node_path, reason].filter(Boolean).join(" - ");
  return `${label}${version}${detail ? `  ${detail}` : ""}`;
}

function formatNodeReason(reasonCode: string, t: TFunction): string {
  return t(
    NODE_RUNTIME_REASON_KEYS[reasonCode] || "acp.nodeRuntimeReason.unavailable",
  );
}

function getNodeRuntimeErrorMessage(error: unknown, t: TFunction): string {
  const detail = parseNodeRuntimeErrorDetail(error);
  const reasonCode =
    typeof detail?.reason_code === "string" ? detail.reason_code : "";
  const reasonKey = NODE_RUNTIME_REASON_KEYS[reasonCode];
  return reasonKey ? t(reasonKey) : t("acp.nodeSaveFailed");
}

function parseNodeRuntimeErrorDetail(
  error: unknown,
): Record<string, unknown> | null {
  if (error instanceof Error) {
    const idx = error.message.lastIndexOf(" - ");
    if (idx !== -1) {
      try {
        const parsed = JSON.parse(error.message.slice(idx + 3)) as {
          detail?: unknown;
        };
        if (typeof parsed.detail === "object" && parsed.detail !== null) {
          return parsed.detail as Record<string, unknown>;
        }
      } catch {
        // Fall through to the shared parser below.
      }
    }
  }
  return parseErrorDetail(error);
}

function sameNodePath(left: string, right: string): boolean {
  if (!left || !right) return false;
  const normalize = (value: string) =>
    value.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
  return normalize(left) === normalize(right);
}

function getSelectedNodeValue(
  status: ACPNodeRuntimeStatus | null,
): string | undefined {
  if (!status) return undefined;
  if (status.node_path) {
    const configured = status.candidates.find(
      (candidate) =>
        sameNodePath(candidate.node_path, status.node_path) ||
        candidate.key === "custom",
    );
    return configured?.node_path || status.node_path;
  }
  return status.effective_node_path || undefined;
}

type ACPMutationOwner = {
  agentId: string;
  generation: number;
};

export interface ACPPageProps {
  /** Render inside a plugin-owned page without route breadcrumbs. */
  embedded?: boolean;
  sshProject?: {
    agentId: string;
    runner?: string;
    onReturn: (runner?: string) => void;
  };
}

function ACPPage({ embedded = false, sshProject }: ACPPageProps = {}) {
  const { t } = useTranslation();
  const { message } = useAppMessage();
  const { selectedAgent } = useAgentStore();
  const [readiness, setReadiness] = useState<MCPReadiness>("checking");
  const [agents, setAgents] = useState<Record<string, ACPAgentConfig>>({});
  const [loadedConfig, setLoadedConfig] = useState<ACPConfig | null>(null);
  const [loadedConfigOwner, setLoadedConfigOwner] = useState<string | null>(
    null,
  );
  const [pageAgent, setPageAgent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<FilterType>("all");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const surfacePrefix = useId();
  const [drawerSurface, setDrawerSurface] = useState<string>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isCreateMode, setIsCreateMode] = useState(false);
  const [nodeModalOpen, setNodeModalOpen] = useState(false);
  const searchRequest = useSettingsSearchSurface("acp", nodeModalOpen);
  const handledSearch = useRef<typeof searchRequest>(null);
  const [nodeRuntime, setNodeRuntime] = useState<ACPNodeRuntimeStatus | null>(
    null,
  );
  const [nodeRuntimeLoading, setNodeRuntimeLoading] = useState(false);
  const [nodeRuntimeSaving, setNodeRuntimeSaving] = useState(false);
  const [form] = Form.useForm<Record<string, unknown>>();
  const requestSequence = useRef(0);
  const nodeRequestSequence = useRef(0);
  // A serialized autosave may start before React commits the previous save.
  const editRevision = useRef<string>();
  const reloadAfterClose = useRef(false);

  const fetchACP = useCallback(async (requestedAgent: string) => {
    const requestId = ++requestSequence.current;
    const requestIsCurrent = () =>
      requestId === requestSequence.current &&
      useAgentStore.getState().selectedAgent === requestedAgent;
    if (!requestIsCurrent()) return;
    setLoading(true);
    setLoadError(false);
    setLoadedConfig(null);
    setLoadedConfigOwner(null);
    editRevision.current = undefined;
    reloadAfterClose.current = false;
    setPageAgent(requestedAgent);
    setAgents({});
    setNodeRuntime(null);
    setNodeRuntimeLoading(false);
    setNodeRuntimeSaving(false);
    setSaving(false);
    setDrawerOpen(false);
    setNodeModalOpen(false);
    setActiveKey(null);
    try {
      const data = await api.getACPConfig(requestedAgent);
      if (!data?.agents) throw new Error("Invalid ACP config response");
      if (!requestIsCurrent()) return;
      setLoadedConfig(data);
      setLoadedConfigOwner(requestedAgent);
      setAgents(data.agents);
    } catch (error) {
      if (!requestIsCurrent()) return;
      console.error("❌ Failed to load ACP config:", error);
      setLoadError(true);
    } finally {
      if (requestIsCurrent()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchACP(selectedAgent);
  }, [fetchACP, selectedAgent]);

  useEffect(
    () => () => {
      requestSequence.current += 1;
      nodeRequestSequence.current += 1;
    },
    [],
  );

  const ownerIsCurrent = useCallback(
    (owner: ACPMutationOwner) =>
      requestSequence.current === owner.generation &&
      loadedConfigOwner === owner.agentId &&
      useAgentStore.getState().selectedAgent === owner.agentId,
    [loadedConfigOwner],
  );

  const getWritableOwner = useCallback(() => {
    const currentAgent = useAgentStore.getState().selectedAgent;
    if (!loadedConfig || loadedConfigOwner !== currentAgent) {
      void fetchACP(currentAgent);
      return null;
    }
    return {
      agentId: currentAgent,
      generation: requestSequence.current,
    };
  }, [fetchACP, loadedConfig, loadedConfigOwner]);

  const fetchNodeRuntime = useCallback(
    async (owner: ACPMutationOwner) => {
      const requestId = ++nodeRequestSequence.current;
      const requestIsCurrent = () =>
        requestId === nodeRequestSequence.current && ownerIsCurrent(owner);
      if (!requestIsCurrent()) return;
      setNodeRuntimeLoading(true);
      try {
        const status = await api.getACPNodeRuntime(owner.agentId);
        if (requestIsCurrent()) setNodeRuntime(status);
      } catch (error) {
        if (!requestIsCurrent()) return;
        console.error("Failed to load ACP Node runtime:", error);
        message.error(t("acp.nodeLoadFailed"));
      } finally {
        if (requestIsCurrent()) setNodeRuntimeLoading(false);
      }
    },
    [message, ownerIsCurrent, t],
  );

  const orderedKeys = useMemo(() => {
    const keys = Object.keys(agents);
    return [
      ...BUILTIN_ACP_ORDER.filter((key) => keys.includes(key)),
      ...keys
        .filter((key) => !isBuiltinACPAgent(key))
        .sort((left, right) => left.localeCompare(right)),
    ];
  }, [agents]);

  const [search, setSearch] = useState("");
  const cards = useMemo(() => {
    const enabledCards: { key: string; config: ACPAgentConfig }[] = [];
    const disabledCards: { key: string; config: ACPAgentConfig }[] = [];

    orderedKeys.forEach((key) => {
      const config = agents[key];
      if (!config) return;
      if (
        search &&
        !`${key} ${config.command}`.toLowerCase().includes(search.toLowerCase())
      )
        return;

      const builtin = isBuiltinACPAgent(key);
      if (filter === "builtin" && !builtin) return;
      if (filter === "custom" && builtin) return;

      if (config.enabled) {
        enabledCards.push({ key, config });
      } else {
        disabledCards.push({ key, config });
      }
    });

    return [...enabledCards, ...disabledCards];
  }, [agents, orderedKeys, filter, search]);

  const nodeOptions = useMemo(
    () => [
      ...(nodeRuntime?.candidates || []).map((candidate) => ({
        label: formatNodeOption(candidate, t),
        value: candidate.node_path || `__missing_${candidate.key}`,
        disabled: !candidate.available,
      })),
      {
        label: t("acp.chooseOtherNode"),
        value: OTHER_NODE_VALUE,
      },
    ],
    [nodeRuntime, t],
  );

  const selectedNodeValue = useMemo(
    () => getSelectedNodeValue(nodeRuntime),
    [nodeRuntime],
  );

  const pickNodePath = useCallback(async () => {
    if (isDesktopTauriRuntime()) {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({
        multiple: false,
        directory: false,
        title: t("acp.selectNodePath"),
      });
      if (Array.isArray(selected)) return selected[0] || null;
      return selected || null;
    }

    const value = window.prompt(
      t("acp.nodePathPrompt"),
      nodeRuntime?.effective_node_path || "",
    );
    return value?.trim() || null;
  }, [nodeRuntime?.effective_node_path, t]);

  const saveNodePath = useCallback(
    async (value: string) => {
      const ownerAgent = getWritableOwner();
      if (!ownerAgent) return;
      let nodePath = value;
      if (nodePath === OTHER_NODE_VALUE) {
        const selected = await pickNodePath();
        if (!selected) return;
        nodePath = selected;
      }
      if (!ownerIsCurrent(ownerAgent)) {
        void fetchACP(useAgentStore.getState().selectedAgent);
        return;
      }

      setNodeRuntimeSaving(true);
      try {
        const status = await api.updateACPNodeRuntime(
          { node_path: nodePath },
          ownerAgent.agentId,
        );
        if (!ownerIsCurrent(ownerAgent)) return;
        setNodeRuntime(status);
        setLoadedConfig((current) =>
          current ? { ...current, node_path: status.node_path } : current,
        );
        message.success(t("acp.nodeSaved"));
      } catch (error) {
        if (!ownerIsCurrent(ownerAgent)) return;
        console.error("Failed to update ACP Node runtime:", error);
        message.error(getNodeRuntimeErrorMessage(error, t));
        void fetchNodeRuntime(ownerAgent);
      } finally {
        if (ownerIsCurrent(ownerAgent)) setNodeRuntimeSaving(false);
      }
    },
    [
      fetchACP,
      fetchNodeRuntime,
      getWritableOwner,
      message,
      ownerIsCurrent,
      pickNodePath,
      t,
    ],
  );

  const handleNodeSettingsClick = () => {
    const ownerAgent = getWritableOwner();
    if (!ownerAgent) return;
    setNodeModalOpen(true);
    void fetchNodeRuntime(ownerAgent);
  };

  useEffect(() => {
    if (
      searchRequest?.targetId !== "acp.nodePath" ||
      handledSearch.current === searchRequest ||
      !loadedConfig ||
      loadedConfigOwner !== selectedAgent
    )
      return;
    const owner = getWritableOwner();
    if (!owner) return;
    handledSearch.current = searchRequest;
    setNodeModalOpen(true);
    void fetchNodeRuntime(owner);
  }, [
    searchRequest,
    loadedConfig,
    loadedConfigOwner,
    selectedAgent,
    getWritableOwner,
    fetchNodeRuntime,
  ]);

  const handleCardClick = (key: string) => {
    if (!getWritableOwner()) return;
    editRevision.current = loadedConfig?.config_revision;
    setDrawerSurface(`${surfacePrefix}:${key}`);
    const config = agents[key];
    setIsCreateMode(false);
    setActiveKey(key);
    setDrawerOpen(true);
    form.resetFields();
    form.setFieldsValue({
      ...config,
      ssh: config?.ssh ?? undefined,
      agentKey: key,
      transport: config?.ssh ? "ssh" : "local",
      sshHost: config?.ssh?.host,
      sshCwd: config?.ssh?.cwd,
      argsText: stringifyArgs(config?.args),
      envText: stringifyEnv(config?.env),
      proxy_mode: config?.proxy_mode ?? "inherit",
      custom_proxy_url: config?.custom_proxy_url ?? "",
      stdio_buffer_limit_bytes:
        config?.stdio_buffer_limit_bytes ??
        ACP_DEFAULT_STDIO_BUFFER_LIMIT_BYTES,
    });
  };

  const handleCreateClick = () => {
    if (!getWritableOwner()) return;
    setDrawerSurface(undefined);
    setIsCreateMode(true);
    setActiveKey(null);
    setDrawerOpen(true);
    form.resetFields();
    form.setFieldsValue({
      agentKey: "",
      transport: sshProject ? "ssh" : "local",
      enabled: readiness === "ready",
      command: "",
      argsText: "",
      envText: "",
      proxy_mode: "inherit",
      custom_proxy_url: "",
      trusted: true,
      tool_parse_mode: "call_title",
      stdio_buffer_limit_bytes: ACP_DEFAULT_STDIO_BUFFER_LIMIT_BYTES,
    });
  };

  const openedProject = useRef(false);
  useEffect(() => {
    if (
      openedProject.current ||
      !sshProject ||
      sshProject.agentId !== selectedAgent ||
      readiness !== "ready" ||
      loading ||
      loadError ||
      loadedConfigOwner !== selectedAgent ||
      !getWritableOwner()
    )
      return;
    openedProject.current = true;
    if (sshProject.runner && agents[sshProject.runner]?.ssh) {
      handleCardClick(sshProject.runner);
    } else if (!sshProject.runner) {
      handleCreateClick();
    }
  });

  const handleClose = () => {
    setDrawerOpen(false);
    if (sshProject) {
      sshProject.onReturn(activeKey ?? undefined);
      return;
    }
    if (reloadAfterClose.current) {
      void fetchACP(useAgentStore.getState().selectedAgent);
    }
  };

  const handleSubmit = async (values: Record<string, unknown>) => {
    const ownerAgent = getWritableOwner();
    if (!loadedConfig || !ownerAgent) return false;
    if (!isCreateMode && (!activeKey || !agents[activeKey])) return false;
    const targetKey = String(values.agentKey || activeKey || "").trim();
    if (!targetKey) return false;
    const existingConfig: Partial<ACPAgentConfig> =
      (!isCreateMode && activeKey ? agents[activeKey] : undefined) || {};

    if ((isCreateMode || targetKey !== activeKey) && agents[targetKey]) {
      message.error(t("acp.agentKeyExists"));
      return false;
    }

    const updatedConfig: ACPAgentConfig = {
      ...existingConfig,
      ...readACPForm({ ...existingConfig, ...values }),
    };
    if (readiness !== "ready")
      updatedConfig.enabled = Boolean(existingConfig.enabled);

    setSaving(true);
    try {
      if (isCreateMode || targetKey !== activeKey) {
        const nextAgents = { ...agents };
        if (!isCreateMode && activeKey) {
          delete nextAgents[activeKey];
        }
        nextAgents[targetKey] = updatedConfig;
        const nextConfig = { ...loadedConfig, agents: nextAgents };
        const savedConfig = await api.updateACPConfig(
          nextConfig,
          ownerAgent.agentId,
        );
        if (!ownerIsCurrent(ownerAgent)) return false;
        editRevision.current =
          savedConfig?.config_revision ?? editRevision.current;
        setLoadedConfig(savedConfig || nextConfig);
      } else {
        const savedAgent = await api.updateACPAgentConfig(
          targetKey,
          updatedConfig,
          ownerAgent.agentId,
          editRevision.current,
        );
        if (!ownerIsCurrent(ownerAgent)) return false;
        editRevision.current =
          savedAgent?.config_revision ?? editRevision.current;
        setLoadedConfig((current) =>
          current
            ? {
                ...current,
                config_revision:
                  savedAgent?.config_revision ?? current.config_revision,
                agents: {
                  ...current.agents,
                  [targetKey]: updatedConfig,
                },
              }
            : current,
        );
      }
      setAgents((current) => {
        const next = { ...current };
        if (activeKey && activeKey !== targetKey) delete next[activeKey];
        next[targetKey] = updatedConfig;
        return next;
      });
      if (isCreateMode) {
        setDrawerOpen(false);
        if (updatedConfig.ssh) sshProject?.onReturn(targetKey);
        message.success(t("acp.createSuccess"));
      } else {
        setActiveKey(targetKey);
      }
    } catch (error) {
      if (!ownerIsCurrent(ownerAgent)) return false;
      if (isConfigConflict(error)) {
        reloadAfterClose.current = true;
        message.error(t("acp.check.changed"));
        return false;
      }
      // Validation responses can contain proxy URLs or environment values.
      if (!isCreateMode) throw new Error(t("acp.configFailed"));
      message.error(t("acp.configFailed"));
    } finally {
      if (ownerIsCurrent(ownerAgent)) setSaving(false);
    }
  };

  const handleDelete = (discardPendingEdits: () => void) => {
    const ownerAgent = getWritableOwner();
    if (
      !loadedConfig ||
      !ownerAgent ||
      !activeKey ||
      isBuiltinACPAgent(activeKey)
    )
      return;

    Modal.confirm({
      title: t("acp.deleteTitle", { name: activeKey }),
      content: t("acp.deleteConfirm"),
      okText: t("confirmation.deleteIntegration"),
      autoFocusButton: "cancel",
      cancelText: t("common.cancel"),
      okButtonProps: { danger: true },
      async onOk() {
        if (!ownerIsCurrent(ownerAgent)) {
          void fetchACP(useAgentStore.getState().selectedAgent);
          return;
        }
        try {
          const nextAgents = { ...agents };
          delete nextAgents[activeKey];
          const nextConfig = { ...loadedConfig, agents: nextAgents };
          const savedConfig = await api.updateACPConfig(
            nextConfig,
            ownerAgent.agentId,
          );
          if (!ownerIsCurrent(ownerAgent)) return;
          discardPendingEdits();
          setLoadedConfig(savedConfig || nextConfig);
          await fetchACP(ownerAgent.agentId);
          handleClose();
          message.success(t("acp.deleteSuccess"));
        } catch (error) {
          if (!ownerIsCurrent(ownerAgent)) return;
          if (isConfigConflict(error)) {
            reloadAfterClose.current = true;
            message.error(t("acp.check.changed"));
            return;
          }
          message.error(t("acp.deleteFailed"));
          throw new Error(t("acp.deleteFailed"));
        }
      },
    });
  };

  const FILTER_TABS: { key: FilterType; label: string }[] = [
    { key: "all", label: t("common.all", { defaultValue: "All" }) },
    { key: "builtin", label: t("acp.builtin") },
    { key: "custom", label: t("acp.custom") },
  ];

  const filterControls = (
    <div className={stylesACP.filterControls}>
      <div className={styles.filterTabs}>
        {FILTER_TABS.map(({ key, label }) => (
          <button
            key={key}
            className={`${styles.filterTab} ${
              filter === key ? styles.filterTabActive : ""
            }`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <Input
        aria-label={t("acp.search", "Search ACP agents")}
        placeholder={t("acp.search", "Search ACP agents")}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        allowClear
      />
    </div>
  );

  const waitingForCurrentAgent =
    pageAgent !== selectedAgent ||
    loading ||
    (!loadError && (!loadedConfig || loadedConfigOwner !== selectedAgent));

  const headerActions =
    !waitingForCurrentAgent && !loadError ? (
      <div className={stylesACP.headerActions}>
        {embedded && (
          <Button onClick={handleNodeSettingsClick}>
            {t("acp.nodeSettings")}
          </Button>
        )}
        <Button
          disabled={waitingForCurrentAgent || !!loadError}
          type="primary"
          onClick={handleCreateClick}
        >
          {t("acp.create")}
        </Button>
      </div>
    ) : undefined;

  return (
    <div
      className={`${styles.channelsPage} ${
        embedded ? stylesACP.embeddedPage : ""
      }`}
    >
      <MCPFeatureStatus
        agentId={selectedAgent}
        refreshKey={loadedConfig}
        onReadinessChange={setReadiness}
      />
      {sshProject && (
        <Button onClick={() => sshProject.onReturn()}>
          {t("acp.ssh.return")}
        </Button>
      )}
      {embedded ? (
        <div className={stylesACP.embeddedHeader}>
          <div className={stylesACP.embeddedHeading}>
            <div className={stylesACP.embeddedTitle}>{t("acp.title")}</div>
            <div className={stylesACP.embeddedDescription}>
              {t("acp.description")}
            </div>
          </div>
          {filterControls}
          {headerActions}
        </div>
      ) : (
        <PageHeader
          className={stylesACP.pageHeader}
          current={t("acp.title")}
          description={t("acp.description")}
        />
      )}
      <div
        data-settings-body={embedded ? undefined : true}
        className={`${styles.channelsContainer} ${
          embedded ? stylesACP.embeddedContainer : ""
        }`}
      >
        {!embedded && (
          <>
            <div className={stylesACP.sectionHeading}>
              <h2>{t("acp.clientList")}</h2>
              {headerActions}
            </div>
            {filterControls}
          </>
        )}
        {waitingForCurrentAgent ? (
          <div className={styles.loading} role="status">
            <span className={styles.loadingText}>{t("acp.loading")}</span>
          </div>
        ) : loadError ? (
          <div className={stylesACP.loadError} role="alert">
            <span>{t("acp.loadError")}</span>
            <Button type="primary" onClick={() => void fetchACP(selectedAgent)}>
              {t("common.retry")}
            </Button>
          </div>
        ) : (
          <div
            className={`${styles.channelsGrid} ${
              stylesACP.channelsGridMobile
            } ${!embedded ? stylesACP.clientList : ""}`}
            data-acp-list={embedded ? undefined : true}
          >
            {!embedded && cards.length > 0 && (
              <div className={stylesACP.columnLabels} aria-hidden="true">
                <span>{t("acp.agentKey")}</span>
                <span>{t("acp.command")}</span>
                <span>{t("common.actions")}</span>
              </div>
            )}
            {!cards.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />}
            {cards.map(({ key, config }, index) => (
              <Cascade key={key} index={index}>
                <ACPCard
                  readiness={readiness}
                  surfaceId={`${surfacePrefix}:${key}`}
                  agentKey={key}
                  config={config}
                  isBuiltin={isBuiltinACPAgent(key)}
                  onClick={() => handleCardClick(key)}
                  onToggle={async () => {
                    if (readiness !== "ready") return;
                    const ownerAgent = getWritableOwner();
                    if (!ownerAgent) return;
                    try {
                      const updated = { ...config, enabled: !config.enabled };
                      const saved = await api.updateACPAgentConfig(
                        key,
                        updated,
                        ownerAgent.agentId,
                        loadedConfig?.config_revision,
                      );
                      if (!ownerIsCurrent(ownerAgent)) return;
                      setLoadedConfig((current) =>
                        current
                          ? {
                              ...current,
                              config_revision:
                                saved?.config_revision ??
                                current.config_revision,
                              agents: { ...current.agents, [key]: updated },
                            }
                          : current,
                      );
                      setAgents((current) => ({
                        ...current,
                        [key]: updated,
                      }));
                    } catch (error) {
                      if (!ownerIsCurrent(ownerAgent)) return;
                      if (isConfigConflict(error)) {
                        message.error(t("acp.check.changed"));
                        void fetchACP(ownerAgent.agentId);
                        return;
                      }
                      message.error(t("acp.configFailed"));
                    }
                  }}
                />
              </Cascade>
            ))}
          </div>
        )}
        {!embedded && !waitingForCurrentAgent && !loadError && (
          <section className={stylesACP.runtimeSection}>
            <h2>Node.js</h2>
            <div className={stylesACP.runtimeRow}>
              <span>{t("acp.configuredNodePath")}</span>
              <code>{loadedConfig?.node_path || t("acp.autoNodePath")}</code>
              <Button onClick={handleNodeSettingsClick}>
                {t("acp.nodeSettings")}
              </Button>
            </div>
          </section>
        )}
      </div>
      <ACPDrawer
        key={selectedAgent}
        agentId={loadedConfigOwner}
        readiness={readiness}
        surfaceId={drawerSurface}
        open={drawerOpen}
        activeKey={activeKey}
        isCreateMode={isCreateMode}
        form={form}
        saving={saving}
        initialValues={activeKey ? agents[activeKey] : undefined}
        canEditKey={isCreateMode || !isBuiltinACPAgent(activeKey || "")}
        canDelete={!isCreateMode && !isBuiltinACPAgent(activeKey || "")}
        onClose={handleClose}
        onSubmit={handleSubmit}
        onDelete={handleDelete}
      />
      <SharedModal
        title={t("acp.nodeSettings")}
        open={nodeModalOpen}
        onCancel={() => setNodeModalOpen(false)}
        footer={null}
        destroyOnHidden
      >
        <div
          className={stylesACP.nodeSettings}
          data-settings-target="acp.nodePath"
        >
          <label className={stylesACP.nodeLabel}>{t("acp.nodePath")}</label>
          <Select
            value={selectedNodeValue}
            options={nodeOptions}
            loading={nodeRuntimeLoading || nodeRuntimeSaving}
            onChange={(value) => saveNodePath(String(value))}
            placeholder={t("acp.nodePath")}
            style={{ width: "100%" }}
          />
        </div>
      </SharedModal>
    </div>
  );
}

export default function ACPWorkspace(props: ACPPageProps = {}) {
  return (
    <CapabilityWorkspace enabled={!!props.embedded}>
      <ACPPage {...props} />
    </CapabilityWorkspace>
  );
}
