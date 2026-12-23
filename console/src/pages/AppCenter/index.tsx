import { UgsciLoading, UgsciMotion } from "../../components/UgsciMotion";
/**
 * AppCenter/index.tsx — App Center page: grid of installed PawApps.
 *
 * Lists all plugins with `meta.pawapp` from the backend. Clicking an
 * app renders its registered route component INLINE within this page
 * (no full-page navigation). The classic console mirrors the app path in the
 * URL; the Desktop OS keeps its single `/os` browser entry point.
 */
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Empty, Input, Select, Modal, Button, Dropdown, Tabs } from "antd";
import type { MenuProps } from "antd";
import {
  AppWindow,
  BadgeCheck,
  CircleX,
  LayoutGrid,
  Search,
  RefreshCw,
  Info,
  Sparkles,
  Store,
  X,
  CloudUpload,
} from "lucide-react";
import { MarketplaceHeader } from "@/pages/Market/components/MarketplaceHeader";
import { useAppMessage } from "@/hooks/useAppMessage";
import { pawappApi } from "../../api/modules/pawapp";
import { useAgentStore } from "@/stores/agentStore";
import { resumePendingPluginInstalls } from "../Settings/PluginManager/dependencyUpgrade";
import { subscribeToPluginChanges } from "@/utils/pluginChangeEvents";
import type { AppMarketInstallResult } from "./AppMarket";
import { useRoutes } from "../../plugins/registry/hooks";
import { PawAppAccessGate } from "../../plugins/PawAppAccessGate";
import {
  loadPawApp,
  PawAppStartingError,
  reloadPawApp,
  reloadFrontendPlugin,
  unloadFrontendPlugin,
} from "../../plugins/usePluginLoader";
import { removePluginAppState } from "../../os/osCleanup";
import {
  getPawAppIdFromPath,
  setActivePawAppId,
} from "../../plugins/pawapp-sdk/context";
import { AppCard, canOpenApp, type AppCardData } from "./AppCard";
import { pickAppDescription } from "./appDescription";
import { ChunkErrorBoundary } from "@/components/ChunkErrorBoundary";
import {
  addRouterBasename,
  getOsPawAppIdFromHistoryState,
  getOsRootHref,
  isOsPath,
  withOsPawAppHistoryState,
} from "../../utils/navigationMode";
import styles from "./index.module.less";
import { UGSciPublisherModal } from "@/components/UGSciPublisher/UGSciPublisherModal";

// Code-split market views so their bundle + network fetch never block the
// installed-apps section from rendering or being used.
const AppMarket = lazy(() =>
  import("./AppMarket").then((m) => ({ default: m.AppMarket })),
);

const { Option } = Select;

/** URL-persisted App Center views; unknown values fall back to installed. */
type AppCenterView = "installed" | "official" | "ugsci" | "market";
// Featured installed apps (e.g. Creator) are pinned to the top of the grid.
// Lower index = higher placement.
const FEATURED_APP_IDS = ["qwenpaw-creator"];

function featuredRank(id: string): number {
  const index = FEATURED_APP_IDS.indexOf(id);
  return index === -1 ? FEATURED_APP_IDS.length : index;
}

