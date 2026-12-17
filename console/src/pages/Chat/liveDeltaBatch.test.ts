import { afterEach, describe, expect, it, vi } from "vitest";
import Builder from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Builder";
import { batchLiveChatDeltas } from "./liveDeltaBatch";
import { wrapReplayFastForward } from "./replayFastForward";

const delta = (text: string, msg_id = "m1") => ({
  object: "content",
  type: "text",
  delta: true,
  msg_id,
  text,
});
const sequencedDelta = (text: string, sequence_number: unknown) => ({
  ...delta(text),
  sequence_number,
});
function fixture(signal?: AbortSignal, eagerFirstText = false) {
  let source!: ReadableStreamDefaultController<Uint8Array>;
  const cancel = vi.fn();
  const response = new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        source = controller;
      },
      cancel,
    }),
  );
  const reader = batchLiveChatDeltas(
    response,
    signal,
    undefined,
    undefined,
    eagerFirstText,
  ).body!.getReader();
  const raw = (text: string) => source.enqueue(new TextEncoder().encode(text));
  const emit = (...events: object[]) =>
    raw(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""));
  const read = async () => {
    const { value } = await reader.read();
    return JSON.parse(new TextDecoder().decode(value).slice(5).trim());
  };
  return { source, reader, emit, read, raw, cancel };
}

