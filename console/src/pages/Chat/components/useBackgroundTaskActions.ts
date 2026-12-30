import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { message } from "antd";
import {
  cancelBackgroundTask,
  stopBackgroundTaskWatcher,
} from "../../../hooks/useBackgroundTaskWatcher";
import {
  useBackgroundTasksStore,
  type BackgroundTask,
} from "../../../stores/backgroundTasksStore";

/** Delegated agent jobs can have a local row id with no /tool-calls endpoint. */
export function hasToolCall(task: BackgroundTask) {
  return !(task.kind === "agent" && task.toolCallId.startsWith("agent-task:"));
}

/** Shared by the standalone workbench and the embedded chat toolbar. */
export function useBackgroundTaskActions(tasks: BackgroundTask[]) {
  const { t } = useTranslation();
  const [batchBusy, setBatchBusy] = useState(false);
  const removeTasks = useBackgroundTasksStore((s) => s.removeTasksForSession);
  const runningTasks = useMemo(
    () => tasks.filter((task) => task.status === "running"),
    [tasks],
  );
  const finishedTasks = useMemo(
    () => tasks.filter((task) => task.status !== "running"),
    [tasks],
  );
  const targets = runningTasks.filter(
    (task) => hasToolCall(task) && !task.stopState,
  );
  const failed = targets.filter((task) => task.stopError);

  const handleCancelAll = async (failedOnly = false) => {
    const batch = failedOnly ? failed : targets;
    if (batch.length === 0 || batchBusy) return;
    setBatchBusy(true);
    try {
      const results = await Promise.allSettled(
        batch.map((task) =>
          cancelBackgroundTask(task.sessionId, task.toolCallId),
        ),
      );
      const rejected = results.filter(
        (result) => result.status === "rejected",
      ).length;
      const summary = t("tool.control.bgQueue.stopSummary", {
        accepted: results.length - rejected,
        failed: rejected,
        defaultValue: "Stop requests accepted {{accepted}}, failed {{failed}}",
      });
      if (rejected) message.error(summary);
      else message.info(summary);
    } finally {
      setBatchBusy(false);
    }
  };

  const removeFinished = (items: BackgroundTask[]) => {
    for (const task of items) {
      stopBackgroundTaskWatcher(task.toolCallId, task.sessionId);
    }
    removeTasks(items);
  };

  const handleClearFinished = () => {
    if (finishedTasks.length === 0 || batchBusy) return;
    removeFinished(finishedTasks);
    message.info(
      t("tool.control.bgQueue.clearAllDone", "Cleared completed tasks"),
    );
  };

  return {
    runningTasks,
    finishedTasks,
    batchBusy,
    cancelDisabled: batchBusy || targets.length === 0,
    failedCount: failed.length,
    handleCancelAll,
    handleClearFinished,
    removeFinished,
  };
}
