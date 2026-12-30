import { lazy, Suspense, useContext, useState } from "react";
import { ChartColumn } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ResponseExpansionId } from "../../components/Chat/expansionState";
import { useToolCallTurnEnded } from "../../components/Chat/ToolCards/shared/ToolCallTurnContext";
import { useTurnFilesScope } from "../../features/files-workspace/TurnFilesScope";
import type { ExplorerInput, PluginTable } from "./tableExplorerData";
import type { TableSource } from "./TableExplorer";
import styles from "./WindowedMarkdownTable.module.less";

const TableExplorer = lazy(() => import("./TableExplorer"));

// Plugins supply values only. Never let a card choose the target conversation.
export function TableExplorerAction({ headers, rows }: PluginTable) {
  const scope = useTurnFilesScope();
  const messageId = useContext(ResponseExpansionId);
  const settled = useToolCallTurnEnded();
  if (!settled || !scope || !messageId) return null;
  if (
    !Array.isArray(headers) ||
    headers.length < 2 ||
    !headers.every((header) => typeof header === "string") ||
    !Array.isArray(rows) ||
    rows.length < 2 ||
    !rows.every((row) => Array.isArray(row) && row.length === headers.length)
  )
    return null;
  return (
    <ExploreAction
      key={JSON.stringify([
        scope.agentId,
        scope.sessionId,
        scope.chatId,
        messageId,
      ])}
      source={{ ...scope, messageId }}
      input={{ headers, rows }}
    />
  );
}

export function ExploreAction({
  source,
  input,
}: {
  source: TableSource;
  input: ExplorerInput;
}) {
  const { t } = useTranslation();
  // A later card update must not silently change the rows the user checked.
  const [snapshot, setSnapshot] = useState<ExplorerInput>();
  return (
    <header
      className={styles.toolbar}
      data-answer-quote-ignore="true"
      data-calculation-action="table-explorer"
    >
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setSnapshot(input)}
      >
        <ChartColumn size={15} aria-hidden />
        {t("chat.tableExplorer.open")}
      </button>
      {snapshot && (
        <Suspense fallback={t("common.loading")}>
          <TableExplorer
            source={source}
            input={snapshot}
            close={() => setSnapshot(undefined)}
          />
        </Suspense>
      )}
    </header>
  );
}