describe("live delta batching", () => {
  afterEach(() => vi.useRealTimers());

  it("delivers the first live text before the batch timer and batches later text", async () => {
    vi.useFakeTimers();
    const stream = fixture(undefined, true);
    stream.emit(delta(""), sequencedDelta("首", 1));
    expect(await stream.read()).toEqual(delta(""));
    expect(await stream.read()).toEqual(sequencedDelta("首", 1));
    stream.emit(sequencedDelta("段", 2), sequencedDelta("文字", 3));
    const later = stream.read();
    await vi.advanceTimersByTimeAsync(50);
    expect(await later).toEqual(sequencedDelta("段文字", 3));
    await stream.reader.cancel();
  });

  it("publishes a single live batch per animation frame and cancels the fallback deadline", async () => {
    vi.useFakeTimers();
    let draw: FrameRequestCallback | undefined;
    const cancel = vi.fn();
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((callback: FrameRequestCallback) => {
        draw = callback;
        return 7;
      }),
    );
    vi.stubGlobal("cancelAnimationFrame", cancel);
    const stream = fixture(undefined, true);
    try {
      stream.emit(sequencedDelta("first", 1));
      expect(await stream.read()).toEqual(sequencedDelta("first", 1));
      stream.emit(sequencedDelta("a", 2), sequencedDelta("b", 3));
      const batch = stream.read();
      await vi.advanceTimersByTimeAsync(0);
      expect(requestAnimationFrame).toHaveBeenCalledOnce();
      expect(draw).toBeTypeOf("function");
      draw?.(17);
      expect(await batch).toEqual(sequencedDelta("ab", 3));
      expect(cancel).toHaveBeenCalledWith(7);
      expect(vi.getTimerCount()).toBe(0);
      stream.emit(sequencedDelta("last", 4));
      const delayed = stream.read();
      await vi.advanceTimersByTimeAsync(50);
      expect(await delayed).toEqual(sequencedDelta("last", 4));
      expect(cancel).toHaveBeenCalledTimes(2);
    } finally {
      await stream.reader.cancel();
      vi.unstubAllGlobals();
    }
  });

  it("backs off late animation frames and resumes live updates without dropping text", async () => {
    vi.useFakeTimers();
    let draw: FrameRequestCallback | undefined;
    const paint = vi.fn((callback: FrameRequestCallback) => {
      draw = callback;
      return 3;
    });
    vi.stubGlobal("requestAnimationFrame", paint);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const stream = fixture(undefined, true);
    try {
      stream.emit(delta("first"));
      await stream.read();
      stream.emit(delta("second"));
      const batch = stream.read();
      await vi.advanceTimersByTimeAsync(35);
      draw?.(35);
      stream.emit(delta(" third"));
      await vi.advanceTimersByTimeAsync(15);
      expect(await batch).toEqual(delta("second third"));
      stream.emit(delta("next"));
      const next = stream.read();
      await vi.advanceTimersByTimeAsync(50);
      expect(await next).toEqual(delta("next"));
      expect(paint).toHaveBeenCalledOnce();
      await vi.advanceTimersByTimeAsync(1200);
      stream.emit(delta("again"));
      const again = stream.read();
      await vi.advanceTimersByTimeAsync(0);
      expect(paint).toHaveBeenCalledTimes(2);
      draw?.(1300);
      expect(await again).toEqual(delta("again"));
    } finally {
      await stream.reader.cancel();
      vi.unstubAllGlobals();
    }
  });

  it("combines contiguous text and keeps the last sequence", async () => {
    vi.useFakeTimers();
    const stream = fixture();
    const next = stream.read();
    stream.emit(
      ...Array.from({ length: 100 }, (_, index) =>
        sequencedDelta("中", index + 1),
      ),
    );
    await vi.advanceTimersByTimeAsync(50);
    expect(await next).toEqual(sequencedDelta("中".repeat(100), 100));
    await stream.reader.cancel();
  });

  it("preserves structural state across message and terminal boundaries", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T00:00:00Z"));
    const initial = {
      object: "response",
      id: "r1",
      status: "in_progress",
      output: [],
    };
    const events = [
      initial,
      {
        object: "message",
        id: "m1",
        type: "message",
        role: "assistant",
        content: [],
      },
      sequencedDelta("first", 1),
      sequencedDelta(" second", 2),
      { object: "message", id: "tool", type: "plugin_call", content: [] },
      {
        object: "content",
        msg_id: "tool",
        type: "data",
        delta: true,
        data: { input: "pwd" },
      },
      sequencedDelta(" third", 3),
      { type: "turn_usage", usage: { total_tokens: 12 } },
      { ...initial, status: "completed" },
    ];
    const stream = fixture();
    stream.emit(...events);
    stream.source.close();
    const received = [];
    for (;;) {
      const { done, value } = await stream.reader.read();
      if (done) break;
      received.push(JSON.parse(new TextDecoder().decode(value).slice(5)));
    }
    const materialize = (items: object[]) => {
      const builder = new Builder(initial as never);
      for (const item of items) {
        if (!("type" in item && item.type === "turn_usage"))
          builder.handle(item as never);
      }
      return JSON.parse(
        JSON.stringify(builder.data, (name, value) =>
          name === "sequence_number" ? undefined : value,
        ),
      );
    };
    expect(materialize(received)).toEqual(materialize(events));
    expect(received).toHaveLength(events.length - 1);
    expect(received[received.length - 1].status).toBe("completed");

    const distinct = fixture();
    const distinctEvents = [
      delta("a"),
      delta("b", "m2"),
      { ...delta("c"), index: 1 },
      { ...delta("d"), index: 2 },
    ];
    distinct.emit(...distinctEvents);
    distinct.source.close();
    for (const event of distinctEvents)
      expect(await distinct.read()).toEqual(event);
    expect((await distinct.reader.read()).done).toBe(true);
  });

  it.each([
    ["gap", 1, 3],
    ["duplicate", 2, 2],
    ["backwards", 3, 2],
    ["zero", 0, 1],
    ["negative", -1, 1],
    ["fraction", 1.5, 2],
    ["unsafe", Number.MAX_SAFE_INTEGER + 1, Number.MAX_SAFE_INTEGER + 2],
    ["non-number", "1", 2],
    ["invalid pair", "invalid", "invalid"],
    ["missing first", undefined, 2],
    ["missing second", 1, undefined],
  ])("keeps %s sequence boundaries", async (_name, first, second) => {
    const stream = fixture();
    const events = [
      sequencedDelta("a", first),
      sequencedDelta("b", second),
    ].map((event) => {
      if (event.sequence_number === undefined) delete event.sequence_number;
      return event;
    });
    stream.emit(...events);
    stream.source.close();

    expect(await stream.read()).toEqual(events[0]);
    expect(await stream.read()).toEqual(events[1]);
    expect((await stream.reader.read()).done).toBe(true);
  });

  it("preserves sequence boundaries after replay fast-forward", async () => {
    let source!: ReadableStreamDefaultController<Uint8Array>;
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          source = controller;
        },
      }),
    );
    const encode = (...events: object[]) =>
      events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
    const batched = batchLiveChatDeltas(wrapReplayFastForward(response, 5000));
    source.enqueue(
      new TextEncoder().encode(
        encode(sequencedDelta("a", 1), sequencedDelta("b", 2)) +
          'data: {"type": "replay_end"}\n\n',
      ),
    );
    source.enqueue(new TextEncoder().encode(encode(sequencedDelta("d", 4))));
    source.close();

    const output = await new Response(batched.body).text();
    expect(output).toBe(
      `data: ${JSON.stringify(sequencedDelta("ab", 2))}\n\n` +
        `data: ${JSON.stringify(sequencedDelta("d", 4))}\n\n`,
    );
    expect(output).not.toContain("replay_end");
  });

  it("bounds UTF-8 bytes and flushes on EOF", async () => {
    const stream = fixture();
    const text = "中".repeat(12000);
    stream.emit(delta(text), delta(text));
    stream.source.close();
    expect(await stream.read()).toEqual(delta(text));
    expect(await stream.read()).toEqual(delta(text));
  });

  it("handles split CRLF and preserves named SSE frames", async () => {
    const stream = fixture();
    stream.raw(`data: ${JSON.stringify(delta("a"))}\r\n\r`);
    stream.raw("\nevent: checkpoint\r\nid: 42\r\ndata: {}\r\n\r\n");
    expect(await stream.read()).toEqual(delta("a"));
    const result = await stream.reader.read();
    expect(new TextDecoder().decode(result.value)).toBe(
      "event: checkpoint\nid: 42\ndata: {}\n\n",
    );
    await stream.reader.cancel();
  });

  it.each([false, true])(
    "preserves received frames on abort with backpressure=%s",
    async (backpressure) => {
      vi.useFakeTimers();
      const abort = new AbortController();
      const stream = fixture(abort.signal);
      if (backpressure)
        stream.emit({ object: "response", output: [] }, delta("received"));
      else stream.emit(delta("received"));
      await vi.advanceTimersByTimeAsync(10);
      abort.abort();
      if (backpressure)
        expect(await stream.read()).toEqual({ object: "response", output: [] });
      expect(await stream.read()).toEqual(delta("received"));
      await expect(stream.reader.read()).rejects.toMatchObject({
        name: "AbortError",
      });
      await vi.advanceTimersByTimeAsync(100);
      expect(stream.cancel).toHaveBeenCalledOnce();
    },
  );

  it("propagates upstream errors", async () => {
    const stream = fixture();
    stream.source.error(new Error("transport failed"));
    await expect(stream.reader.read()).rejects.toThrow("transport failed");
  });

  it.each([false, true])(
    "delivers complete received text before a transport failure with backpressure=%s",
    async (backpressure) => {
      vi.useFakeTimers();
      const stream = fixture();
      const header = { object: "response", id: "r", status: "in_progress" };
      const failure = new TypeError("connection lost");
      if (backpressure) stream.emit(header);
      stream.emit(sequencedDelta("已收", 1), sequencedDelta("到", 2));
      stream.raw('data: {"text":"未收完整');
      await vi.advanceTimersByTimeAsync(1);
      if (backpressure) expect(await stream.read()).toEqual(header);
      await vi.advanceTimersByTimeAsync(1);
      stream.source.error(failure);
      expect(await stream.read()).toEqual(sequencedDelta("已收到", 2));
      await expect(stream.reader.read()).rejects.toBe(failure);
      expect(vi.getTimerCount()).toBe(0);
    },
  );
});
