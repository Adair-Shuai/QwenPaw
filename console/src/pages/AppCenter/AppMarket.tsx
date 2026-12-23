import { cleanAppDescription, localizedAppDescription } from "./appDescription";
import { UgsciAppIcon, ugsciAppIconUrls } from "@/components/UgsciAppIcon";
import { UGSCI_BUTTON_LOADING } from "@/components/UgsciMotion";
/**
 * AppMarket.tsx — App market view for the App Center.
 *
 * Reuses the existing plugin-market proxy (`/plugins/market/search`) and the
 * `installPlugin` flow, filtered to UI extensions (category "app") so the
 * market surfaces installable PawApps.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Spin,
  Typography,
} from "antd";
import {
  AppWindow,
  BadgeCheck,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { useAppMessage } from "@/hooks/useAppMessage";
import { openExternalLink } from "@/utils/openExternalLink";
import {
  buildMarketDownloadUrl,
  fetchMarketPlugins,
  type MarketPluginEntry,
} from "@/api/modules/pluginMarket";
import {
  fetchQwenPawPluginCatalog,
  fetchUGSciPluginCatalog,
  installPlugin,
  replaceInstalledPlugin,
  setPluginEnabled,
  repairPluginDependencies,
  upgradeInstalledUGSciPlugin,
  type OfficialPluginCatalogEntry,
} from "@/api/modules/plugin";
import { runPluginInstall } from "../Settings/PluginManager/dependencyUpgrade";
import { rootApi } from "@/api/modules/root";
import { isMarketPluginCompatible } from "@/utils/pluginCompatibility";
import { getMarketAppState } from "@/utils/marketAppState";
import { subscribeToPluginChanges } from "@/utils/pluginChangeEvents";
import {
  marketPluginMatches,
  type InstalledPluginIdentity,
} from "@/utils/marketPluginIdentity";
import { CommunityFeedback } from "@/components/CommunityFeedback";
import { pluginMarketResource } from "@/utils/communityResources";
import styles from "./index.module.less";
import { InteractiveCard } from "@/components/interaction/InteractiveCard";
import { SettingsDrawer } from "@/components/interaction/SettingsDrawer";

const { Paragraph } = Typography;

const APP_CATEGORY = "app";
const MARKET_PAGE_SIZE = 20;
const QWENPAW_APP_PRIORITY = ["qwenpaw-creator", "agent-kanban"];
const UGSCI_APP_PRIORITY = ["uideas", "ulit"];

type AppMarketFilter = "all" | "featured" | "trending";
type AppCatalogChannel = "qwenpaw" | "official" | "ugsci" | "community";

interface AppCatalogEntry extends MarketPluginEntry {
  plugin_id?: string;
  install_url?: string;
  sha256?: string;
  size?: string;
  upgrade_available?: boolean;
  catalog_channel?: "qwenpaw" | "ugsci";
}

function toAppCatalogEntry(
  entry: OfficialPluginCatalogEntry,
  channel: "qwenpaw" | "ugsci",
): AppCatalogEntry {
  const descriptions = Object.fromEntries(
    Object.entries(entry.description_i18n || {}).filter(
      ([, value]) => value?.trim(),
    ),
  );
  if (
    !Object.keys(descriptions).some((key) => /^en(?:-|$)/i.test(key)) &&
    entry.description
  )
    descriptions.en = entry.description;
  return {
    id: entry.id,
    plugin_id: entry.plugin_id,
    display_name: entry.name,
    developer: entry.author,
    owner: entry.author,
    version: entry.version,
    logo_url: null,
    downloads: 0,
    view_count: 0,
    details_url: null,
    locales: Object.fromEntries(
      Object.entries(descriptions).map(([locale, description]) => [
        locale,
        { description, category: "app" },
      ]),
    ),
    installed: entry.installed,
    installed_version: entry.installed_version,
    upgrade_available: entry.upgrade_available,
    install_url: entry.install_url,
    sha256: entry.sha256,
    size: entry.size,
    catalog_channel: channel,
    is_featured: true,
  };
}

function catalogPriority(
  entry: AppCatalogEntry,
  channel: "qwenpaw" | "ugsci",
): number {
  const priorities =
    channel === "ugsci" ? UGSCI_APP_PRIORITY : QWENPAW_APP_PRIORITY;
  const index = priorities.indexOf(entry.plugin_id || entry.id);
  return index === -1 ? priorities.length : index;
}

function LoadMoreSentinel({ onVisible }: { onVisible: () => void }) {
  const { t } = useTranslation();
  const nodeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = nodeRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onVisible();
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [onVisible]);

  return (
    <div ref={nodeRef} className={styles.sentinel}>
      {t("common.loading", "加载中...")}
    </div>
  );
}

// Curated featured apps use pinned artwork because the market API may not
// provide an icon for them.
const FEATURED_APP_ICONS: Record<string, string> = {
  "@agentscope/qwenpaw-creator": `${import.meta.env.BASE_URL}creator-logo.png`,
  "qwenpaw-creator": `${import.meta.env.BASE_URL}creator-logo.png`,
};
// Emoji icons from the plugins' own plugin.json (the market API carries no
// icon field), so uninstalled cards match what the installed view shows.
const FEATURED_APP_EMOJIS: Record<string, string> = {
  "@zhijianma/agent-kanban": "📋",
  "agent-kanban": "📋",
  uideas: "💡",
  ulit: "📚",
};
// The upstream market entry ships the same English text under every locale
// key, so curated apps carry their real translations here (keyed by language
// prefix). Falls back to the upstream locales for everything else.
const FEATURED_APP_DESCRIPTIONS: Record<string, Record<string, string>> = {
  "@agentscope/qwenpaw-creator": {
    zh: "Agentic 视频创作平台。从一句创意生成短剧，或将已有素材剪成成片：编剧、导演、视觉、动效、剪辑等 Agent 协同完成策划、生成、剪辑与合成；项目中所见皆可选中交给 Agent 精准修改，每个关键决定都由你确认。",
    en: "An agentic video creation platform. Start from an idea or existing footage: an Agent team of screenwriting, directing, visual, motion, and editing Specialists handles planning, generation, editing, and composition; select anything in the project and hand it to the Agent for a precise change, with every key decision staying in your hands.",
  },
  "@zhijianma/agent-kanban": {
    zh: "一个看板应用：创建任务并分配给智能体，由指定智能体自动执行，并实时查看其输出流。",
    en: "A Kanban board to create issues, assign them to agents, auto-run them via the assigned agent, and watch their output stream in real time.",
  },
};

function pickDescription(entry: MarketPluginEntry, language: string): string {
  return cleanAppDescription(
    localizedDescription(entry, language),
    entry.display_name,
  );
}

function localizedDescription(
  entry: MarketPluginEntry,
  language: string,
): string {
  const curated = FEATURED_APP_DESCRIPTIONS[entry.id];
  if (curated) {
    const prefix = language.split("-")[0].toLowerCase();
    if (curated[prefix]) return curated[prefix];
    if (curated.en) return curated.en;
  }
  const descriptions = Object.fromEntries(
    Object.entries(entry.locales ?? {}).map(([key, locale]) => [
      key,
      locale?.description,
    ]),
  );
  return (
    localizedAppDescription(descriptions, language) ||
    localizedAppDescription(descriptions, "en") ||
    Object.values(descriptions).find((value) => value?.trim()) ||
    ""
  );
}

export interface AppMarketInstallResult {
  id: string;
  version: string;
  loaded?: boolean;
  status?: string;
  method?: "installed" | "replaced" | "queued";
}

interface AppMarketProps {
  onInstalled: (result?: AppMarketInstallResult) => void | Promise<void>;
  installedAppVersions?: ReadonlyMap<string, string>;
  installedApps?: readonly (InstalledPluginIdentity & {
    status?: string;
    loaded?: boolean;
    enabled?: boolean;
    diagnostics?: string[];
  })[];
  channel?: AppCatalogChannel;
}

const EMPTY_INSTALLED_APP_VERSIONS: ReadonlyMap<string, string> = new Map();

export function AppMarket({
  onInstalled,
  installedAppVersions = EMPTY_INSTALLED_APP_VERSIONS,
  installedApps = [],
  channel = "community",
}: AppMarketProps) {
  const { t, i18n } = useTranslation();
  const { message } = useAppMessage();
  const tRef = useRef(t);
  tRef.current = t;

  const [failedInstalls, setFailedInstalls] = useState<
    Record<string, { id: string; reason: string }>
  >({});
  const surfacePrefix = useId();
  const [previewEntry, setPreview] = useState<AppCatalogEntry | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [plugins, setPlugins] = useState<AppCatalogEntry[]>([]);
  const [filter, setFilter] = useState<AppMarketFilter>("all");
  const [refreshKey, setRefreshKey] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [pageNumber, setPageNumber] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [autoLoadBlocked, setAutoLoadBlocked] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [queuedUpdates, setQueuedUpdates] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [qwenpawVersion, setQwenpawVersion] = useState<string | null>(null);
  const [versionChecked, setVersionChecked] = useState(false);
  const installingIdRef = useRef<string | null>(null);
  const loadingMoreRef = useRef(false);
  const loadMoreControllerRef = useRef<AbortController | null>(null);
  // The drawer must share the refreshed card state, rather than retain a snapshot.
  const preview =
    plugins.find((entry) => entry.id === previewEntry?.id) ?? previewEntry;

  useEffect(
    () =>
      subscribeToPluginChanges(() => {
        // This surface refreshes its own mutations once their result is known.
        if (installingIdRef.current === null) setRefreshKey((key) => key + 1);
      }),
    [],
  );

  const load = useCallback(
    async (
      nextPage: number,
      keyword: string,
      selectedFilter: AppMarketFilter,
      signal: AbortSignal,
      append: boolean,
    ) => {
      if (append) {
        loadingMoreRef.current = true;
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        if (channel === "qwenpaw" || channel === "ugsci") {
          const catalog =
            channel === "ugsci"
              ? await fetchUGSciPluginCatalog()
              : await fetchQwenPawPluginCatalog();
          if (signal.aborted) return;
          const keywordLower = keyword.toLowerCase();
          const entries = (catalog.plugins ?? [])
            .filter((entry) => entry.kind.toLowerCase() === "apps")
            .filter(
              (entry) =>
                !keywordLower ||
                `${entry.name} ${entry.description}`
                  .toLowerCase()
                  .includes(keywordLower),
            )
            .map((entry) =>
              toAppCatalogEntry(
                entry,
                channel === "ugsci" ? "ugsci" : "qwenpaw",
              ),
            )
            .sort(
              (left, right) =>
                catalogPriority(left, channel) -
                  catalogPriority(right, channel) ||
                left.display_name.localeCompare(right.display_name),
            );
          setPlugins(entries);
          setPageNumber(1);
          setTotal(entries.length);
          return;
        }
        const requestFilter =
          channel === "official" || selectedFilter === "featured"
            ? { is_featured: true as const }
            : selectedFilter === "trending"
            ? { is_trending: true as const }
            : {};
        const data = await fetchMarketPlugins(
          {
            page_number: nextPage,
            page_size: MARKET_PAGE_SIZE,
            search: keyword || undefined,
            category: APP_CATEGORY,
            ...requestFilter,
          },
          { signal },
        );

        if (signal.aborted) return;
        const pageEntries = data.plugins ?? [];
        setPlugins((current) =>
          append ? [...current, ...pageEntries] : pageEntries,
        );
        setPageNumber(nextPage);
        setTotal(data.total);
        if (append) setAutoLoadBlocked(false);
      } catch (err) {
        if (
          signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        setError(
          tRef.current(
            "pluginManager.marketUnavailable",
            "App market is currently unavailable.",
          ),
        );
        if (!append) {
          setPlugins([]);
          setPageNumber(1);
          setTotal(0);
        } else {
          setAutoLoadBlocked(true);
        }
      } finally {
        if (!signal.aborted) {
          if (append) {
            loadingMoreRef.current = false;
            setLoadingMore(false);
          } else {
            setLoading(false);
          }
        }
      }
    },
    [channel],
  );

  useEffect(() => {
    loadMoreControllerRef.current?.abort();
    loadingMoreRef.current = false;
    setLoadingMore(false);
    setAutoLoadBlocked(false);
    const controller = new AbortController();
    void load(1, search, filter, controller.signal, false);
    return () => controller.abort();
  }, [filter, refreshKey, search, load]);

  useEffect(
    () => () => {
      loadMoreControllerRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    void rootApi
      .getVersion(controller.signal)
      .then(({ version }) => setQwenpawVersion(version))
      .catch((err) => {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          setQwenpawVersion(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setVersionChecked(true);
      });
    return () => controller.abort();
  }, []);

  const handleInstall = useCallback(
    async (entry: AppCatalogEntry) => {
      if (installingIdRef.current !== null) return;
      installingIdRef.current = entry.id;
      setInstallingId(entry.id);

      // Show loading message
      const loadingKey = `install-${entry.id}`;
      message.loading({
        content: `${tRef.current("appCenter.installing", "正在安装")}: ${
          entry.display_name
        }...`,
        key: loadingKey,
        duration: 0,
      });

      const reportFailure = (result: {
        id: string;
        loaded?: boolean;
        enabled?: boolean;
        status?: string;
        diagnostics?: string[];
        message?: string;
      }) => {
        const enabled =
          result.enabled ??
          installedApps.find((app) => app.id === result.id)?.enabled;
        if (
          result.status !== "failed" &&
          (result.loaded !== false || enabled === false)
        ) {
          setFailedInstalls((current) => {
            if (!current[entry.id]) return current;
            const next = { ...current };
            delete next[entry.id];
            return next;
          });
          return false;
        }
        const reason =
          result.diagnostics?.join("\n") ||
          result.message ||
          result.status ||
          result.id;
        setFailedInstalls((current) => ({
          ...current,
          [entry.id]: { id: result.id, reason },
        }));
        message.warning({
          key: loadingKey,
          content: tRef.current("workspaceFix.appFailed", { reason }),
        });
        return true;
      };
      try {
        const resumed = await runPluginInstall(async () => {
          if (
            entry.installed &&
            entry.catalog_channel === "ugsci" &&
            entry.plugin_id
          ) {
            const upgrade = await upgradeInstalledUGSciPlugin({
              plugin_id: entry.plugin_id,
              version: entry.version,
              install_url: entry.install_url,
              sha256: entry.sha256,
              upgrade_available: entry.upgrade_available,
            });
            if (upgrade.method === "queued") {
              setQueuedUpdates((current) => new Set([...current, entry.id]));
              message.success({
                content: tRef.current("pluginManager.ugsciUpgradeQueued"),
                key: loadingKey,
              });
            } else if (upgrade.method === "replaced") {
              setRefreshKey((key) => key + 1);
              if (
                upgrade.restart_required ||
                !reportFailure({ ...upgrade, id: entry.plugin_id })
              )
                message.success({
                  content: upgrade.restart_required
                    ? tRef.current("pluginManager.updateRestartRequired")
                    : tRef.current("pluginManager.externalUpgradeReady", {
                        version: upgrade.version,
                      }),
                  key: loadingKey,
                });
              await onInstalled({
                id: entry.plugin_id,
                version: upgrade.version,
                loaded: upgrade.loaded,
                status: upgrade.status,
                method: "replaced",
              });
            } else if (upgrade.method === "core-update-required") {
              message.warning({
                content: tRef.current("pluginManager.coreUpdateRequired"),
                key: loadingKey,
              });
            } else {
              message.info({
                content: tRef.current("pluginManager.catalogLatest"),
                key: loadingKey,
              });
            }
            return;
          }
          if (
            entry.installed &&
            entry.catalog_channel === "qwenpaw" &&
            entry.plugin_id
          ) {
            if (!entry.upgrade_available || !entry.install_url) {
              message.info({
                content: tRef.current("pluginManager.catalogLatest"),
                key: loadingKey,
              });
              return;
            }
            const replacement = await replaceInstalledPlugin({
              source: entry.install_url,
              pluginId: entry.plugin_id,
              version: entry.version,
              sha256: entry.sha256,
              deferIfNeeded: true,
            });
            setRefreshKey((key) => key + 1);
            if (replacement.queued)
              setQueuedUpdates((current) => new Set([...current, entry.id]));
            await onInstalled({
              ...replacement,
              method: replacement.queued ? "queued" : "replaced",
            });
            if (
              replacement.queued ||
              replacement.restart_required ||
              !reportFailure({ ...replacement, id: entry.plugin_id })
            )
              message.success({
                content: replacement.queued
                  ? tRef.current("pluginManager.ugsciUpgradeQueued")
                  : replacement.restart_required
                  ? tRef.current("pluginManager.updateRestartRequired")
                  : tRef.current("pluginManager.externalUpgradeReady", {
                      version: replacement.version,
                    }),
                key: loadingKey,
              });
            return;
          }
          const result = await installPlugin(
            entry.install_url || buildMarketDownloadUrl(entry),
          );
          setRefreshKey((key) => key + 1);
          if (!reportFailure(result))
            message.success({
              key: loadingKey,
              content: `${tRef.current("appCenter.installSuccess")}: ${
                result.name
              }`,
            });
          await onInstalled(result);
        }, tRef.current);
        if (resumed) {
          setRefreshKey((key) => key + 1);
          await onInstalled({
            ...resumed,
            method: entry.installed ? "replaced" : "installed",
          });
          if (!reportFailure(resumed))
            message.success({
              content: `${tRef.current("appCenter.installSuccess")}: ${
                resumed.name
              }`,
              key: loadingKey,
            });
        } else if (resumed === null) {
          message.destroy(loadingKey);
        }
      } catch (err) {
        message.error({
          content:
            err instanceof Error
              ? err.message
              : tRef.current("appCenter.installFailed", "安装失败"),
          key: loadingKey,
        });
      } finally {
        installingIdRef.current = null;
        setInstallingId(null);
      }
    },
    [installedApps, message, onInstalled],
  );

  const requestInstall = useCallback(
    (entry: AppCatalogEntry) => {
      if (installingIdRef.current !== null) return;
      if (isMarketPluginCompatible(entry, qwenpawVersion)) {
        void handleInstall(entry);
        return;
      }

      Modal.confirm({
        title: tRef.current(
          "pluginManager.compatWarningTitle",
          "Compatibility Warning",
        ),
        content: tRef.current("pluginManager.compatWarningContent", {
          defaultValue:
            "This plugin is labeled for QwenPaw {{labels}}. Your QwenPaw version is {{version}}. Installing it may cause errors. Are you sure you want to continue?",
          labels: entry.qwenpaw_compat_labels?.join(", ") ?? "unknown",
          version: qwenpawVersion ?? "unknown",
        }),
        okText: tRef.current(
          "pluginManager.compatWarningConfirm",
          "Install anyway",
        ),
        cancelText: tRef.current("common.cancel", "Cancel"),
        onOk: () => handleInstall(entry),
      });
    },
    [handleInstall, qwenpawVersion],
  );

  const loadNextPage = useCallback(() => {
    if (loading || loadingMoreRef.current || plugins.length >= total) return;
    loadingMoreRef.current = true;
    const controller = new AbortController();
    loadMoreControllerRef.current = controller;
    void load(pageNumber + 1, search, filter, controller.signal, true).finally(
      () => {
        if (loadMoreControllerRef.current === controller) {
          loadMoreControllerRef.current = null;
        }
      },
    );
  }, [filter, load, loading, pageNumber, plugins.length, search, total]);

  const handleAutoLoadMore = useCallback(() => {
    if (autoLoadBlocked) return;
    loadNextPage();
  }, [autoLoadBlocked, loadNextPage]);

  const handleRetryLoadMore = useCallback(() => {
    setAutoLoadBlocked(false);
    loadNextPage();
  }, [loadNextPage]);

  const lang = i18n.language;

  const isOfficial =
    channel === "qwenpaw" || channel === "official" || channel === "ugsci";
  const usesSignedCatalog = channel === "qwenpaw" || channel === "ugsci";
  const searchLabel =
    channel === "ugsci"
      ? t("appCenter.searchUGSci", "搜索 UGSci 应用...")
      : isOfficial
      ? t("appCenter.searchOfficial", "Search official apps...")
      : t("appCenter.searchMarket", "Search app market...");
  const hasMore = plugins.length < total;
  const searchControl = (
    <Input
      prefix={<Search size={14} />}
      placeholder={searchLabel}
      aria-label={searchLabel}
      value={searchInput}
      onChange={(event) => {
        setSearchInput(event.target.value);
        if (!event.target.value) setSearch("");
      }}
      onPressEnter={() => setSearch(searchInput)}
      className={styles.searchInput}
      allowClear
    />
  );

  const installButton = (entry: AppCatalogEntry) => {
    const catalogState = getMarketAppState(
      entry,
      installedAppVersions,
      isOfficial ? "official" : "app",
      installedApps,
    );
    const state = usesSignedCatalog
      ? entry.installed
        ? entry.upgrade_available
          ? "update"
          : "installed"
        : "available"
      : entry.installed === true
      ? "installed"
      : catalogState;
    const installed = installedApps.find((app) =>
      entry.plugin_id
        ? app.id === entry.plugin_id
        : marketPluginMatches(app, entry),
    );
    const failure =
      failedInstalls[entry.id] ||
      (installed &&
      (installed.status === "failed" ||
        (installed.enabled === true && installed.loaded === false))
        ? {
            id: installed.id,
            reason:
              installed.diagnostics?.join("\n") ||
              installed.status ||
              installed.id,
          }
        : undefined);
    if (failure) {
      const recover = async (repair: boolean) => {
        if (installingIdRef.current !== null) return;
        installingIdRef.current = entry.id;
        setInstallingId(entry.id);
        try {
          const result = repair
            ? await runPluginInstall(
                () => repairPluginDependencies(failure.id),
                t,
              )
            : await setPluginEnabled(failure.id, true, { retryOnly: true });
          if (!result) return;
          if (
            result.status === "failed" ||
            (result.enabled !== false &&
              ("loaded" in result
                ? !result.loaded
                : result.status !== "active"))
          ) {
            throw new Error(
              result.diagnostics?.join("\n") ||
                result.status ||
                t("pluginManager.repairFailed"),
            );
          }
          await onInstalled({
            id: failure.id,
            version: entry.version,
            loaded:
              "loaded" in result ? result.loaded : result.status === "active",
            status: result.status,
          });
          setFailedInstalls((current) => {
            const next = { ...current };
            delete next[entry.id];
            return next;
          });
          setRefreshKey((key) => key + 1);
          message.success(t("appCenter.installSuccess"));
        } catch (error) {
          setFailedInstalls((current) => ({
            ...current,
            [entry.id]: { ...failure, reason: String(error) },
          }));
        } finally {
          installingIdRef.current = null;
          setInstallingId(null);
        }
      };
      return (
        <div role="alert">
          <p>{t("workspaceFix.appFailed", { reason: failure.reason })}</p>
          {state === "update" && (
            <Button
              disabled={
                !versionChecked ||
                installingId !== null ||
                queuedUpdates.has(entry.id)
              }
              onClick={() => requestInstall(entry)}
            >
              {t("appCenter.update")}
            </Button>
          )}
          {installed?.enabled !== false && (
            <Button
              disabled={installingId !== null}
              onClick={() => void recover(false)}
            >
              {t("workspaceFix.retryLoad")}
            </Button>
          )}
          <Button
            disabled={installingId !== null}
            onClick={() => void recover(true)}
          >
            {t("pluginManager.repair")}
          </Button>
        </div>
      );
    }
    const isInstalled = state === "installed";
    const canUpdate = state === "update";
    const isQueued = !isInstalled && queuedUpdates.has(entry.id);
    return (
      <Button
        type={isInstalled ? "default" : "primary"}
        icon={
          isInstalled ? (
            <BadgeCheck size={14} />
          ) : canUpdate ? (
            <RefreshCw size={14} />
          ) : (
            <Download size={14} />
          )
        }
        loading={
          !isInstalled && !isQueued && installingId === entry.id
            ? UGSCI_BUTTON_LOADING
            : false
        }
        disabled={
          isInstalled ||
          isQueued ||
          !versionChecked ||
          (installingId !== null && installingId !== entry.id)
        }
        onClick={() => requestInstall(entry)}
      >
        {isQueued
          ? t("appCenter.updateQueued", "等待重启更新")
          : isInstalled
          ? t("appCenter.installedStatus", "Installed")
          : canUpdate
          ? t("appCenter.update", "Update")
          : installingId === entry.id
          ? t("appCenter.installing", "安装中...")
          : t("appCenter.install", "安装")}
      </Button>
    );
  };

  return (
    <div>
      {isOfficial ? (
        <div className={styles.toolbar}>{searchControl}</div>
      ) : (
        <div className={styles.marketFilterBar}>
          {searchControl}
          <div
            className={styles.marketFilterOptions}
            role="group"
            aria-label={t("appCenter.marketFilters", "应用市场筛选")}
          >
            {(
              [
                ["all", t("appCenter.filterAll", "全部")],
                ["featured", t("appCenter.featured", "精选")],
                ["trending", t("appCenter.trending", "热门")],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`${styles.marketFilter} ${
                  filter === value ? styles.marketFilterActive : ""
                }`}
                aria-pressed={filter === value}
                disabled={loading || loadingMore}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className={styles.marketFilterActions}>
            <Button
              type="default"
              className={styles.refreshBtn}
              icon={<RefreshCw size={14} />}
              onClick={() => setRefreshKey((current) => current + 1)}
              disabled={loading || loadingMore}
              aria-label={t("common.refresh", "Refresh")}
              title={t("common.refresh", "Refresh")}
            />
          </div>
        </div>
      )}

      {error && (
        <Alert
          type="warning"
          showIcon
          message={error}
          style={{ marginBottom: 16 }}
        />
      )}

      <Spin spinning={loading}>
        {!loading && plugins.length === 0 && !error ? (
          <Empty
            image={<AppWindow size={44} strokeWidth={1} />}
            description={
              isOfficial
                ? channel === "ugsci"
                  ? t("appCenter.ugsciAppsEmpty", "暂无 UGSci 应用")
                  : t("appCenter.officialAppsEmpty", "No official apps found")
                : t("appCenter.marketEmpty", "No apps found")
            }
            className={styles.stateBlock}
          />
        ) : (
          <>
            <div className={usesSignedCatalog ? styles.gridLarge : styles.grid}>
              {plugins.map((entry) => {
                const iconSrc =
                  entry.logo_url ||
                  FEATURED_APP_ICONS[entry.id] ||
                  FEATURED_APP_ICONS[entry.plugin_id || ""];
                return (
                  <InteractiveCard
                    key={entry.id}
                    tilt={2}
                    layoutId={`${surfacePrefix}:${entry.id}`}
                    style={{ borderRadius: 20, height: "100%" }}
                  >
                    <Card
                      data-themed-card="true"
                      className={
                        usesSignedCatalog
                          ? `${styles.appCard} ${styles.appCardLarge}`
                          : styles.appCard
                      }
                    >
                      <div className={styles.cardTopRow}>
                        <div className={styles.cardIcon}>
                          {ugsciAppIconUrls.has(entry.plugin_id || entry.id) ? (
                            <UgsciAppIcon appId={entry.plugin_id || entry.id} />
                          ) : iconSrc ? (
                            <img
                              src={iconSrc}
                              alt=""
                              className={styles.marketLogo}
                            />
                          ) : FEATURED_APP_EMOJIS[
                              entry.plugin_id || entry.id
                            ] ? (
                            <span className={styles.cardIconEmoji} aria-hidden>
                              {FEATURED_APP_EMOJIS[entry.plugin_id || entry.id]}
                            </span>
                          ) : (
                            <AppWindow size={24} strokeWidth={1.75} />
                          )}
                        </div>
                        <CommunityFeedback
                          origin={pluginMarketResource(entry)?.origin}
                          resourceName={entry.display_name}
                          variant="inline"
                        />
                      </div>
                      <div className={styles.cardBody}>
                        <div className={styles.cardHeader}>
                          <button
                            className={`${styles.cardTitle} ${styles.previewTrigger}`}
                            onClick={() => {
                              setPreview(entry);
                              setPreviewOpen(true);
                            }}
                          >
                            {entry.display_name}
                          </button>
                          <span className={styles.versionBadge}>
                            v{entry.version}
                          </span>
                          {(entry.is_featured === true ||
                            usesSignedCatalog) && (
                            <span className={styles.featuredTag}>
                              <Sparkles size={11} strokeWidth={2} />
                              {channel === "ugsci"
                                ? t("appCenter.ugsciBadge", "UGSci")
                                : t("appCenter.featured", "精选")}
                            </span>
                          )}
                        </div>
                        <Paragraph
                          type="secondary"
                          className={styles.cardDesc}
                          ellipsis={{ rows: 3, tooltip: true }}
                        >
                          {pickDescription(entry, lang) ||
                            t("appCenter.noDescription", "No description")}
                        </Paragraph>
                        <div className={styles.cardFooter}>
                          <span className={styles.cardMeta}>
                            {entry.developer || entry.owner || ""}
                          </span>
                          {!entry.catalog_channel &&
                            entry.downloads != null && (
                              <span className={styles.metaDownloads}>
                                <Download size={12} strokeWidth={2} />
                                {entry.downloads}
                              </span>
                            )}
                        </div>
                        <div
                          className={`${styles.cardActions} ${styles.cardHoverActions}`}
                        >
                          {installButton(entry)}
                          <Button
                            icon={
                              entry.details_url ? (
                                <ExternalLink size={14} />
                              ) : undefined
                            }
                            onClick={() => {
                              if (entry.details_url) {
                                void openExternalLink(entry.details_url);
                              } else {
                                setPreview(entry);
                                setPreviewOpen(true);
                              }
                            }}
                          >
                            {t("appCenter.details", "详情")}
                          </Button>
                        </div>
                      </div>
                    </Card>
                  </InteractiveCard>
                );
              })}
            </div>
            {!loading && plugins.length > 0 && (
              <div className={styles.loadMoreRow}>
                {hasMore && autoLoadBlocked ? (
                  <Button
                    onClick={handleRetryLoadMore}
                    loading={loadingMore ? UGSCI_BUTTON_LOADING : false}
                  >
                    {t("appCenter.loadMore", "加载更多")}
                  </Button>
                ) : hasMore ? (
                  <LoadMoreSentinel
                    key={plugins.length}
                    onVisible={handleAutoLoadMore}
                  />
                ) : (
                  <span className={styles.noMoreText}>
                    {t("appCenter.noMoreApps", "没有更多应用了")}
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </Spin>
      <SettingsDrawer
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        surfaceId={preview ? `${surfacePrefix}:${preview.id}` : undefined}
        title={preview?.display_name}
        width={620}
        footer={
          preview ? (
            <div className={styles.previewActions}>
              {installButton(preview)}
              {preview.details_url && (
                <Button
                  icon={<ExternalLink size={14} />}
                  onClick={() => void openExternalLink(preview.details_url!)}
                >
                  {t("appCenter.details")}
                </Button>
              )}
            </div>
          ) : undefined
        }
      >
        {preview && (
          <div className={styles.previewBody}>
            <div className={styles.cardFooter}>
              <span className={styles.versionBadge}>v{preview.version}</span>
              <span>{preview.developer || preview.owner}</span>
              {preview.size && <span>{preview.size}</span>}
              {!preview.catalog_channel && preview.downloads != null && (
                <span className={styles.metaDownloads}>
                  <Download size={14} />
                  {preview.downloads}
                </span>
              )}
            </div>
            <p>
              {pickDescription(preview, lang) || t("appCenter.noDescription")}
            </p>
          </div>
        )}
      </SettingsDrawer>
    </div>
  );
}