export default function AppCenterPage() {
  const { t, i18n } = useTranslation();
  const { appId } = useParams();
  const navigate = useNavigate();
  const { message } = useAppMessage();
  const routes = useRoutes();
  const selectedAgent = useAgentStore((state) => state.selectedAgent);
  const [searchParams, setSearchParams] = useSearchParams();
  const [apps, setApps] = useState<AppCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [inlineApp, setInlineApp] = useState<AppCardData | null>(null);
  // Router entries select their app during render, including the first frame.
  const selectedApp = appId ? apps.find((app) => app.id === appId) : inlineApp;
  const activeApp = selectedApp && canOpenApp(selectedApp) ? selectedApp : null;
  const embeddedAppId = appId || activeApp?.id;
  const [loadError, setLoadError] = useState(false);
  const [publisherOpen, setPublisherOpen] = useState(false);
  const appsRequestId = useRef(0);
  const appsRef = useRef(apps);
  appsRef.current = apps;

  // View state is URL-driven so refresh / back / forward keep working.
  // Unknown `view` values safely fall back to the installed-apps view.
  const viewParam = searchParams.get("view");
  const view: AppCenterView =
    viewParam === "official" || viewParam === "ugsci" || viewParam === "market"
      ? viewParam
      : "installed";

  const switchView = (next: AppCenterView) => {
    const params = new URLSearchParams(searchParams);
    if (next === "installed") params.delete("view");
    else params.set("view", next);
    setSearchParams(params);
  };

  const fetchApps = useCallback(async () => {
    const requestId = ++appsRequestId.current;
    setLoading(true);
    setLoadError(false);
    try {
      const data = await pawappApi.list();
      if (requestId !== appsRequestId.current) return;
      for (const app of data.apps) {
        if (!canOpenApp(app)) void unloadFrontendPlugin(app.id);
      }
      setApps(
        data.apps.map((app) => ({
          id: app.id,
          name: app.name,
          author: app.author,
          version: app.version,
          description: app.description,
          description_i18n: app.description_i18n ?? {},
          category: app.category ?? "",
          icon: app.icon ?? "",
          icon_url: app.icon_url ?? "",
          entry_page: app.entry_page ?? "",
          launch_scope: app.launch_scope ?? "page",
          status: app.status,
          enabled: app.enabled,
          loaded: app.loaded,
          diagnostics: app.diagnostics,
          installation_origin: app.installation_origin,
        })),
      );
    } catch (err) {
      if (requestId !== appsRequestId.current) return;
      console.error("Failed to fetch PawApps:", err);
      setLoadError(true);
    } finally {
      if (requestId === appsRequestId.current) setLoading(false);
    }
  }, []);

  const handleMarketInstalled = async (result?: AppMarketInstallResult) => {
    if (
      !result ||
      result.method === "queued" ||
      result.loaded === false ||
      result.status === "failed"
    ) {
      await fetchApps();
      return;
    }
    const wasInstalled =
      result.method === "replaced" || apps.some((app) => app.id === result.id);
    const appLoad = wasInstalled
      ? reloadPawApp(result.id)
      : loadPawApp(result.id);
    const appsRefresh = fetchApps();
    await Promise.all([appLoad, appsRefresh]);
  };

  const installCallbacks = useRef({ t, message });
  installCallbacks.current = { t, message };
  useEffect(
    () =>
      resumePendingPluginInstalls(
        installCallbacks.current.t,
        async (result) => {
          // The shared recovery queue can also contain non-app plugins.
          if (
            result.status === "failed" ||
            (result.loaded === false && result.enabled !== false)
          ) {
            await fetchApps();
            installCallbacks.current.message.warning(
              installCallbacks.current.t("workspaceFix.appFailed", {
                reason:
                  result.diagnostics?.join("\n") || result.message || result.id,
              }),
            );
            return;
          }
          if (result.loaded === false) {
            await fetchApps();
            return;
          }
          await Promise.all([reloadFrontendPlugin(result.id), fetchApps()]);
        },
        (error) => installCallbacks.current.message.error(error.message),
      ),
    [selectedAgent, fetchApps],
  );

  useEffect(() => {
    const appsRequestIdAtSetup = appsRequestId;
    void fetchApps();
    const unsubscribe = subscribeToPluginChanges(() => void fetchApps());
    return () => {
      unsubscribe();
      ++appsRequestIdAtSetup.current;
    };
  }, [fetchApps]);

  useEffect(() => {
    setActivePawAppId(activeApp?.id ?? null);
    return () => setActivePawAppId(null);
  }, [activeApp?.id]);

  // A refresh can disable or fail an app that is currently open.
  useEffect(() => {
    setInlineApp((current) => {
      if (!current) return null;
      const latest = apps.find((app) => app.id === current.id);
      return latest && canOpenApp(latest) ? latest : null;
    });
  }, [apps]);

  // Compute available categories
  const categories = useMemo(() => {
    const cats = new Set<string>();
    for (const app of apps) {
      if (app.category) cats.add(app.category);
    }
    return Array.from(cats).sort();
  }, [apps]);

  const installedAppVersions = useMemo(
    () => new Map(apps.map((app) => [app.id, app.version])),
    [apps],
  );

  // Filter apps (featured apps stay pinned to the top, stable otherwise)
  const filteredApps = useMemo(() => {
    return apps
      .filter((app) => {
        const description = pickAppDescription(app, i18n.language);
        const matchesSearch =
          !searchQuery ||
          app.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          description.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesCategory =
          categoryFilter === "all" || app.category === categoryFilter;
        return matchesSearch && matchesCategory;
      })
      .sort((a, b) => featuredRank(a.id) - featuredRank(b.id));
  }, [apps, searchQuery, categoryFilter, i18n.language]);

  const appTarget = (app: AppCardData) => app.entry_page || `/apps/${app.id}`;

  const activeRoute = useMemo(() => {
    if (!activeApp) return null;
    const target = appTarget(activeApp);
    return routes.find((route) => route.path === target) ?? null;
  }, [activeApp, routes]);

  const handleAppClick = async (app: AppCardData) => {
    if (!canOpenApp(app)) return;
    const target = appTarget(app);
    try {
      await loadPawApp(app.id, target);
    } catch (error) {
      if (!(error instanceof PawAppStartingError)) {
        message.error(
          error instanceof Error
            ? error.message
            : t("appCenter.appLoadFailed", "Failed to load app"),
        );
        return;
      }
    }
    const latest = appsRef.current.find((item) => item.id === app.id);
    if (!latest || !canOpenApp(latest)) return;
    if (isOsPath(window.location.pathname)) {
      window.history.pushState(
        withOsPawAppHistoryState(window.history.state, app.id),
        "",
        getOsRootHref(window.location.pathname),
      );
    } else {
      window.history.pushState(
        { pawappInline: true },
        "",
        addRouterBasename(window.location.pathname, target),
      );
    }
    setInlineApp(latest);
  };

  const handleBack = () => {
    if (isOsPath(window.location.pathname)) {
      if (getOsPawAppIdFromHistoryState(window.history.state)) {
        window.history.back();
        return;
      }
      window.history.replaceState(
        withOsPawAppHistoryState(window.history.state, null),
        "",
        getOsRootHref(window.location.pathname),
      );
      setInlineApp(null);
      return;
    }
    if (window.history.state?.pawappInline === true) {
      window.history.back();
      return;
    }
    // Sidebar and other router links already pushed the originating location.
    if (
      typeof window.history.state?.idx === "number" &&
      window.history.state.idx > 0
    ) {
      navigate(-1);
      return;
    }
    // A fresh deep link has no in-app history to return to.
    navigate("/chat", { replace: true });
    setInlineApp(null);
  };

  const handleUninstall = (app: AppCardData) => {
    Modal.confirm({
      title: t("appCenter.uninstallConfirmTitle", "Uninstall app?"),
      content: t("appCenter.uninstallConfirmContent", {
        name: app.name,
        defaultValue:
          `This will delete the app directory of "${app.name}". ` +
          "Data stored separately and the uninstall record are retained.",
      }),
      okText: t("confirmation.uninstallApp"),
      autoFocusButton: "cancel",
      okButtonProps: { danger: true },
      cancelText: t("common.cancel", "Cancel"),
      onOk: async () => {
        try {
          await pawappApi.uninstall(app.id);
          await removePluginAppState(app.id);
          message.success(t("appCenter.uninstallSuccess", "App uninstalled"));
          await fetchApps();
        } catch (err) {
          message.error(
            err instanceof Error
              ? err.message
              : t("appCenter.uninstallFailed", "Uninstall failed"),
          );
          throw err;
        }
      },
    });
  };

  // Keep the inline view in sync with browser back/forward.
  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      // Router-owned app pages leave atomically with their parent route.
      if (appId) return;
      const inlineAppId = isOsPath(window.location.pathname)
        ? getOsPawAppIdFromHistoryState(event.state)
        : getPawAppIdFromPath(window.location.pathname);
      if (!inlineAppId) {
        setInlineApp(null);
        return;
      }
      const found = apps.find((app) => app.id === inlineAppId);
      setInlineApp(found && canOpenApp(found) ? found : null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [apps, appId]);

  // Escape follows the same return path as the close button.
  useEffect(() => {
    if (!embeddedAppId) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleBack();
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [embeddedAppId]);

  // ── Embedded app view ─────────────────────────────────────────────────────
  if (embeddedAppId) {
    const AppComponent = activeRoute?.Component;
    // App menu items
    const appMenuItems: MenuProps["items"] = [
      {
        key: "about",
        icon: <Info size={14} />,
        label: t("appCenter.aboutApp", "关于应用"),
        disabled: !activeApp,
        onClick: () => {
          if (!activeApp) return;
          Modal.info({
            title: activeApp.name,
            width: 500,
            content: (
              <div style={{ paddingTop: 16 }}>
                <p>
                  <strong>{t("appCenter.version", "版本")}:</strong>{" "}
                  {activeApp.version}
                </p>
                <p>
                  <strong>{t("appCenter.id", "ID")}:</strong> {activeApp.id}
                </p>
                {activeApp.category && (
                  <p>
                    <strong>{t("appCenter.category", "分类")}:</strong>{" "}
                    {activeApp.category}
                  </p>
                )}
                {activeApp.description && (
                  <p>
                    <strong>{t("appCenter.description", "描述")}:</strong>{" "}
                    {pickAppDescription(activeApp, i18n.language)}
                  </p>
                )}
              </div>
            ),
          });
        },
      },
      {
        type: "divider",
      },
      {
        key: "exit",
        icon: <X size={14} />,
        label: t("appCenter.exitApp", "退出应用"),
        onClick: handleBack,
      },
    ];

    return (
      <div className={styles.embedPage} data-pawapp-view={embeddedAppId}>
        {/* Floating capsule button - WeChat mini-program style */}
        <div className={styles.floatingCapsule}>
          <Dropdown
            menu={{ items: appMenuItems }}
            trigger={["click"]}
            placement="bottomRight"
          >
            <button
              className={styles.capsuleBtn}
              title={t("appCenter.moreOptions", "更多选项")}
            >
              <span className={styles.capsuleDots}>
                <span></span>
                <span></span>
                <span></span>
              </span>
            </button>
          </Dropdown>
          <div className={styles.capsuleDivider}></div>
          <button
            className={styles.capsuleBtn}
            onClick={handleBack}
            title={t("appCenter.backToListHint", "关闭应用并返回 (ESC)")}
          >
            <CircleX className={styles.capsuleCloseIcon} size={20} />
          </button>
        </div>

        <div className={styles.embedFrame}>
          {activeApp ? (
            <PawAppAccessGate
              appId={activeApp.id}
              entryPage={appTarget(activeApp)}
            >
              {AppComponent ? (
                <ChunkErrorBoundary resetKey={activeApp.id}>
                  <AppComponent />
                </ChunkErrorBoundary>
              ) : (
                <Empty
                  image={<AppWindow size={48} strokeWidth={1} />}
                  description={t(
                    "appCenter.appNotLoaded",
                    "This app is not loaded yet.",
                  )}
                  style={{ marginTop: 48 }}
                />
              )}
            </PawAppAccessGate>
          ) : loading ? (
            <UgsciLoading variant="page" label={t("common.loading")} />
          ) : (
            <Empty
              description={t(
                loadError ? "appCenter.loadFailed" : "appCenter.appNotLoaded",
              )}
            >
              <Button onClick={() => void fetchApps()}>
                {t("common.retry")}
              </Button>
            </Empty>
          )}
        </div>
      </div>
    );
  }

  const hasActiveFilters = Boolean(searchQuery) || categoryFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setCategoryFilter("all");
  };

  const installedContent = (
    <>
      {/* Search & Filter — only useful once apps exist */}
      {apps.length > 0 && (
        <div className={styles.toolbar}>
          <Input
            prefix={<Search size={14} />}
            placeholder={t("appCenter.search", "Search apps...")}
            aria-label={t("appCenter.search", "Search apps...")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={styles.searchInput}
            allowClear
          />
          {categories.length > 0 && (
            <Select
              value={categoryFilter}
              onChange={setCategoryFilter}
              className={styles.categorySelect}
            >
              <Option value="all">{t("appCenter.allCategories", "All")}</Option>
              {categories.map((cat) => (
                <Option key={cat} value={cat}>
                  {cat}
                </Option>
              ))}
            </Select>
          )}
          <div className={styles.toolbarSpacer} />
          <Button
            type="default"
            className={styles.refreshBtn}
            icon={<RefreshCw size={14} />}
            onClick={fetchApps}
            disabled={loading}
            aria-label={t("common.refresh", "Refresh")}
            title={t("common.refresh", "Refresh")}
          />
        </div>
      )}

      {/* App Grid */}
      {loading ? (
        <div className={styles.stateBlock}>
          <UgsciMotion variant="content" size={176} />
        </div>
      ) : loadError ? (
        <Empty
          image={<AppWindow size={44} strokeWidth={1} />}
          description={t(
            "appCenter.loadFailed",
            "Failed to load apps. Please retry.",
          )}
          className={styles.stateBlock}
        >
          <Button icon={<RefreshCw size={14} />} onClick={fetchApps}>
            {t("common.retry", "Retry")}
          </Button>
        </Empty>
      ) : apps.length === 0 ? (
        <Empty
          image={<AppWindow size={44} strokeWidth={1} />}
          description={t("appCenter.noApps", "No apps installed yet")}
          className={styles.stateBlock}
        >
          <div className={styles.emptyActions}>
            <Button
              type="primary"
              icon={<BadgeCheck size={14} />}
              onClick={() => switchView("official")}
            >
              {t("appCenter.browseOfficialApps", "浏览官方应用")}
            </Button>
            <Button
              icon={<Store size={14} />}
              onClick={() => switchView("market")}
            >
              {t("appCenter.browseMarket", "浏览应用市场")}
            </Button>
          </div>
        </Empty>
      ) : filteredApps.length === 0 ? (
        <Empty
          image={<AppWindow size={44} strokeWidth={1} />}
          description={t("appCenter.noResults", "No apps match your search")}
          className={styles.stateBlock}
        >
          {hasActiveFilters && (
            <Button onClick={clearFilters}>
              {t("appCenter.clearFilters", "清除筛选")}
            </Button>
          )}
        </Empty>
      ) : (
        <div className={styles.grid}>
          {filteredApps.map((app) => (
            <AppCard
              key={app.id}
              app={app}
              onClick={handleAppClick}
              onUninstall={handleUninstall}
            />
          ))}
        </div>
      )}
    </>
  );

  return (
    <div className={styles.page}>
      <MarketplaceHeader
        activeSection="apps"
        extra={
          <Button
            icon={<CloudUpload size={16} />}
            onClick={() => setPublisherOpen(true)}
          >
            发布 UGSci 应用
          </Button>
        }
      />

      <div className={styles.pageBody}>
        <div className={styles.pageInner}>
          {/* Tabs act purely as the accessible view switcher; content is
              rendered in mutually exclusive branches below so official /
              market data components are only mounted while active. */}
          <Tabs
            activeKey={view}
            onChange={(key) => switchView(key as AppCenterView)}
            className={styles.viewTabs}
            items={[
              {
                key: "installed",
                label: (
                  <span className={styles.tabLabel}>
                    <LayoutGrid size={15} />
                    {t("appCenter.myApps", "我的应用")}
                    {!loading && !loadError && (
                      <span
                        className={styles.countBadge}
                        aria-label={t("appCenter.installedCount", {
                          count: apps.length,
                          defaultValue: `${apps.length} 个应用`,
                        })}
                      >
                        {apps.length}
                      </span>
                    )}
                  </span>
                ),
              },
              {
                key: "official",
                label: (
                  <span className={styles.tabLabel}>
                    <BadgeCheck size={15} />
                    {t("appCenter.officialApps", "官方应用")}
                  </span>
                ),
              },
              {
                key: "ugsci",
                label: (
                  <span className={styles.tabLabel}>
                    <Sparkles size={15} />
                    {t("appCenter.ugsciApps", "UGSci 应用")}
                  </span>
                ),
              },
              {
                key: "market",
                label: (
                  <span className={styles.tabLabel}>
                    <Store size={15} />
                    {t("appCenter.appMarket", "应用市场")}
                  </span>
                ),
              },
            ]}
          />

          {/* Market data is mounted (chunk + request) only while active. */}
          {view === "official" ? (
            <Suspense
              fallback={
                <div className={styles.stateBlock}>
                  <UgsciMotion variant="content" size={176} />
                </div>
              }
            >
              <AppMarket
                channel="qwenpaw"
                installedAppVersions={installedAppVersions}
                installedApps={apps}
                onInstalled={handleMarketInstalled}
              />
            </Suspense>
          ) : view === "ugsci" ? (
            <Suspense
              fallback={
                <div className={styles.stateBlock}>
                  <UgsciMotion variant="content" size={176} />
                </div>
              }
            >
              <AppMarket
                channel="ugsci"
                installedAppVersions={installedAppVersions}
                installedApps={apps}
                onInstalled={handleMarketInstalled}
              />
            </Suspense>
          ) : view === "market" ? (
            <Suspense
              fallback={
                <div className={styles.stateBlock}>
                  <UgsciMotion variant="content" size={176} />
                </div>
              }
            >
              <AppMarket
                installedAppVersions={installedAppVersions}
                installedApps={apps}
                onInstalled={handleMarketInstalled}
              />
            </Suspense>
          ) : (
            installedContent
          )}
        </div>
      </div>
      <UGSciPublisherModal
        open={publisherOpen}
        kind="app"
        onClose={() => setPublisherOpen(false)}
      />
    </div>
  );
}
