import { Button, Modal } from "antd";
import { BookmarkCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CONCLUSIONS_CHANGED,
  readExcerpts,
  removeExcerpt,
  type ExpertConclusion,
  type ExpertConclusionScope,
} from "../expertConclusions";
import styles from "./ExpertChatNavigation.module.less";

export default function ExpertConclusions({
  agentId,
  chatId,
  onLocate,
}: ExpertConclusionScope & { onLocate: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ExpertConclusion[]>([]);
  const [failed, setFailed] = useState(false);
  const { t } = useTranslation();
  const title = t("expertChat.conclusions", "Confirmed conclusions");
  useEffect(() => {
    if (!open) return;
    const refresh = () => {
      try {
        setRows(readExcerpts({ agentId, chatId }));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener(CONCLUSIONS_CHANGED, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(CONCLUSIONS_CHANGED, refresh);
    };
  }, [open, agentId, chatId]);
  return (
    <>
      <Button
        size="small"
        onClick={() => setOpen(true)}
        icon={<BookmarkCheck size={14} />}
      >
        {title}
      </Button>
      <Modal
        title={title}
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
      >
        <small>
          {t(
            "expertChat.conclusionScope",
            "Saved on this device for this topic.",
          )}
        </small>
        {failed ? (
          <p role="alert">
            {t(
              "expertChat.conclusionStorageError",
              "Local storage is unavailable.",
            )}
          </p>
        ) : rows.length === 0 ? (
          <p>
            {t(
              "expertChat.noConclusions",
              "Select text in an expert reply and choose Save conclusion.",
            )}
          </p>
        ) : (
          rows.map((row) => (
            <div
              key={JSON.stringify([row.messageId, row.text])}
              className={styles.conclusion}
            >
              <p>{row.text}</p>
              <Button
                size="small"
                onClick={() => {
                  setOpen(false);
                  onLocate(row.messageId);
                }}
              >
                {t("expertChat.locate", "View source message")}
              </Button>
              <Button
                type="text"
                size="small"
                onClick={() => {
                  try {
                    removeExcerpt({ agentId, chatId }, row);
                  } catch {
                    setFailed(true);
                  }
                }}
              >
                {t("expertChat.removeConclusion", "Remove conclusion")}
              </Button>
            </div>
          ))
        )}
      </Modal>
    </>
  );
}
