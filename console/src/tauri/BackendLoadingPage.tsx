import { UgsciMotion } from "../components/UgsciMotion";
import { Progress } from "antd";
import { useTranslation } from "react-i18next";
import styles from "./BackendLoadingPage.module.less";
import {
  type BackendReadyStatus,
  type StartupProgress,
} from "./useBackendReadyPolling";

interface BackendLoadingPageProps {
  status: BackendReadyStatus;
  elapsed: number;
  totalSec: number;
  errorMessage?: string;
  startup?: StartupProgress | null;
  onRetry?: () => void;
  statusText?: string;
  hintText?: string;
  retryLabel?: string;
  showRetry?: boolean;
  retryDisabled?: boolean;
}

export default function BackendLoadingPage({
  status,
  elapsed,
  totalSec,
  errorMessage,
  startup,
  onRetry,
  statusText: statusTextOverride,
  hintText,
  retryLabel,
  showRetry = true,
  retryDisabled = false,
}: BackendLoadingPageProps) {
  const { t } = useTranslation();
  const hasFailed = status === "timeout" || status === "error";
  const statusText =
    statusTextOverride ||
    (status === "ready" && t("common.loading", "Loading...")) ||
    (!hasFailed && startup?.message) ||
    (status === "error"
      ? t("startup.error", "Backend failed to start.")
      : status === "checking"
      ? elapsed === 0
        ? t("startup.starting", "Starting backend...")
        : t("startup.checking", "Connecting to backend...")
      : t("startup.timeout", {
          seconds: elapsed,
          defaultValue: "Backend failed to start within {{seconds}} seconds.",
        }));

  const waiting = status === "checking" && startup == null;
  const percent =
    status === "ready"
      ? 100
      : hasFailed
      ? Math.min(Math.round((elapsed / totalSec) * 100), 100)
      : startup?.progress;

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <UgsciMotion
          variant="startup"
          size={96}
          active={!hasFailed}
          label="UGSci"
          className={styles.logo}
        />

        {waiting ? (
          <div className={styles.waitingClock} role="timer">
            {elapsed}s
          </div>
        ) : (
          <Progress
            type="dashboard"
            percent={percent}
            status={hasFailed ? "exception" : "active"}
            strokeColor="var(--app-accent)"
            trailColor="var(--app-fill-subtle)"
            gapPosition="bottom"
            format={() => (
              <div className={styles.progressLabel}>{`${elapsed}s`}</div>
            )}
            size={160}
            strokeWidth={8}
          />
        )}

        <p
          role={hasFailed ? "alert" : "status"}
          className={`${styles.statusText} ${
            hasFailed ? styles.failedText : ""
          }`}
        >
          {statusText}
        </p>

        {status === "checking" && !statusTextOverride && elapsed >= 10 && (
          <p className={styles.hint}>
            {t(
              "startup.slowStartHint",
              "Starting the local service can take 30 seconds or more on first launch. Keep this window open. You only need to start UGSci once.",
            )}
          </p>
        )}

        {hasFailed && (
          <>
            <p className={styles.hint}>
              {hintText ||
                (status === "error"
                  ? t(
                      "startup.errorHint",
                      "The backend process could not be launched. Check application logs for details.",
                    )
                  : t(
                      "startup.timeoutHint",
                      "Backend failed to start. Please retry, or check application logs for details.",
                    ))}
            </p>
            {errorMessage && (
              <details className={styles.details}>
                <summary className={styles.summary}>
                  {t("startup.errorDetails", "Show error details")}
                </summary>
                <pre className={styles.errorDetails}>{errorMessage}</pre>
              </details>
            )}
            {showRetry && (
              <button
                className={styles.retryButton}
                onClick={onRetry}
                disabled={retryDisabled}
                type="button"
              >
                {retryLabel || t("startup.retry", "Retry")}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
