import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ListPlus, CornerDownLeft, Signpost } from "lucide-react";
import styles from "./BusyDeliveryOptions.module.less";

/** Both actions address the mounted sender, never another window's draft. */
export function BusyDeliveryOptions({
  canSteer,
  onDeliver,
}: {
  canSteer: boolean;
  onDeliver: (
    input: HTMLTextAreaElement,
    correction?: AbortSignal,
  ) => Promise<void>;
}) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController>();
  const [waiting, setWaiting] = useState(false);
  const [hasText, setHasText] = useState(false);
  const sender = () =>
    root.current?.parentElement?.querySelector<HTMLTextAreaElement>(
      "textarea[data-quote-composer]",
    );

  useEffect(() => {
    const host = root.current?.parentElement;
    const sync = () => {
      pending.current?.abort();
      pending.current = undefined;
      setWaiting(false);
      setHasText(Boolean(sender()?.value.trim()));
    };
    sync();
    host?.addEventListener("input", sync);
    return () => {
      host?.removeEventListener("input", sync);
      pending.current?.abort();
    };
  }, []);

  const deliver = async (correct: boolean) => {
    const input = sender();
    if (!input || pending.current || input.disabled || input.readOnly) return;
    if (!correct) return onDeliver(input);
    const request = new AbortController();
    pending.current = request;
    setWaiting(true);
    try {
      await onDeliver(input, request.signal);
    } finally {
      if (pending.current === request) {
        pending.current = undefined;
        setWaiting(false);
      }
    }
  };
  return (
    <div ref={root} className={styles.actions} data-busy-delivery="">
      <button
        type="button"
        disabled={waiting}
        onClick={() => void deliver(false)}
      >
        <ListPlus size={14} />
        {t("chat.queue.queueDraft", "Queue")}
        <kbd>
          Enter <CornerDownLeft size={11} />
        </kbd>
      </button>
      {canSteer && (
        <button
          type="button"
          disabled={!hasText || waiting}
          title={t("chat.queue.steerHint")}
          aria-busy={waiting}
          onClick={() => void deliver(true)}
        >
          <Signpost size={14} />
          {t("chat.queue.correctDraft", "Guide current task")}
        </button>
      )}
    </div>
  );
}
