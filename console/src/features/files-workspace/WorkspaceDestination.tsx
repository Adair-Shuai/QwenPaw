import { Popover } from "antd";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  LoaderCircle,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { WorkspaceRoot } from "./types";
import { useDirectoryListing } from "./useDirectoryListing";
import styles from "./WorkspaceDestination.module.less";

interface DestinationProps {
  root: WorkspaceRoot;
  rootLabel: string;
  compact?: boolean;
  rootPath?: string;
  scopeKey: string;
  chatId?: string;
  projectDirOverride?: string;
  value: string;
  onChange: (path: string) => void;
  disabled?: boolean;
}

function DirectoryChooser(props: DestinationProps) {
  const { t } = useTranslation();
  const [path, setPath] = useState(props.value);
  const listing = useDirectoryListing(
    path,
    props.root,
    props.chatId,
    props.projectDirOverride,
    props.scopeKey,
    0,
  );
  const folders = listing.entries.filter((entry) => entry.kind === "directory");
  const ancestors = path ? path.split("/") : [];
  return (
    <section
      className={styles.chooser}
      aria-label={t("workspaceFix.pickFolder")}
    >
      <div className={styles.crumbs}>
        {[props.rootLabel, ...ancestors].map((name, index) => (
          <span key={index}>
            {index > 0 && <ChevronRight size={12} />}
            <button
              type="button"
              title={index ? name : props.rootPath}
              aria-current={index === ancestors.length ? "location" : undefined}
              onClick={() => setPath(ancestors.slice(0, index).join("/"))}
            >
              {name}
            </button>
          </span>
        ))}
      </div>
      <div className={styles.folders} key={path}>
        {folders.map((folder) => (
          <button
            key={folder.path}
            type="button"
            title={folder.name}
            onClick={() => setPath(folder.path)}
          >
            <Folder size={15} />
            <span>{folder.name}</span>
            <ChevronRight size={14} />
          </button>
        ))}
        {listing.loading && <LoaderCircle size={16} role="status" />}
        {listing.failed && (
          <div role="alert">
            {t("files.listFailed")}
            <button
              type="button"
              disabled={listing.loading}
              onClick={() => void listing.retry()}
            >
              {t("common.retry")}
            </button>
          </div>
        )}
        {!listing.loading &&
          !listing.failed &&
          (listing.hasMore ? (
            <button type="button" onClick={() => void listing.loadMore()}>
              {t("files.loadMore")}
            </button>
          ) : (
            folders.length === 0 && (
              <span>{t("workspaceFix.noSubfolders")}</span>
            )
          ))}
      </div>
      <button
        type="button"
        className={styles.confirm}
        disabled={listing.loading || listing.failed || props.disabled}
        onClick={() => props.onChange(path)}
      >
        {t("workspaceFix.useFolder")}
      </button>
    </section>
  );
}

/** Browsing is lazy and only ever uses the already-authorized root. */
export default function WorkspaceDestination(props: DestinationProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label =
    props.value ||
    (props.compact ? t("workspaceFix.folderRoot") : props.rootLabel);
  const title = [props.rootPath || props.rootLabel, props.value]
    .filter(Boolean)
    .join("/");
  return (
    <Popover
      trigger="click"
      open={open && !props.disabled}
      onOpenChange={setOpen}
      placement="bottomLeft"
      destroyOnHidden
      content={
        <DirectoryChooser
          {...props}
          key={JSON.stringify([
            props.scopeKey,
            props.root,
            props.chatId,
            props.rootPath,
            props.projectDirOverride,
          ])}
          onChange={(path) => {
            setOpen(false);
            props.onChange(path);
          }}
        />
      }
    >
      <button
        type="button"
        disabled={props.disabled}
        className={styles.location}
        title={t("workspaceFix.pickFolder") + " · " + title}
        aria-expanded={open && !props.disabled}
        aria-label={t("workspaceFix.pickFolder") + " · " + label}
      >
        <FolderOpen size={15} />
        <span dir="auto">{label}</span>
        <ChevronDown size={14} />
      </button>
    </Popover>
  );
}
