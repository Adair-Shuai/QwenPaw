import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import BrowserSpeechButton from "./BrowserSpeechButton";

const errorMessage = vi.hoisted(() => vi.fn());

vi.mock("@agentscope-ai/design", () => ({
  IconButton: ({
    icon,
    ...props
  }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: ReactNode }) => (
    <button {...props}>{icon}</button>
  ),
}));
vi.mock("antd", () => ({
  Button: ({ children, onClick }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button onClick={onClick}>{children}</button>
  ),
  Tooltip: ({ children }: { children: ReactNode }) => children,
  message: { error: errorMessage, warning: vi.fn(), destroy: vi.fn() },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

class RecognitionMock {
  static current: RecognitionMock;

  continuous = false;
  interimResults = true;
  onresult?: (event: { resultIndex: number; results: unknown[] }) => void;
  onerror?: (event: { error: string }) => void;
  onend?: () => void;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();

  constructor() {
    RecognitionMock.current = this;
  }

  deliver(transcripts: string[], resultIndex = 0) {
    this.onresult?.({
      resultIndex,
      results: transcripts.map((transcript) =>
        Object.assign([{ transcript }], { isFinal: true }),
      ),
    });
  }
}

const start = () =>
  fireEvent.click(
    screen.getByRole("button", { name: "chat.speech.startRecording" }),
  );
const stop = () =>
  fireEvent.click(
    screen.getByRole("button", { name: "chat.speech.stopRecording" }),
  );

beforeEach(() => {
  errorMessage.mockClear();
  vi.useFakeTimers();
  vi.stubGlobal("SpeechRecognition", RecognitionMock);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("keeps dictation active across phrases and browser pauses until the user stops", () => {
  const onTranscription = vi.fn();
  render(<BrowserSpeechButton onTranscription={onTranscription} />);
  start();
  const recognition = RecognitionMock.current;
  expect(recognition.continuous).toBe(true);
  expect(recognition.interimResults).toBe(false);
  act(() => {
    recognition.deliver(["first phrase"]);
    recognition.deliver(["first phrase", "second phrase"], 1);
    recognition.onerror?.({ error: "no-speech" });
    recognition.onend?.();
    vi.advanceTimersByTime(300);
  });
  expect(recognition.start).toHaveBeenCalledTimes(2);
  stop();
  expect(recognition.stop).toHaveBeenCalledOnce();
  act(() => {
    recognition.deliver(["last phrase"]);
    recognition.onend?.();
    vi.advanceTimersByTime(300);
  });
  expect(onTranscription.mock.calls).toEqual([
    ["first phrase"],
    ["second phrase"],
    ["last phrase"],
  ]);
  expect(recognition.start).toHaveBeenCalledTimes(2);
  expect(
    screen.getByRole("button", { name: "chat.speech.startRecording" }),
  ).toBeEnabled();
});

it("cancels the reconnect and discards late speech when leaving the conversation", () => {
  const onTranscription = vi.fn();
  const view = render(
    <BrowserSpeechButton onTranscription={onTranscription} />,
  );
  start();
  const recognition = RecognitionMock.current;
  act(() => recognition.onend?.());
  view.unmount();
  act(() => {
    vi.advanceTimersByTime(300);
    recognition.deliver(["stale speech"]);
  });
  expect(recognition.start).toHaveBeenCalledOnce();
  expect(onTranscription).not.toHaveBeenCalled();
});

it("shows microphone access errors and waits for an explicit retry", () => {
  render(<BrowserSpeechButton onTranscription={vi.fn()} />);
  start();
  const recognition = RecognitionMock.current;
  act(() => {
    recognition.onerror?.({ error: "not-allowed" });
    recognition.onend?.();
    vi.advanceTimersByTime(300);
  });
  expect(errorMessage).toHaveBeenCalledWith("chat.speech.microphoneError");
  expect(recognition.start).toHaveBeenCalledOnce();
  expect(
    screen.getByRole("button", { name: "chat.speech.startRecording" }),
  ).toBeEnabled();
});

it.each([
  ["network", "browserNetwork"],
  ["audio-capture", "browserCapture"],
  ["service-not-allowed", "browserService"],
  ["language-not-supported", "browserLanguage"],
])("explains %s and links to transcription settings", (error, reason) => {
  const onOpenSettings = vi.fn();
  render(
    <BrowserSpeechButton
      onTranscription={vi.fn()}
      onOpenSettings={onOpenSettings}
    />,
  );
  start();
  act(() => RecognitionMock.current.onerror?.({ error }));
  render(errorMessage.mock.calls[0][0].content);
  expect(screen.getByText("chat.speech." + reason)).toBeVisible();
  fireEvent.click(
    screen.getByRole("button", { name: "nav.voiceTranscription" }),
  );
  expect(onOpenSettings).toHaveBeenCalledOnce();
  start();
  expect(RecognitionMock.current.start).toHaveBeenCalledOnce();
});

it.each([
  ["available", true],
  ["downloadable", false],
])(
  "uses local recognition only for an installed pack (%s)",
  async (status, expected) => {
    class LocalRecognition extends RecognitionMock {
      static available = vi.fn().mockResolvedValue(status);
      processLocally = false;
    }
    vi.stubGlobal("SpeechRecognition", LocalRecognition);
    await act(async () => {
      render(<BrowserSpeechButton onTranscription={vi.fn()} />);
    });
    start();
    expect(LocalRecognition.available).toHaveBeenCalledWith({
      langs: [navigator.language],
      processLocally: true,
    });
    expect((RecognitionMock.current as LocalRecognition).processLocally).toBe(
      expected,
    );
  },
);

it("punctuates Chinese final phrases without duplicating punctuation", () => {
  const receive = vi.fn();
  render(<BrowserSpeechButton onTranscription={receive} />);
  start();
  act(() =>
    RecognitionMock.current.deliver(["你好", "准备好了吗", "开始吧！"]),
  );
  expect(receive).toHaveBeenCalledWith("你好。准备好了吗？开始吧！");
});

it("moves the voice meter with microphone levels and releases it on stop", async () => {
  const release = vi.fn();
  const close = vi.fn(async () => {});
  let volume = 0;
  vi.stubGlobal("navigator", {
    language: "zh-CN",
    mediaDevices: {
      getUserMedia: async () => ({ getTracks: () => [{ stop: release }] }),
    },
  });
  vi.stubGlobal(
    "AudioContext",
    class {
      close = close;
      createMediaStreamSource = () => ({ connect: vi.fn() });
      createAnalyser = () => ({
        getFloatTimeDomainData: (samples: Float32Array) => samples.fill(volume),
      });
    },
  );
  const { container } = render(
    <BrowserSpeechButton onTranscription={vi.fn()} />,
  );
  await act(async () => {
    start();
  });
  const height = () =>
    Number(container.querySelector("rect")?.getAttribute("height"));
  act(() => vi.advanceTimersByTime(100));
  expect(height()).toBe(4);
  volume = 0.1;
  act(() => vi.advanceTimersByTime(100));
  expect(height()).toBeGreaterThan(4);
  stop();
  expect(release).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});
