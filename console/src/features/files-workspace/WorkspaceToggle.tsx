import { Tooltip } from "antd";
import { PanelRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { preloadFilesWorkspace } from "./loadFilesWorkspace";
import styles from "./FilesWorkspace.module.less";

export default function WorkspaceToggle({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: (trigger: HTMLButtonElement) => void;
}) {
  const { t } = useTranslation();
  const label = t(open ? "files.collapseWorkspace" : "files.openWorkspace");
  return (
    <Tooltip title={label} mouseEnterDelay={0.5}>
      <button
        type="button"
        className={styles.workspaceToggle}
        aria-label={label}
        aria-expanded={open}
        onPointerEnter={open ? undefined : preloadFilesWorkspace}
        onFocus={open ? undefined : preloadFilesWorkspace}
        onClick={(event) => onToggle(event.currentTarget)}
      >
        <PanelRight size={17} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
