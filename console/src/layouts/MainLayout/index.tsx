import { useCallback, useMemo, useState } from "react";
import { Layout } from "antd";
import { UgsciLoading } from "../../components/UgsciMotion";
import { Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Sidebar from "../Sidebar";
import {
  ExpertChatSidebarTarget,
  useExpertChatMode,
} from "../../utils/expertChatModePreference";
import GlobalSearch from "../../features/global-search/GlobalSearch";
import AmbientLight from "../AmbientLight";
import Header from "../Header";
import ConsolePollService from "../../components/ConsolePollService";
import { AgentStatusPollingController } from "../../components/AgentStatusPollingController";
import { SessionListPollingController } from "../../components/SessionListPollingController";
import { ChunkErrorBoundary } from "../../components/ChunkErrorBoundary";
import { ChunkRecoverySuspense } from "../../components/ChunkRecoverySuspense";
import { useSyncCodingMode } from "../../stores/useSyncCodingMode";
import styles from "../index.module.less";
import "../../styles/settingsPages.less";
import { useMenuItems, useRoutes } from "../../plugins/registry/hooks";
import { findMenuItem, flattenMenu } from "../registry/adapter";
import { Slot } from "../../plugins/registry/Slot";
import { PageShell } from "../../components/PageShell";
import { pickSelectedKey } from "./routeSelection";
import { RouteDocumentTitle } from "./RouteDocumentTitle";
import { NavigationGuard } from "./NavigationGuard";
import { getRouteTitle } from "./routeTitle";
import { getSessionIdFromPath } from "../../utils/sessionRoute";
import {
  buildApprovalNavigationPath,
  type ApprovalNotificationTarget,
} from "../../notifications/approvalNavigation";

import { HubModeContext } from "../../contexts/HubModeContext";
import { SettingsSearchNavigation } from "../../pages/SettingsCenter/SettingsSearchNavigation";
import { SettingsToolbarContext } from "../../pages/SettingsCenter/SettingsToolbarContext";
import { usePluginSettingsNavigation } from "../../pages/SettingsCenter/usePluginSettingsNavigation";
import { useTheme } from "../../contexts/ThemeContext";

const { Content } = Layout;

export default function MainLayout({ hubMode = false }: { hubMode?: boolean }) {
  const { t, i18n } = useTranslation();
  const { pageStyle } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const expertMode = useExpertChatMode(location.search);
  const [expertTarget, setExpertTarget] = useState<HTMLDivElement | null>(null);
  const openApprovals = useCallback(
    (target?: ApprovalNotificationTarget) => {
      if (target?.rootSessionId?.trim()) {
        navigate(buildApprovalNavigationPath(target));
        return;
      }
      navigate("/inbox?tab=approvals");
    },
    [navigate],
  );
  const currentPath = location.pathname;
  const routes = useRoutes();
  const settingsMenu = useMenuItems("primary.settings");
  const agentMenu = useMenuItems("primary.agentScoped");
  const SettingsCenterPage = routes.find(
    (route) => route.id === "core.settings-center",
  )?.Component;
  const settingsRouteIds = useMemo(() => {
    const menuRouteIds = new Set(
      flattenMenu(settingsMenu, routes, 16).map(
        (entry) => findMenuItem(settingsMenu, entry.key)?.route,
      ),
    );
    return new Set(
      routes
        .filter(
          (route) => route.source !== "core" && menuRouteIds.has(route.id),
        )
        .map((route) => route.id),
    );
  }, [routes, settingsMenu]);
  const agentRouteIds = useMemo(
    () =>
      new Set(
        flattenMenu(agentMenu, routes, 16).map(
          (entry) => findMenuItem(agentMenu, entry.key)?.route,
        ),
      ),
    [routes, agentMenu],
  );

  // Backend is the source of truth for Coding Mode state — refill the
  // in-memory store every time the selected agent changes.
  useSyncCodingMode();

  const selectedKey = useMemo(
    () => pickSelectedKey(currentPath, routes),
    [currentPath, routes],
  );
  const selectedRoute = routes.find((route) => route.id === selectedKey);
  const pluginSettingsContext = usePluginSettingsNavigation(
    selectedRoute,
    settingsRouteIds.has(selectedKey) && !agentRouteIds.has(selectedKey),
  );
  const settingsCenterActive =
    selectedKey === "core.settings-center" ||
    Boolean(SettingsCenterPage && pluginSettingsContext);
  const pageTitle = getRouteTitle(selectedRoute, i18n.language);
  const sidePanel =
    window.parent !== window &&
    new URLSearchParams(location.search).get("sidePanel") === "1";
  const showSidebar =
    !sidePanel && (!settingsCenterActive || pageStyle === "dual-sidebar");
  const inlineSettingsToolbar = settingsCenterActive && showSidebar;

  // PawApp inline routes (`/apps/<id>`) are rendered *inside* the App Center
  // page (with its "← App Center" bar), never as standalone full-page routes.
  // They stay in the registry so the App Center can look up their component;
  // we just skip them here. The App Center's own `/apps/:appId` route (with a
  // colon) is kept, so a deep-link / refresh lands on the App Center wrapper.
  const renderableRoutes = useMemo(
    () => routes.filter((r) => !/^\/apps\/(?!:)/.test(r.path)),
    [routes],
  );

  return (
    <HubModeContext.Provider value={hubMode}>
      <Layout
        className={styles.mainLayout}
        data-main-layout
        data-settings-active={settingsCenterActive || undefined}
        data-page-id={selectedKey}
      >
        <NavigationGuard />
        <SettingsSearchNavigation />
        <GlobalSearch />
        <SessionListPollingController />
        <RouteDocumentTitle
          title={pageTitle}
          sessionId={
            selectedKey === "core.chat"
              ? getSessionIdFromPath(currentPath)
              : undefined
          }
        />
        <a
          className={styles.skipLink}
          href="#main-content"
          onClick={() => document.getElementById("main-content")?.focus()}
        >
          {t("accessibility.skipToContent", "Skip to content")}
        </a>
        <AmbientLight />
        {showSidebar && (
          <Sidebar
            expertTargetRef={
              expertMode && selectedKey === "core.chat"
                ? setExpertTarget
                : undefined
            }
            selectedKey={selectedKey}
            hubMode={hubMode}
            settingsActive={settingsCenterActive}
          />
        )}
        <Layout className={styles.mainContentLayout}>
          {!sidePanel && !inlineSettingsToolbar && (
            <Header showBrand={!showSidebar} />
          )}
          <Content
            id="main-content"
            role="main"
            tabIndex={-1}
            className="page-container"
          >
            <ConsolePollService
              onOpenApprovals={openApprovals}
              onOpenNotification={navigate}
            />
            <AgentStatusPollingController />
            <Slot name="content.statusBar" kind="fill" />
            <div className="page-content">
              <ChunkErrorBoundary
                resetKey={currentPath}
                canRestartRuntime={hubMode}
              >
                <ChunkRecoverySuspense
                  fallback={
                    <UgsciLoading variant="page" label={t("common.loading")} />
                  }
                >
                  <ExpertChatSidebarTarget.Provider value={expertTarget}>
                    <SettingsToolbarContext.Provider
                      value={inlineSettingsToolbar ? <Header inline /> : null}
                    >
                      <Routes>
                        {renderableRoutes.map((r) => (
                          <Route
                            key={r.id}
                            path={r.path}
                            caseSensitive={r.caseSensitive}
                            element={
                              <PageShell
                                title={getRouteTitle(r, i18n.language)}
                                mode="compat"
                              >
                                {SettingsCenterPage &&
                                pluginSettingsContext &&
                                r.id === selectedKey ? (
                                  <SettingsCenterPage
                                    routeId={r.id}
                                    pluginContext={pluginSettingsContext}
                                  />
                                ) : (
                                  <r.Component />
                                )}
                              </PageShell>
                            }
                          />
                        ))}
                      </Routes>
                    </SettingsToolbarContext.Provider>
                  </ExpertChatSidebarTarget.Provider>
                </ChunkRecoverySuspense>
              </ChunkErrorBoundary>
            </div>
          </Content>
        </Layout>
        <Slot name="overlay.global" kind="fill" />
      </Layout>
    </HubModeContext.Provider>
  );
}
