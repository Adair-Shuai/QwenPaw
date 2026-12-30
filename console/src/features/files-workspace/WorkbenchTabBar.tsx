import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Dropdown, Tooltip } from "antd";
import {
  ChevronDown,
  Columns2,
  GitCompareArrows,
  Network,
  Plus,
  Rows2,
  Search,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { WorkbenchTab } from "./workbenchTabsStore";
import type { WorkbenchMode } from "./types";
import { useMinimaxStyle } from "../../utils/ugsciStylePreference";
import { WorkbenchIcon } from "./WorkbenchExtensions";
import { distinguishFileNames } from "./fileDisplayNames";
import FilePathLabel from "./FilePathLabel";
import styles from "./WorkbenchTabs.module.less";

export function ContentIcon({ tab }: { tab: WorkbenchTab }) {
  const minimax = useMinimaxStyle();
  if (tab.kind === "graph" && minimax)
    return <Network size={17} aria-hidden="true" />;
  return <WorkbenchIcon mode={tab.kind === "graph" ? "files" : tab.kind} />;
}

export function ContentDescription({ tab }: { tab: WorkbenchTab }) {
  const { t } = useTranslation();
  const description =
    tab.target?.path ||
    tab.browser?.input ||
    t(`workbench.activity.${tab.kind === "graph" ? "files" : tab.kind}`);
  return description === tab.title ? null : <small>{description}</small>;
}

export default function WorkbenchTabBar({
  tabs,
  idPrefix,
  activeId,
  dirtyPaths,
  changedPaths,
  onSelect,
  onClose,
  onCloseOthers,
  onCloseAll,
  onNew,
  actions,
  secondaryId,
  verticalSplitOnly = false,
  onSplit,
  onMerge,
  onDragging,
  indicators,
  recent,
  onReopen,
}: {
  tabs: WorkbenchTab[];
  idPrefix: string;
  activeId: string;
  dirtyPaths: Set<string>;
  changedPaths: Set<string>;
  onSelect: (tab: WorkbenchTab) => void;
  onClose: (tab: WorkbenchTab) => void;
  onCloseOthers: (tab: WorkbenchTab) => void;
  onCloseAll: () => void;
  onNew: () => void;
  actions: ReactNode;
  secondaryId?: string;
  verticalSplitOnly?: boolean;
  onSplit?: (tab: WorkbenchTab, axis: "horizontal" | "vertical") => void;
  onMerge?: () => void;
  onDragging?: (dragging: boolean) => void;
  indicators?: Partial<Record<WorkbenchMode, number>>;
  recent?: WorkbenchTab[];
  onReopen?: (tab: WorkbenchTab) => void;
}) {
  const { t } = useTranslation();
  const minimax = useMinimaxStyle();
  const [listOpen, setListOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const listButton = useRef<HTMLButtonElement>(null);
  const elements = useRef(new Map<string, HTMLDivElement>());
  useEffect(() => {
    elements.current
      .get(activeId)
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [activeId]);
  useEffect(() => {
    if (!listOpen) return;
    const close = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !listRef.current?.contains(event.target) &&
        !listButton.current?.contains(event.target)
      )
        setListOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [listOpen]);
  useEffect(() => {
    if (!tabs.length) setListOpen(false);
  }, [tabs.length]);
  const closeLabel = t("workbench.tabs.close", "关闭内容");
  const closeOthersLabel = t("workbench.tabs.closeOthers", "关闭其他内容");
  const closeAllLabel = t("workbench.tabs.closeAll", "关闭全部内容");
  const splitLabel = t(
    verticalSplitOnly ? "workbench.split.down" : "workbench.split.right",
  );
  const SplitIcon = verticalSplitOnly ? Rows2 : Columns2;
  const active = tabs.find((tab) => tab.id === activeId);
  const filePrefixes = useMemo(
    () =>
      distinguishFileNames(
        tabs.flatMap((tab) =>
          tab.target && tab.kind === "files"
            ? [
                {
                  id: tab.id,
                  name: tab.title,
                  path: tab.target.path,
                  root: tab.target.root,
                },
              ]
            : [],
        ),
      ),
    [tabs],
  );
  const filtered = tabs.filter((tab) =>
    `${tab.title} ${tab.target?.path ?? ""} ${tab.browser?.input ?? ""} ${
      tab.kind
    }`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );

  return (
    <header
      className={styles.tabBar}
      data-workbench-tabbar
      data-tauri-drag-region
    >
      {tabs.length ? (
        <div
          className={styles.tabViewport}
          role="tablist"
          aria-multiselectable={Boolean(secondaryId)}
          aria-label={t("workbench.tabs.label", "工作区内容")}
        >
          {tabs.map((tab, index) => (
            <Dropdown
              key={tab.id}
              trigger={["contextMenu"]}
              menu={{
                items: [
                  { key: "close", label: closeLabel },
                  {
                    key: "others",
                    label: closeOthersLabel,
                    disabled: tabs.length < 2,
                  },
                  { key: "all", label: closeAllLabel },
                  { type: "divider" },
                  ...(verticalSplitOnly
                    ? []
                    : [
                        {
                          key: "split-right",
                          label: t("workbench.split.right"),
                          disabled: tabs.length < 2 || tab.kind === "side-chat",
                        },
                      ]),
                  {
                    key: "split-down",
                    label: t("workbench.split.down"),
                    disabled: tabs.length < 2 || tab.kind === "side-chat",
                  },
                ],
                onClick: ({ key }) => {
                  if (key === "split-right") onSplit?.(tab, "horizontal");
                  if (key === "split-down") onSplit?.(tab, "vertical");
                  if (key === "close") onClose(tab);
                  if (key === "others") onCloseOthers(tab);
                  if (key === "all") onCloseAll();
                },
              }}
            >
              <div
                ref={(element) => {
                  if (element) elements.current.set(tab.id, element);
                  else elements.current.delete(tab.id);
                }}
                draggable={tab.kind !== "side-chat"}
                onDragStart={(event) => {
                  if (tab.kind === "side-chat") {
                    event.preventDefault();
                    return;
                  }
                  event.dataTransfer.setData(
                    "application/x-qwenpaw-workbench-tab",
                    JSON.stringify({ scope: idPrefix, id: tab.id }),
                  );
                  event.dataTransfer.effectAllowed = "move";
                  onDragging?.(true);
                }}
                onDragEnd={() => onDragging?.(false)}
                role="tab"
                id={`${idPrefix}-tab-${encodeURIComponent(tab.id)}`}
                aria-controls={
                  tab.id === secondaryId
                    ? `${idPrefix}-secondary`
                    : tab.kind === "files" || tab.kind === "graph"
                    ? `${idPrefix}-files`
                    : `${idPrefix}-panel-${encodeURIComponent(tab.id)}`
                }
                aria-selected={tab.id === activeId || tab.id === secondaryId}
                tabIndex={
                  tab.id === activeId || (!activeId && index === 0) ? 0 : -1
                }
                className={`${styles.tab} ${
                  tab.id === activeId ? styles.activeTab : ""
                }`}
                title={tab.target?.path ?? tab.title}
                onClick={() => onSelect(tab)}
                onAuxClick={(event) => {
                  if (event.button === 1) {
                    event.preventDefault();
                    onClose(tab);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return;
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(tab);
                  }
                  let next = index;
                  if (event.key === "ArrowRight")
                    next = (index + 1) % tabs.length;
                  else if (event.key === "ArrowLeft")
                    next = (index + tabs.length - 1) % tabs.length;
                  else if (event.key === "Home") next = 0;
                  else if (event.key === "End") next = tabs.length - 1;
                  else return;
                  event.preventDefault();
                  onSelect(tabs[next]);
                  elements.current.get(tabs[next].id)?.focus();
                }}
              >
                <ContentIcon tab={tab} />
                <span className={styles.tabTitle}>
                  {tab.kind === "files" ? (
                    <FilePathLabel
                      name={tab.title}
                      prefix={filePrefixes.get(tab.id)}
                    />
                  ) : (
                    tab.title
                  )}
                </span>
                {minimax && !!indicators?.[tab.kind as WorkbenchMode] && (
                  <i
                    className={styles.tabBadge}
                    aria-label={String(indicators[tab.kind as WorkbenchMode])}
                  >
                    {indicators[tab.kind as WorkbenchMode]}
                  </i>
                )}
                {tab.target?.artifact?.meta?.turnFileArchive === true &&
                  tab.target.artifact.meta.version === "before" && (
                    <small className={styles.archiveVersion}>
                      {t("turnFiles.previousVersionLabel")}
                    </small>
                  )}
                {tab.filePath && changedPaths.has(tab.filePath) && (
                  <GitCompareArrows
                    size={13}
                    aria-label={t("files.agentChangedFile")}
                  />
                )}
                {tab.filePath && dirtyPaths.has(tab.filePath) && (
                  <span
                    className={styles.dirty}
                    aria-label={t("files.unsaved", "未保存")}
                  />
                )}
                <button
                  type="button"
                  tabIndex={
                    tab.id === activeId || (!activeId && index === 0) ? 0 : -1
                  }
                  aria-label={`${closeLabel} ${filePrefixes.get(tab.id) ?? ""}${
                    tab.title
                  }`}
                  className={styles.closeTab}
                  onClick={(event) => {
                    event.stopPropagation();
                    onClose(tab);
                  }}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            </Dropdown>
          ))}
        </div>
      ) : (
        <span className={styles.emptyTitle}>
          {t("workbench.tabs.workspace", "工作区")}
        </span>
      )}
      <div className={styles.actions}>
        {minimax && (
          <Tooltip title={splitLabel}>
            <button
              type="button"
              className={styles.iconButton}
              disabled={
                tabs.length < 2 ||
                !active ||
                active.kind === "side-chat" ||
                Boolean(secondaryId)
              }
              aria-label={splitLabel}
              onClick={() =>
                active &&
                onSplit?.(active, verticalSplitOnly ? "vertical" : "horizontal")
              }
            >
              <SplitIcon size={16} />
            </button>
          </Tooltip>
        )}
        {secondaryId && (
          <button
            type="button"
            className={styles.iconButton}
            aria-label={t("workbench.split.merge")}
            onClick={onMerge}
          >
            <X size={15} />
          </button>
        )}
        <Tooltip title={t("workbench.tabs.addTab")}>
          <button
            type="button"
            className={styles.iconButton}
            onClick={onNew}
            aria-label={t("workbench.tabs.addTab")}
          >
            <Plus size={17} />
          </button>
        </Tooltip>
        <Tooltip title={t("workbench.tabs.all", "全部内容")}>
          <button
            ref={listButton}
            type="button"
            className={styles.iconButton}
            disabled={!tabs.length}
            aria-label={t("workbench.tabs.all", "全部内容")}
            aria-haspopup="dialog"
            aria-expanded={listOpen}
            onClick={() => {
              setQuery("");
              setListOpen((value) => !value);
            }}
          >
            <ChevronDown size={17} />
          </button>
        </Tooltip>
        {actions}
      </div>
      {listOpen && (
        <div
          ref={listRef}
          className={styles.contentList}
          role="dialog"
          aria-label={t("workbench.tabs.all", "全部内容")}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setListOpen(false);
              listButton.current?.focus();
            }
          }}
        >
          <label className={styles.search}>
            <Search size={16} />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("workbench.tabs.search", "搜索已打开的内容")}
              aria-label={t("workbench.tabs.search", "搜索已打开的内容")}
            />
          </label>
          <div className={styles.listItems}>
            {filtered.map((tab) => (
              <div key={tab.id} className={styles.listRow}>
                <button
                  type="button"
                  aria-current={tab.id === activeId ? "page" : undefined}
                  onClick={() => {
                    onSelect(tab);
                    setListOpen(false);
                  }}
                >
                  <ContentIcon tab={tab} />
                  <span>
                    <strong>{tab.title}</strong>
                    <ContentDescription tab={tab} />
                  </span>
                </button>
                <button
                  type="button"
                  className={styles.iconButton}
                  aria-label={`${closeLabel} ${filePrefixes.get(tab.id) ?? ""}${
                    tab.title
                  }`}
                  onClick={() => onClose(tab)}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            {!filtered.length && (
              <p className={styles.noResults}>
                {t("workbench.tabs.noResults", "没有匹配的内容")}
              </p>
            )}
          </div>
          {minimax && !!recent?.length && (
            <div className={styles.recentSection}>
              <p className={styles.recentTitle}>
                {t("workbench.empty.recent", "最近关闭")}
              </p>
              {recent.map((tab) => (
                <div key={`recent-${tab.id}`} className={styles.listRow}>
                  <button
                    type="button"
                    onClick={() => {
                      onReopen?.(tab);
                      setListOpen(false);
                    }}
                  >
                    <ContentIcon tab={tab} />
                    <span>
                      <strong>{tab.title}</strong>
                      <ContentDescription tab={tab} />
                    </span>
                  </button>
                </div>
              ))}
            </div>
          )}
          <footer className={styles.listFooter}>
            <button
              type="button"
              disabled={tabs.length < 2 || !active}
              onClick={() => {
                if (active) onCloseOthers(active);
                setListOpen(false);
              }}
            >
              {closeOthersLabel}
            </button>
            <button
              type="button"
              onClick={() => {
                onCloseAll();
                setListOpen(false);
              }}
            >
              {closeAllLabel}
            </button>
          </footer>
        </div>
      )}
    </header>
  );
}
