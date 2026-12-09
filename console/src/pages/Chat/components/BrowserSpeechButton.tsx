import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { IconButton } from "@agentscope-ai/design";
import { Tooltip, message } from "antd";
import { LoaderCircle, Mic, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { WhisperSpeechButtonRef } from "./WhisperSpeechButton";

interface BrowserRecognition {
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((event: {
        resultIndex: number;
        results: SpeechRecognitionResultList;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type RecognitionConstructor = new () => BrowserRecognition;

function getRecognition() {
  const browser = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

interface Dictation {
  recognition: BrowserRecognition;
  stopping: boolean;
  retryTimer?: number;
  limitTimer?: number;
}

const MAX_DURATION_MS = 5 * 60 * 1000;
const RESTART_DELAY_MS = 250;

const BrowserSpeechButton = forwardRef<
  WhisperSpeechButtonRef,
  { onTranscription: (text: string) => void }
>(function BrowserSpeechButton({ onTranscription }, ref) {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<"idle" | "listening" | "finishing">(
    "idle",
  );
  const active = useRef<Dictation>();
  const Recognition = getRecognition();

  const finish = useCallback((dictation: Dictation) => {
    if (active.current !== dictation) return;
    active.current = undefined;
    window.clearTimeout(dictation.limitTimer);
    window.clearTimeout(dictation.retryTimer);
    setPhase("idle");
  }, []);

  const stop = useCallback(
    (dictation: Dictation) => {
      if (dictation.stopping) return;
      dictation.stopping = true;
      window.clearTimeout(dictation.limitTimer);
      if (dictation.retryTimer !== undefined) {
        finish(dictation);
        return;
      }
      setPhase("finishing");
      try {
        dictation.recognition.stop();
      } catch {
        finish(dictation);
      }
    },
    [finish],
  );

  const toggleRecording = useCallback(() => {
    if (active.current) {
      stop(active.current);
      return;
    }
    if (!Recognition) return;

    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    const dictation: Dictation = { recognition, stopping: false };
    const start = () => {
      dictation.retryTimer = undefined;
      try {
        recognition.start();
      } catch {
        finish(dictation);
        message.error(t("chat.speech.microphoneError"));
      }
    };
    recognition.onresult = ({ resultIndex, results }) => {
      if (active.current !== dictation) return;
      const phrases: string[] = [];
      for (let index = resultIndex; index < results.length; index++) {
        const result = results[index];
        const phrase = result?.isFinal && result[0]?.transcript.trim();
        if (phrase) phrases.push(phrase);
      }
      if (phrases.length) onTranscription(phrases.join(" "));
    };
    recognition.onerror = ({ error }) => {
      if (active.current !== dictation || error === "no-speech") return;
      finish(dictation);
      if (error === "aborted" && dictation.stopping) return;
      const microphoneFailure = [
        "not-allowed",
        "service-not-allowed",
        "audio-capture",
      ].includes(error);
      message.error(
        t(
          microphoneFailure
            ? "chat.speech.microphoneError"
            : "chat.speech.transcriptionFailed",
        ),
      );
    };
    recognition.onend = () => {
      if (active.current !== dictation) return;
      if (dictation.stopping) {
        finish(dictation);
        return;
      }
      // Browsers can close a continuous recognition session during a pause.
      dictation.retryTimer = window.setTimeout(start, RESTART_DELAY_MS);
    };

    active.current = dictation;
    setPhase("listening");
    dictation.limitTimer = window.setTimeout(() => {
      message.warning(
        t("chat.speech.recordingTooLong", { limit: MAX_DURATION_MS / 1000 }),
      );
      stop(dictation);
    }, MAX_DURATION_MS);
    start();
  }, [Recognition, finish, onTranscription, stop, t]);

  useImperativeHandle(
    ref,
    () => ({
      toggleRecording,
      isRecording: () => phase === "listening",
      isLoading: () => phase === "finishing",
    }),
    [phase, toggleRecording],
  );

  useEffect(
    () => () => {
      const dictation = active.current;
      if (!dictation) return;
      active.current = undefined;
      window.clearTimeout(dictation.limitTimer);
      window.clearTimeout(dictation.retryTimer);
      if (dictation.retryTimer === undefined) dictation.recognition.abort();
    },
    [],
  );

  if (!Recognition) return null;
  const label = t(
    phase === "finishing"
      ? "chat.speech.transcribing"
      : phase === "listening"
      ? "chat.speech.stopRecording"
      : "chat.speech.startRecording",
  );
  const Icon =
    phase === "finishing" ? LoaderCircle : phase === "listening" ? Square : Mic;

  return (
    <span data-composer-voice>
      <Tooltip title={label} mouseEnterDelay={0.5}>
        <IconButton
          aria-label={label}
          aria-pressed={phase === "listening"}
          bordered={false}
          icon={<Icon size="1em" />}
          onClick={toggleRecording}
          disabled={phase === "finishing"}
          style={{
            color: phase !== "idle" ? "var(--app-accent-text)" : undefined,
          }}
        />
      </Tooltip>
    </span>
  );
});

export default BrowserSpeechButton;
