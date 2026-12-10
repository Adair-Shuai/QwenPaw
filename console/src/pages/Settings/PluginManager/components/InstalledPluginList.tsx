import { UGSCI_BUTTON_LOADING } from "@/components/UgsciMotion";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Badge,
  Button,
  Empty,
  Input,
  Spin,
  Table,
  Tooltip,
  Typography,
} from "antd";
import { Package, RefreshCw, Trash2, Upload } from "lucide-react";
import { useIsMobile } from "@/hooks/useIsMobile";
import { CommunityFeedback } from "@/components/CommunityFeedback";
import { PluginSource } from "./PluginSource";
import type { PluginInfo, PluginUpdateInfo } from "@/api/modules/plugin";
import { usePluginColumns } from "../hooks/usePluginColumns";
import { PluginTypeTag } from "./PluginTypeTag";
import { PluginStatusTag } from "./PluginStatusTag";
import { PluginViewToggle, type PluginViewMode } from "./PluginViewToggle";
import cardStyles from "./MarketPluginList.module.less";
import rowStyles from "./OfficialPluginList.module.less";
import toolbarStyles from "./PluginListToolbar.module.less";
import pageStyles from "../index.module.less";

const { Text } = Typography;

interface InstalledPluginListProps {
  plugins?: PluginInfo[];
  initialSearch?: string;
  enablingId: string | null;
  onEnable: (plugin: PluginInfo) => void;
  onRepair: (plugin: PluginInfo) => void;
  onDisable: (plugin: PluginInfo) => void;
  loading: boolean;
  uninstallingId: string | null;
  onRefresh: () => void;
  onUninstall: (plugin: PluginInfo) => void;
  updates: ReadonlyMap<string, PluginUpdateInfo>;
  updatesLoading: boolean;
  updatingId: string | null;
  updatingAll: boolean;
  queuedIds?: ReadonlySet<string>;
  onUpdate: (plugin: PluginInfo) => void;
  onUpdateAll: () => void;
}

