import { VoiceMeter } from "./VoiceMeter";
import { punctuate } from "./dictation";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { IconButton } from "@agentscope-ai/design";
import { Button, Tooltip, message } from "antd";
import { LoaderCircle, Mic } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { WhisperSpeechButtonRef } from "./WhisperSpeechButton";

interface BrowserRecognition {
  lang: string;
  processLocally?: boolean;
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

interface RecognitionConstructor {
  new (): BrowserRecognition;
  available?: (options: {
    langs: string[];
    processLocally: boolean;
  }) => Promise<string>;
}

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
  { onTranscription: (text: string) => void; onOpenSettings?: () => void }
>(function BrowserSpeechButton({ onTranscription, onOpenSettings }, ref) {
  const { t, i18n } = useTranslation();
  const [phase, setPhase] = useState<"idle" | "listening" | "finishing">(
    "idle",
  );
  const active = useRef<Dictation>();
  const Recognition = getRecognition();
  const language = i18n?.resolvedLanguage || navigator.language;
  const localLanguage = useRef<string>();
  useEffect(() => {
    let current = true;
    localLanguage.current = undefined;
    Recognition?.available?.({ langs: [language], processLocally: true })
      .then((status) => {
        if (current && status === "available") localLanguage.current = language;
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [Recognition, language]);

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
    recognition.lang = language;
    if ("processLocally" in recognition && localLanguage.current === language)
      recognition.processLocally = true;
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
      if (phrases.length)
        onTranscription(
          phrases
            .map(punctuate)
            .join(" ")
            .replace(/([。！？]) (?=\p{Script=Han})/gu, "$1"),
        );
    };
    recognition.onerror = ({ error }) => {
      if (active.current !== dictation || error === "no-speech") return;
      finish(dictation);
      if (error === "aborted" && dictation.stopping) return;
      if (error === "not-allowed") {
        message.error(t("chat.speech.microphoneError"));
        return;
      }
      const causes: Record<string, string> = {
        network: "chat.speech.browserNetwork",
        "audio-capture": "chat.speech.browserCapture",
        "service-not-allowed": "chat.speech.browserService",
        "language-not-supported": "chat.speech.browserLanguage",
      };
      const reason = t(causes[error] ?? "chat.speech.browserFailure", {
        code: error,
      });
      message.error({
        key: "browser-dictation-error",
        duration: 8,
        content: (
          <>
            {reason}{" "}
            {onOpenSettings && (
              <Button
                type="link"
                size="small"
                onClick={() => {
                  message.destroy("browser-dictation-error");
                  onOpenSettings();
                }}
              >
                {t("nav.voiceTranscription")}
              </Button>
            )}
          </>
        ),
      });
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
  }, [Recognition, finish, language, onOpenSettings, onTranscription, stop, t]);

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
  const Icon = phase === "finishing" ? LoaderCircle : Mic;

  return (
    <span data-composer-voice>
      <Tooltip title={label} mouseEnterDelay={0.5}>
        <IconButton
          aria-label={label}
          aria-pressed={phase === "listening"}
          bordered={false}
          icon={phase === "listening" ? <VoiceMeter /> : <Icon size="1em" />}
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
