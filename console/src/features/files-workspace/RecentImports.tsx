import { useTranslation } from "react-i18next";
import { FileCheck2 } from "lucide-react";
import styles from "./WorkspaceDestination.module.less";

export function RecentImports({
  paths,
  onOpen,
}: {
  paths: string[];
  onOpen: (path: string) => void;
}) {
  const { t } = useTranslation();
  if (!paths.length) return null;
  const link = (path: string) => (
    <button key={path} type="button" title={path} onClick={() => onOpen(path)}>
      <FileCheck2 size={14} />
      <span dir="auto">{path}</span>
    </button>
  );
  return (
    <div className={styles.receipt} aria-live="polite">
      {link(paths[0])}
      {paths.length > 1 && (
        <details>
          <summary>{t("workspaceFix.recentImports")}</summary>
          {paths.slice(1).map(link)}
        </details>
      )}
    </div>
  );
}