export function InstalledPluginList({
  plugins = [],
  initialSearch = "",
  enablingId,
  onEnable,
  onRepair,
  onDisable,
  loading,
  uninstallingId,
  onRefresh,
  onUninstall,
  updates,
  updatesLoading,
  updatingId,
  updatingAll,
  queuedIds,
  onUpdate,
  onUpdateAll,
}: InstalledPluginListProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState(initialSearch);
  const [viewMode, setViewMode] = useState<PluginViewMode>("card");
  const isMobile = useIsMobile();
  const refreshing = loading || updatesLoading;
  const refreshHint = t(
    updatesLoading
      ? "pluginManager.checkingUpdates"
      : "pluginManager.catalogRefresh",
  );

  const renderActivation = (plugin: PluginInfo) =>
    !plugin.enabled || !plugin.loaded || plugin.status === "failed" ? (
      <Button
        loading={enablingId === plugin.id}
        disabled={enablingId !== null && enablingId !== plugin.id}
        onClick={() =>
          plugin.status === "failed" ? onRepair(plugin) : onEnable(plugin)
        }
      >
        {t(
          plugin.status === "failed" ? "pluginManager.repair" : "common.enable",
        )}
      </Button>
    ) : (
      <Button
        loading={enablingId === plugin.id}
        disabled={enablingId !== null && enablingId !== plugin.id}
        onClick={() => onDisable(plugin)}
      >
        {t("common.disable")}
      </Button>
    );
  const columns = usePluginColumns({
    uninstallingId,
    onUninstall,
    renderActivation,
  });

  const filteredPlugins = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase();
    return plugins.filter(
      (plugin) =>
        !keyword ||
        plugin.name.toLocaleLowerCase().includes(keyword) ||
        plugin.id.toLocaleLowerCase().includes(keyword),
    );
  }, [plugins, search]);

  const renderUpdateAction = (plugin: PluginInfo) => {
    if (queuedIds?.has(plugin.id)) {
      return <Text type="secondary">{t("appCenter.updateQueued")}</Text>;
    }
    const update = updates.get(plugin.id);
    if (!update) return null;
    return (
      <Button
        type="primary"
        icon={<Upload size={14} />}
        loading={updatingId === plugin.id ? UGSCI_BUTTON_LOADING : false}
        disabled={
          updatingAll || (updatingId !== null && updatingId !== plugin.id)
        }
        onClick={() => onUpdate(plugin)}
      >
        {t(
          plugin.pending_update?.version === update.version
            ? "pluginManager.confirmDependencyUpdate"
            : "pluginManager.update",
        )}
      </Button>
    );
  };

  return (
    <div>
      <div className={toolbarStyles.controlRow}>
        <Input
          className={toolbarStyles.search}
          placeholder={t("pluginManager.filterByName")}
          allowClear
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className={toolbarStyles.controlActions}>
          {updates.size > 0 && (
            <Button
              type="default"
              icon={<Upload size={14} />}
              loading={updatingAll ? UGSCI_BUTTON_LOADING : false}
              disabled={updatesLoading || updatingId !== null}
              onClick={onUpdateAll}
            >
              {t("pluginManager.updateAll")}
              <Badge count={updates.size} style={{ marginLeft: 6 }} />
            </Button>
          )}
          <Tooltip title={refreshHint}>
            <span className={toolbarStyles.refreshControl}>
              <Button
                type="default"
                className={toolbarStyles.iconButton}
                icon={
                  <RefreshCw
                    size={14}
                    className={
                      refreshing ? toolbarStyles.refreshing : undefined
                    }
                  />
                }
                onClick={onRefresh}
                disabled={loading}
                aria-label={t("pluginManager.catalogRefresh")}
                aria-busy={refreshing}
                aria-description={updatesLoading ? refreshHint : undefined}
              />
            </span>
          </Tooltip>
          {!isMobile && (
            <PluginViewToggle value={viewMode} onChange={setViewMode} />
          )}
        </div>
      </div>

      <Spin spinning={loading}>
        {!loading && filteredPlugins.length === 0 ? (
          <Empty
            image={<Package size={48} strokeWidth={1} />}
            description={
              plugins.length === 0
                ? t("pluginManager.noPlugins")
                : t("pluginManager.noMatchingPlugins")
            }
            style={{ marginTop: 24 }}
          />
        ) : isMobile || viewMode === "card" ? (
          <div className={cardStyles.cardGrid}>
            {filteredPlugins.map((plugin) => (
              <article
                className={cardStyles.pluginCard}
                key={plugin.id}
                aria-label={plugin.name}
              >
                <div className={cardStyles.cardTopRow}>
                  <div className={cardStyles.cardIcon}>
                    <Package size={18} />
                  </div>
                  <div className={cardStyles.cardTopActions}>
                    <CommunityFeedback
                      origin={plugin.installation_origin}
                      installedPluginId={plugin.id}
                      installedVersion={plugin.version}
                      resourceName={plugin.name}
                      variant="inline"
                    />
                    <PluginStatusTag plugin={plugin} style={{ margin: 0 }} />
                  </div>
                </div>
                <div className={cardStyles.cardTitleRow}>
                  <Text
                    strong
                    ellipsis={{ tooltip: plugin.name }}
                    className={cardStyles.cardTitle}
                  >
                    {plugin.name}
                  </Text>
                  <PluginTypeTag type={plugin.plugin_type ?? "general"} />
                </div>
                <div className={cardStyles.cardDescription}>
                  {plugin.description || t("market.noDescription")}
                </div>
                <div className={cardStyles.cardFooter}>
                  <span className={cardStyles.cardMetadata}>
                    v{plugin.version}
                    {plugin.author ? ` · ${plugin.author}` : ""}
                  </span>
                </div>
                <PluginSource plugin={plugin} />
                <div className={cardStyles.cardActions}>
                  {renderActivation(plugin)}
                  {renderUpdateAction(plugin)}
                  <Button
                    danger
                    icon={<Trash2 size={14} />}
                    loading={
                      uninstallingId === plugin.id
                        ? UGSCI_BUTTON_LOADING
                        : false
                    }
                    disabled={
                      uninstallingId !== null && uninstallingId !== plugin.id
                    }
                    onClick={() => onUninstall(plugin)}
                  >
                    {t("pluginManager.uninstall")}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <>
            <div className={pageStyles.desktopTableList}>
              <Table
                dataSource={filteredPlugins}
                columns={columns}
                rowKey="id"
                pagination={false}
                className={pageStyles.table}
              />
            </div>
            <div
              className={`${rowStyles.catalogList} ${pageStyles.mobileTableList}`}
            >
              {filteredPlugins.map((plugin) => (
                <div className={rowStyles.catalogRow} key={plugin.id}>
                  <div className={rowStyles.catalogIcon}>
                    <Package size={18} />
                  </div>
                  <div className={rowStyles.catalogInfo}>
                    <div className={rowStyles.catalogNameRow}>
                      <CommunityFeedback
                        origin={plugin.installation_origin}
                        installedPluginId={plugin.id}
                        installedVersion={plugin.version}
                        resourceName={plugin.name}
                        variant="inline"
                      />
                      <Text strong>{plugin.name}</Text>
                      <PluginTypeTag type={plugin.plugin_type ?? "general"} />
                      <PluginStatusTag plugin={plugin} style={{ margin: 0 }} />
                    </div>
                    {plugin.description && (
                      <div className={rowStyles.catalogDescription}>
                        {plugin.description}
                      </div>
                    )}
                    <div className={rowStyles.catalogMeta}>
                      v{plugin.version}
                      {plugin.author ? ` · ${plugin.author}` : ""}
                    </div>
                    <PluginSource plugin={plugin} />
                  </div>
                  <div className={rowStyles.catalogActions}>
                    {renderActivation(plugin)}
                    {renderUpdateAction(plugin)}
                    <Button
                      danger
                      icon={<Trash2 size={14} />}
                      loading={
                        uninstallingId === plugin.id
                          ? UGSCI_BUTTON_LOADING
                          : false
                      }
                      disabled={
                        uninstallingId !== null && uninstallingId !== plugin.id
                      }
                      onClick={() => onUninstall(plugin)}
                    >
                      {t("pluginManager.uninstall")}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Spin>
    </div>
  );
}
