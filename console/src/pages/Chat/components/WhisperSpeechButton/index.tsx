import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
} from "react";
import { IconButton } from "@agentscope-ai/design";
import { Mic as SparkMicLine } from "lucide-react";
import { Tooltip, message } from "antd";
import { deepSeekRecording } from "./deepSeekRecording";
import { LoaderCircle as LoadingOutlined } from "lucide-react";
import { useTranslation } from "react-i18next";
import { agentApi, TranscriptionError } from "@/api/modules/agent";
import { useUploadLimitStore } from "@/stores/uploadLimitStore";

const MAX_RECORDING_DURATION_MS = 5 * 60 * 1000; // 5 minutes

export interface WhisperSpeechButtonRef {
  toggleRecording: () => void;
  isRecording: () => boolean;
  isLoading: () => boolean;
}

interface WhisperSpeechButtonProps {
  disabled?: boolean;
  provider?: string;
  onTranscription: (text: string) => void;
}

// Original recording icon animation from @agentscope-ai/chat
const SIZE = 1000;
const COUNT = 4;
const RECT_WIDTH = 140;
const RECT_RADIUS = RECT_WIDTH / 2;
const RECT_HEIGHT_MIN = 250;
const RECT_HEIGHT_MAX = 500;
const DURATION = 0.8;

const RecordingIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox={`0 0 ${SIZE} ${SIZE}`}
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    style={{
      color: "var(--app-accent-text)",
      height: "1.2em",
      width: "1.2em",
      verticalAlign: "top",
    }}
  >
    <title>Speech Recording</title>
    {Array.from({ length: COUNT }).map((_, index) => {
      const dest = (SIZE - RECT_WIDTH * COUNT) / (COUNT - 1);
      const x = index * (dest + RECT_WIDTH);
      const yMin = SIZE / 2 - RECT_HEIGHT_MIN / 2;
      const yMax = SIZE / 2 - RECT_HEIGHT_MAX / 2;

      return (
        <rect
          fill="currentColor"
          rx={RECT_RADIUS}
          ry={RECT_RADIUS}
          height={RECT_HEIGHT_MIN}
          width={RECT_WIDTH}
          x={x}
          y={yMin}
          key={index}
        >
          <animate
            attributeName="height"
            values={`${RECT_HEIGHT_MIN}; ${RECT_HEIGHT_MAX}; ${RECT_HEIGHT_MIN}`}
            keyTimes="0; 0.5; 1"
            dur={`${DURATION}s`}
            begin={`${(DURATION / COUNT) * index}s`}
            repeatCount="indefinite"
          />
          <animate
            attributeName="y"
            values={`${yMin}; ${yMax}; ${yMin}`}
            keyTimes="0; 0.5; 1"
            dur={`${DURATION}s`}
            begin={`${(DURATION / COUNT) * index}s`}
            repeatCount="indefinite"
          />
        </rect>
      );
    })}
  </svg>
);

const WhisperSpeechButton = forwardRef<
  WhisperSpeechButtonRef,
  WhisperSpeechButtonProps
