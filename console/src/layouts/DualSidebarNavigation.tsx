import { useSyncExternalStore, type ReactNode } from "react";
import { Tooltip } from "antd";
import { RailButton } from "./RailButton";
import { sidebarDensityPreference } from "../utils/sidebarDensityPreference";
import { FolderOpen, House, Settings, Puzzle } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { FlatMenuEntry } from "./registry/adapter";
import styles from "./dualSidebar.module.less";

export const DUAL_SIDEBAR_PRIMARY_KEYS = [
  "core.files",
  "ugsci.experts",
  "flowforge.editor",
  "core.app-center",
  "core.cron-jobs",
  "core.run-center",
  "core.inbox",
] as const;

export const DUAL_SIDEBAR_FIXED_KEYS: readonly string[] = [
  ...DUAL_SIDEBAR_PRIMARY_KEYS,
  "core.chat",
  "core.marketplace",
  "core.app-center.embed",
  "core.settings-center",
];

export default function DualSidebarNavigation({
  entries,
  iconsOnly = false,
  selectedKey,
  footer,
  onHome,
  onNavigate,
  onWorkspace,
  onSettings,
  inboxIcon,
  children,
  shortcuts = [],
  currentPath,
}: {
  entries: FlatMenuEntry[];
  iconsOnly?: boolean;
  selectedKey: string;
  footer: ReactNode;
  onHome: () => void;
  onNavigate: (entry: FlatMenuEntry) => void;
  onWorkspace?: (trigger: HTMLElement) => void;
  onSettings: () => void;
  inboxIcon: ReactNode;
  children: ReactNode;
  shortcuts?: FlatMenuEntry[];
  currentPath?: string;
}) {
  const { t } = useTranslation();
  const density = useSyncExternalStore(
    sidebarDensityPreference.subscribe,
    sidebarDensityPreference.get,
  );
  const activeKey =
    selectedKey === "core.marketplace" ||
    selectedKey === "core.app-center.embed"
      ? "core.app-center"
      : selectedKey;
  const renderEntry = (key: string, label: string) => {
    const entry = entries.find((item) => item.key === key);
    if (!entry) return null;
    return (
      <RailButton
        iconsOnly={iconsOnly}
        label={label}
        title={typeof entry.label === "string" ? entry.label : label}
        aria-current={activeKey === key ? "page" : undefined}
        onClick={() => onNavigate(entry)}
      >
        {key === "core.inbox" ? inboxIcon : entry.icon ?? <Puzzle size={18} />}
      </RailButton>
    );
  };

  return (
    <nav
      className={styles.rail}
      data-sidebar-density={density}
      aria-label={t("sidebar.dualSidebar.navigation", "Feature navigation")}
    >
      <Tooltip
        title={iconsOnly ? "UGSci" : null}
        placement="right"
        destroyOnHidden
        arrow={false}
      >
        <div className={styles.brand}>
          <span
            role="img"
            aria-label="UGSci"
            className={styles.brandMark}
            style={{
              maskImage: `url("${
                import.meta.env.BASE_URL
              }ugsci-mono/brand/mark.svg")`,
            }}
          />
          <strong hidden={iconsOnly}>UGSci</strong>
        </div>
      </Tooltip>
      <div className={styles.primary}>
        <RailButton
          iconsOnly={iconsOnly}
          label={t("sidebar.dualSidebar.home", "Home")}
          aria-current={selectedKey === "core.chat" ? "page" : undefined}
          onClick={onHome}
        >
          <House size={18} />
        </RailButton>
        {renderEntry(
          "ugsci.experts",
          t("sidebar.dualSidebar.experts", "Experts"),
        )}
        {renderEntry(
          "flowforge.editor",
          t("sidebar.dualSidebar.workflows", "Workflows"),
        )}
        {onWorkspace && (
          <RailButton
            iconsOnly={iconsOnly}
            label={t("sidebar.pageWorkspace", "Workspace")}
            aria-current={selectedKey === "core.files" ? "page" : undefined}
            onClick={(event) => onWorkspace(event.currentTarget)}
          >
            <FolderOpen size={18} />
          </RailButton>
        )}
        {renderEntry("core.app-center", t("nav.apps", "Apps"))}
        {renderEntry(
          "core.cron-jobs",
          t("sidebar.dualSidebar.schedules", "Scheduled tasks"),
        )}
        <div className={styles.more}>{children}</div>
        {shortcuts.length > 0 && <hr className={styles.divider} />}
        <div
          className={styles.shortcuts}
          role="group"
          aria-label={t(
            "settingsCenter.dualSidebarEntries",
            "Custom shortcuts",
          )}
        >
          {shortcuts.map((entry) => (
            <RailButton
              key={entry.key}
              iconsOnly={iconsOnly}
              label={entry.label}
              title={typeof entry.label === "string" ? entry.label : undefined}
              aria-current={
                selectedKey === entry.key ||
                (entry.key.startsWith("pawapp:") &&
                  (currentPath === entry.path ||
                    currentPath?.startsWith(`${entry.path}/`)))
                  ? "page"
                  : undefined
              }
              onClick={() => onNavigate(entry)}
            >
              {entry.icon ?? <Puzzle size={18} />}
            </RailButton>
          ))}
        </div>
      </div>
      <div className={styles.secondary}>
        {renderEntry("core.run-center", t("sidebar.dualSidebar.runs", "Runs"))}
        {renderEntry("core.inbox", t("nav.inbox", "Inbox"))}
        <RailButton
          iconsOnly={iconsOnly}
          label={t("sidebar.quickMenu.settings", "Settings")}
          aria-label={t("sidebar.dualSidebar.settings", "Open settings")}
          aria-current={
            selectedKey === "core.settings-center" ? "page" : undefined
          }
          onClick={onSettings}
        >
          <Settings size={18} />
        </RailButton>
        {footer}
      </div>
    </nav>
  );
}
