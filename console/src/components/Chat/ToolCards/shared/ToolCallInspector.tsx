import { useEffect, useState } from "react";
import { Button, Descriptions, Modal } from "antd";
import { useTranslation } from "react-i18next";
import {
  toolCallsApi,
  type ToolCallInfo,
} from "../../../../api/modules/toolCalls";
import DefaultBlock from "./DefaultBlock";
import { formatRawToolValue } from "./rawToolDisplay";
import type { ToolCallContent } from "./types";

export default function ToolCallInspector({
  sessionId,
  content,
  onClose,
}: {
  sessionId: string;
  content: ToolCallContent;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [info, setInfo] = useState<ToolCallInfo | null>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const { id, status } = content;
  useEffect(() => {
    if (!sessionId || !id) return;
    let live = true;
    setFailed(false);
    void toolCallsApi
      .getInfo(sessionId, id)
      .then((record) => {
        if (live)
          setInfo(
            record?.tool_call_id === id &&
              (!record.session_id || record.session_id === sessionId)
              ? record
              : null,
          );
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [sessionId, id, status, revision]);
  return (
    <Modal
      open
      title={t("tool.inspector.title", "Run details")}
      onCancel={onClose}
      footer={null}
      width={680}
    >
      <Descriptions size="small" column={1}>
        <Descriptions.Item label={t("tool.type", "Tool")}>
          {content.name}
        </Descriptions.Item>
        <Descriptions.Item label={t("tool.callId", "Call ID")}>
          <code>{id}</code>
        </Descriptions.Item>
        <Descriptions.Item label={t("tool.inspector.status", "Status")}>
          {content.interrupted
            ? t("tool.interruptedTitle", "Interrupted")
            : t(`tool.inspector.${status}`, status)}
        </Descriptions.Item>
        {info && Number.isFinite(info.elapsed) && (
          <Descriptions.Item label={t("tool.inspector.elapsed", "Elapsed")}>
            {t("tool.inspector.seconds", {
              defaultValue: "{{seconds}} s",
              seconds: info.elapsed.toFixed(1),
            })}
          </Descriptions.Item>
        )}
        {info?.end_state && (
          <Descriptions.Item label={t("tool.inspector.outcome", "Outcome")}>
            {info.end_state}
          </Descriptions.Item>
        )}
      </Descriptions>
      {failed ? (
        <p role="alert">
          {t(
            "tool.inspector.unavailable",
            "Runtime details could not be loaded.",
          )}{" "}
          <Button type="link" onClick={() => setRevision((value) => value + 1)}>
            {t("common.retry")}
          </Button>
        </p>
      ) : (
        info === null && (
          <p>
            {t(
              "tool.inspector.history",
              "Showing the call recorded in this conversation.",
            )}
          </p>
        )
      )}
      <DefaultBlock
        title={t("tool.sections.input", "Input")}
        content={formatRawToolValue(content.rawInput ?? content.params)}
      />
      {content.result !== undefined && (
        <DefaultBlock
          title={t(
            status === "error" ? "tool.sections.error" : "tool.sections.output",
          )}
          content={formatRawToolValue(content.result)}
        />
      )}
    </Modal>
  );
}
