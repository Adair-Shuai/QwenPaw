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
  Tooltip: ({ children }: { children: ReactNode }) => children,
  message: { error: errorMessage, warning: vi.fn() },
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
