import { useEffect, useRef, useState, type ReactNode } from "react";
import { Popover } from "antd";
import { Clock3, FolderOpen, Grid2X2, MoreHorizontal, Pin } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { FlatMenuEntry } from "./registry/adapter";
import { RailButton } from "./RailButton";
import styles from "./appearanceNavigation.module.less";

export default function AppearanceNavigation({
  entries,
  shortcuts,
  selectedKey,
  onNavigate,
  onWorkspace,
  renderEntry,
  showPrimary = true,
  excludedKeys = [],
  onPin,
  appList,
  railLayout,
}: {
  entries: FlatMenuEntry[];
  shortcuts: FlatMenuEntry[];
  selectedKey: string;
  onNavigate: (entry: FlatMenuEntry) => void;
  onWorkspace?: (trigger: HTMLElement) => void;
  renderEntry: (entry: FlatMenuEntry) => ReactNode;
  showPrimary?: boolean;
  excludedKeys?: readonly string[];
  onPin?: (entry: FlatMenuEntry) => void;
  railLayout?: {
    iconsOnly?: boolean;
    simplified: boolean;
    toggle: () => void;
    tools: FlatMenuEntry[];
  };
  appList?: { error: boolean; refresh: () => void };
}) {
  const { t } = useTranslation();
  const [moreOpen, setMoreOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!moreOpen) return;
    const frame = requestAnimationFrame(() => panel.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [moreOpen]);
  const extraEntries = shortcuts.filter(
    (entry) =>
      ![
        "core.app-center",
        "core.cron-jobs",
        "core.chat",
        ...excludedKeys,
      ].includes(entry.key),
  );
  const workKeys = new Set(["core.files", "core.workspace", "core.inbox"]);
  const groups = [
    {
      label: t("sidebar.moreGroups.work", "Work & notifications"),
      entries: extraEntries.filter((entry) => workKeys.has(entry.key)),
    },
    {
      label: t("sidebar.moreGroups.configuration", "Configuration"),
      entries: extraEntries.filter(
        (entry) => entry.key.startsWith("core.") && !workKeys.has(entry.key),
      ),
    },
    {
      label: t("nav.apps", "Apps"),
      entries: extraEntries.filter((entry) => entry.key.startsWith("pawapp:")),
      loadError: appList?.error,
    },
    {
      label: t("sidebar.moreGroups.extensions", "Extensions"),
      entries: extraEntries.filter(
        (entry) =>
          !entry.key.startsWith("core.") && !entry.key.startsWith("pawapp:"),
      ),
    },
  ];
  const apps = entries.find((entry) => entry.key === "core.app-center");
  const automation = entries.find((entry) => entry.key === "core.cron-jobs");
  const mainEntry = (
    entry: FlatMenuEntry | undefined,
    icon: ReactNode,
    label: string,
  ) =>
    showPrimary &&
    entry && (
      <button
        type="button"
        aria-current={selectedKey === entry.key ? "page" : undefined}
        onClick={() => onNavigate(entry)}
      >
        {icon}
        <span>{label}</span>
      </button>
    );
  return (
    <nav
      className={styles.navigation}
      aria-label={t("sidebar.pageNavigation", "Main navigation")}
    >
      {mainEntry(apps, <Grid2X2 size={17} />, t("nav.apps", "Apps"))}
      {mainEntry(
        automation,
        <Clock3 size={17} />,
        t("sidebar.automation", "Automation"),
      )}
      {showPrimary && onWorkspace && (
        <button
          type="button"
          onClick={(event) => onWorkspace(event.currentTarget)}
        >
          <FolderOpen size={17} />
          <span>{t("sidebar.pageWorkspace", "Workspace")}</span>
        </button>
      )}
      <Popover
        open={moreOpen}
        onOpenChange={(open) => {
          setMoreOpen(open);
          // The sidebar may have mounted before installed apps finished activating.
          if (open) appList?.refresh();
        }}
        trigger="click"
        placement="rightTop"
        arrow={false}
        classNames={{ root: styles.popover }}
        content={
          <div
            ref={panel}
            className={styles.morePanel}
            role="dialog"
            tabIndex={-1}
            aria-label={t("sidebar.moreFeatures", "More")}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                setMoreOpen(false);
                trigger.current?.focus();
              }
            }}
          >
            {!!railLayout?.tools.length && (
              <>
                <button
                  type="button"
                  role="switch"
                  aria-checked={railLayout.simplified}
                  aria-label={t("sidebar.simplifyRail", "Simplify navigation")}
                  className={styles.railToggle}
                  onClick={railLayout.toggle}
                >
                  <span>
                    {t("sidebar.simplifyRail", "Simplify navigation")}
                    <small>
                      {t(
                        "sidebar.simplifyHint",
                        "Move Workflows, Scheduled tasks and Runs into More",
                      )}
                    </small>
                  </span>
                  <span aria-hidden="true" />
                </button>
                {railLayout.simplified && (
                  <section
                    className={styles.group}
                    aria-label={t("sidebar.railTools", "Tools")}
                  >
                    <div className={styles.groupHeading}>
                      {t("sidebar.railTools", "Tools")}
                    </div>
                    <div
                      className={styles.entryGrid}
                      onClick={() => setMoreOpen(false)}
                    >
                      {railLayout.tools.map((entry) => (
                        <div key={entry.key} className={styles.entry}>
                          {renderEntry(entry)}
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
            {groups
              .filter((group) => group.entries.length > 0 || group.loadError)
              .map((group) => (
                <section
                  key={group.label}
                  className={styles.group}
                  aria-label={group.label}
                >
                  <div className={styles.groupHeading}>{group.label}</div>
                  {group.loadError && (
                    <div className={styles.appListError} role="alert">
                      {t(
                        "settingsCenter.sidebarAppsError",
                        "Unable to load apps.",
                      )}
                      <button type="button" onClick={appList?.refresh}>
                        {t("common.retry", "Retry")}
                      </button>
                    </div>
                  )}
                  <div
                    className={styles.entryGrid}
                    onClick={() => setMoreOpen(false)}
                  >
                    {group.entries.map((entry) => (
                      <div key={entry.key} className={styles.entry}>
                        {renderEntry(entry)}
                        {onPin && (
                          <button
                            type="button"
                            className={styles.pin}
                            aria-label={`${t(
                              "sidebar.pinEntry",
                              "Pin to sidebar",
                            )} ${entry.label}`}
                            title={`${t(
                              "sidebar.pinEntry",
                              "Pin to sidebar",
                            )} ${entry.label}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              onPin(entry);
                            }}
                          >
                            <Pin size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              ))}
          </div>
        }
      >
        <RailButton
          ref={trigger}
          iconsOnly={railLayout?.iconsOnly}
          label={t("sidebar.moreFeatures", "More")}
          aria-current={
            railLayout?.simplified &&
            railLayout.tools.some((entry) => entry.key === selectedKey)
              ? "page"
              : undefined
          }
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
        >
          <MoreHorizontal size={17} />
        </RailButton>
      </Popover>
    </nav>
  );
}
