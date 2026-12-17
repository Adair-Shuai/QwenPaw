import { Alert, Button, Modal, Spin } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { workspaceApi } from "../../api/modules/workspace";
import type { FileTarget } from "./types";
import styles from "./WorkspaceDestination.module.less";

export const LARGE_TEXT_BYTES = 4 * 1024 * 1024;
const PAGE_BYTES = 128 * 1024;
type Chunk = Awaited<ReturnType<typeof workspaceApi.loadFileChunk>>;

/** Keep partial bytes out of editor models, saved drafts and pending diffs. */
export default function LargeTextPreview({
  target,
  size,
  chatId,
  projectDirOverride,
  onClose,
  onOpen,
}: {
  target: FileTarget;
  size: number;
  chatId?: string;
  projectDirOverride?: string;
  onClose: () => void;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const [offsets, setOffsets] = useState([0]);
  const [page, setPage] = useState<Chunk>();
  const [version, setVersion] = useState("");
  const [error, setError] = useState<"changed" | "failed">();
  const [retry, setRetry] = useState(0);
  const offset = offsets[offsets.length - 1];
  useEffect(() => {
    let current = true;
    setPage(undefined);
    setError(undefined);
    void workspaceApi
      .loadFileChunk(
        target.path,
        offset,
        PAGE_BYTES,
        chatId,
        target.root,
        projectDirOverride,
      )
      .then((chunk) => {
        if (!current) return;
        if (!chunk.eof && chunk.next_offset <= offset) {
          setError("failed");
          return;
        }
        if (version && chunk.etag !== version) {
          setError("changed");
          return;
        }
        setPage(chunk);
      })
      .catch(() => {
        if (current) setError("failed");
      });
    return () => {
      current = false;
    };
  }, [target, offset, chatId, projectDirOverride, version, retry]);

  return (
    <Modal
      open
      title={target.path}
      width={820}
      onCancel={onClose}
      onOk={onOpen}
      okText={t("workspaceFix.openFull")}
      cancelText={t("common.close")}
    >
      <div className={styles.previewInfo}>
        <span>
          {t("workspaceFix.largePreview", {
            size: (size / 1024 / 1024).toFixed(1),
          })}
        </span>
        <Button
          size="small"
          disabled={offsets.length === 1 || !page}
          onClick={() => setOffsets((v) => v.slice(0, -1))}
        >
          {t("workspaceFix.prevPart")}
        </Button>
        <span>{offsets.length}</span>
        <Button
          size="small"
          disabled={!page || page.eof}
          onClick={() => {
            if (!page) return;
            setVersion(page.etag);
            setOffsets((v) => [...v, page.next_offset]);
          }}
        >
          {t("workspaceFix.nextPart")}
        </Button>
      </div>
      {error ? (
        <Alert
          type="warning"
          role="alert"
          message={t(
            error === "changed"
              ? "workspaceFix.changedAgain"
              : "files.loadFailed",
          )}
          action={
            <Button
              onClick={() => {
                if (error === "changed") {
                  setVersion("");
                  setOffsets([0]);
                }
                setRetry((v) => v + 1);
              }}
            >
              {t("common.retry")}
            </Button>
          }
        />
      ) : page ? (
        <pre key={offset} className={styles.excerpt}>
          {page.content}
        </pre>
      ) : (
        <Spin />
      )}
    </Modal>
  );
}