>(({ disabled, provider, onTranscription }, ref) => {
  const { t } = useTranslation();
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const internalRecordingRef = useRef(false);
  const recordingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mounted = useRef(true);
  const requesting = useRef(false);
  const [retryFile, setRetryFile] = useState<File | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recordingTimerRef.current) clearTimeout(recordingTimerRef.current);
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        if (recorder.state === "recording") recorder.stop();
        recorder.stream?.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const submitRecording = useCallback(
    async (blob: Blob, retry?: File) => {
      if (!mounted.current) return;
      setLoading(true);
      let file = retry;
      try {
        if (provider === "deepseek_asr" && !file)
          file = await deepSeekRecording(blob);
        if (!mounted.current) return;
        const result = await agentApi.transcribeAudio(file ?? blob, provider);
        if (!mounted.current) return;
        setRetryFile(null);
        if (result.text) onTranscription(result.text);
        else if (provider === "deepseek_asr")
          message.info(t("voiceTranscription.deepseekNoSpeech"));
      } catch (err) {
        if (!mounted.current) return;
        const code = err instanceof TranscriptionError ? err.code : undefined;
        if (file && code !== "ASR_PROVIDER_CHANGED") setRetryFile(file);
        if (code === "ASR_CREDENTIALS")
          message.error(t("voiceTranscription.deepseekKey"));
        else if (code === "ASR_UNAVAILABLE")
          message.error(t("voiceTranscription.deepseekUnavailable"));
        else if (code === "ASR_BALANCE")
          message.error(t("voiceTranscription.deepseekBalance"));
        else if (code === "ASR_FORMAT")
          message.error(t("voiceTranscription.deepseekFormat"));
        else if (code === "ASR_PROVIDER_CHANGED")
          message.warning(t("voiceTranscription.providerChanged"));
        else if (code === "TRANSCRIPTION_DISABLED")
          message.warning(t("chat.speech.transcriptionDisabled"));
        else if (code === "FILE_TOO_LARGE") {
          const limit = useUploadLimitStore.getState().uploadMaxSizeMb;
          message.error(
            t("chat.speech.fileTooLarge", {
              size: ((file ?? blob).size / 1024 / 1024).toFixed(1),
              limit: limit ?? "?",
            }),
          );
        } else message.error(t("chat.speech.transcriptionFailed"));
      } finally {
        if (mounted.current) setLoading(false);
      }
    },
    [provider, onTranscription, t],
  );

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && internalRecordingRef.current) {
      mediaRecorderRef.current.stop();
      internalRecordingRef.current = false;
      setRecording(false);
    }
  }, []);

  const startRecording = useCallback(async () => {
    if (internalRecordingRef.current || requesting.current || loading) return;
    requesting.current = true;
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recordingStream = stream;
      if (!mounted.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      setRetryFile(null);
      const preferredType = ["audio/webm", "audio/mp4"].find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const recorder = preferredType
        ? new MediaRecorder(stream, { mimeType: preferredType })
        : new MediaRecorder(stream);
      const mimeType = recorder.mimeType || preferredType;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        recordingStream.getTracks().forEach((track) => track.stop());
        if (recordingTimerRef.current) {
          clearTimeout(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        const blob = new Blob(chunksRef.current, { type: mimeType });

        // File size validation
        const sizeMb = blob.size / 1024 / 1024;
        const uploadLimit = useUploadLimitStore.getState().uploadMaxSizeMb;
        if (uploadLimit !== null && sizeMb > uploadLimit) {
          message.error(
            t("chat.speech.fileTooLarge", {
              size: sizeMb.toFixed(1),
              limit: uploadLimit,
            }),
          );
          return;
        }

        await submitRecording(blob);
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      internalRecordingRef.current = true;
      setRecording(true);

      // Auto-stop after max duration
      recordingTimerRef.current = setTimeout(() => {
        if (internalRecordingRef.current) {
          message.warning(
            t("chat.speech.recordingTooLong", {
              limit: MAX_RECORDING_DURATION_MS / 1000,
            }),
          );
          stopRecording();
        }
      }, MAX_RECORDING_DURATION_MS);
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop());
      if (!mounted.current) return;
      console.error("Microphone access error:", err);
      const name = err instanceof Error ? err.name : "";
      const reason = !window.isSecureContext
        ? t("chat.speech.microphoneSecureContext")
        : name === "NotAllowedError"
        ? t("chat.speech.microphoneDenied")
        : name === "NotFoundError"
        ? t("chat.speech.microphoneMissing")
        : name === "NotReadableError"
        ? t("chat.speech.microphoneBusy")
        : err instanceof Error
        ? err.message
        : "";
      message.error(
        [t("chat.speech.microphoneError"), reason].filter(Boolean).join(" · "),
      );
    } finally {
      requesting.current = false;
    }
  }, [submitRecording, t, loading, stopRecording]);

  const toggleRecording = useCallback(() => {
    if (loading) return;
    if (internalRecordingRef.current) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [loading, startRecording, stopRecording]);

  // Expose methods via ref
  useImperativeHandle(
    ref,
    () => ({
      toggleRecording,
      isRecording: () => internalRecordingRef.current,
      isLoading: () => loading,
    }),
    [toggleRecording, loading],
  );

  const isDisabled = disabled || loading;
  const accessibleLabel = loading
    ? t("chat.speech.transcribing")
    : recording
    ? t("chat.speech.stopRecording")
    : t("chat.speech.startRecording");

  return (
    <>
      {retryFile && (
        <button
          type="button"
          disabled={loading}
          onClick={() => void submitRecording(retryFile, retryFile)}
        >
          {t("common.retry")}
        </button>
      )}
      <Tooltip title={accessibleLabel} mouseEnterDelay={0.5}>
        <IconButton
          aria-label={accessibleLabel}
          bordered={false}
          icon={
            loading ? (
              <LoadingOutlined size="1em" style={{ fontSize: "1.2em" }} />
            ) : recording ? (
              <RecordingIcon />
            ) : (
              <SparkMicLine size="1em" />
            )
          }
          onClick={toggleRecording}
          disabled={isDisabled}
          style={{
            color: recording || loading ? "var(--app-accent-text)" : undefined,
          }}
        />
      </Tooltip>
    </>
  );
});

WhisperSpeechButton.displayName = "WhisperSpeechButton";

export default WhisperSpeechButton;
