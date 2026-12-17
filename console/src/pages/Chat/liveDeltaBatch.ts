const RENDER_INTERVAL_MS = 50;
const MAX_DELTA_BYTES = 64 * 1024;
const isSequence = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

/** The current direct transport only. Detaching never sends a server stop. */
export interface LiveChatStreamActivity {
  lastFrameAt: number;
  revision: number;
  detach?: () => void;
}

/** Coalesce text only; structural events retain their original ordering. */
export function batchLiveChatDeltas(
  response: Response,
  signal?: AbortSignal,
  interval = RENDER_INTERVAL_MS,
  activity?: LiveChatStreamActivity,
  eagerFirstText = false,
): Response {
  if (!response.body || !response.ok) return response;
  const reader = response.body.getReader();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let buffer = "";
  let pending: Record<string, unknown> | undefined;
  let identity: string | undefined;
  let bytes = 0;
  // Direct sends can publish once per paint. A deadline still drains
  // background tabs, and replay keeps its coarser batching interval.
  const paintLive =
    eagerFirstText && typeof requestAnimationFrame === "function";
  let frameId: number | undefined;
  let nextPaintAt = 0;
  let previousPaint: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let failure: { reason: unknown } | undefined;
  let resume: (() => void) | undefined;
  let abort: () => void = () => undefined;
  const cancelFlush = () => {
    if (frameId !== undefined) cancelAnimationFrame(frameId);
    frameId = undefined;
    clearTimeout(timer);
    timer = undefined;
  };
  const cleanup = () => {
    if (activity) activity.detach = undefined;
    cancelFlush();
    pending = undefined;
    signal?.removeEventListener("abort", abort);
    resume?.();
    resume = undefined;
  };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const emit = (frame: string) => {
        if (!closed) controller.enqueue(encoder.encode(`${frame}\n\n`));
      };
      const flush = () => {
        cancelFlush();
        if (pending && !closed) emit(`data: ${JSON.stringify(pending)}`);
        pending = undefined;
        identity = undefined;
        bytes = 0;
      };
      const handle = (frame: string) => {
        // Preserve SSE ids, named events and comments verbatim. They can
        // carry replay/transport semantics that must not be merged away.
        const lines = frame.split("\n");
        let event: Record<string, unknown> | undefined;
        if (lines.length === 1 && lines[0].startsWith("data:")) {
          try {
            event = JSON.parse(lines[0].slice(5));
          } catch {
            // Malformed or non-JSON frames belong to the existing parser.
          }
        }
        if (activity && event?.object && event.type !== "heartbeat") {
          activity.lastFrameAt = performance.now();
          activity.revision++;
          if (
            event.object === "response" &&
            (event.status === "completed" ||
              event.status === "failed" ||
              event.status === "canceled" ||
              event.status === "cancelled")
          )
            activity.detach = undefined;
        }
        if (
          !event ||
          event.object !== "content" ||
          event.type !== "text" ||
          event.delta !== true ||
          typeof event.msg_id !== "string" ||
          typeof event.text !== "string"
        ) {
          flush();
          emit(frame);
          return;
        }
        if (eagerFirstText && event.text.length > 0) {
          eagerFirstText = false;
          flush();
          emit(frame);
          return;
        }
        const { text, sequence_number, ...fields } = event;
        const key = JSON.stringify(
          Object.keys(fields)
            .sort()
            .map((name) => [name, fields[name]]),
        );
        const size = encoder.encode(text).byteLength;
        const continues =
          pending === undefined ||
          (!("sequence_number" in event) && !("sequence_number" in pending)) ||
          (isSequence(sequence_number) &&
            isSequence(pending.sequence_number) &&
            sequence_number === pending.sequence_number + 1);
        if (key !== identity || !continues || bytes + size > MAX_DELTA_BYTES)
          flush();
        if (size >= MAX_DELTA_BYTES) {
          emit(frame);
          return;
        }
        if (pending) {
          pending.text = String(pending.text) + text;
          if ("sequence_number" in event)
            pending.sequence_number = sequence_number;
        } else pending = { ...event };
        identity = key;
        bytes += size;
        if (timer === undefined) {
          timer = setTimeout(flush, interval);
          if (paintLive && performance.now() >= nextPaintAt) {
            const queuedAt = performance.now();
            frameId = requestAnimationFrame(() => {
              const now = performance.now();
              // Under pressure a render can consume several frames. Leave
              // the deadline in charge while the main thread catches up.
              const gap = previousPaint === undefined ? 0 : now - previousPaint;
              if (now - queuedAt > 24 || (gap > 32 && gap < 250)) {
                nextPaintAt = now + 1200;
                previousPaint = undefined;
                frameId = undefined;
                return;
              }
              previousPaint = now;
              flush();
            });
          }
        }
      };
      const failAfterReceivedFrames = (reason: unknown) => {
        if (closed) return;
        // Keep complete events even if the transport fails between paints.
        // The unfinished tail has no SSE boundary and must not reach the SDK.
        let boundary: RegExpExecArray | null;
        while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
          const frame = buffer.slice(0, boundary.index).replace(/\r\n/g, "\n");
          buffer = buffer.slice(boundary.index + boundary[0].length);
          handle(frame);
        }
        flush();
        failure = { reason };
        closed = true;
        cleanup();
        // error() discards the stream queue. Wait for the SDK to drain it.
        if ((controller.desiredSize ?? 0) > 0) controller.error(reason);
      };
      abort = () => {
        failAfterReceivedFrames(
          signal?.reason ?? new DOMException("Aborted", "AbortError"),
        );
        void reader.cancel().catch(() => undefined);
      };
      if (activity) {
        activity.lastFrameAt = performance.now();
        activity.detach = () => {
          if (closed) return;
          // A matching saved reply supersedes the partial live response.
          // End this reader without manufacturing a successful terminal.
          flush();
          closed = true;
          cleanup();
          controller.close();
          void reader.cancel().catch(() => undefined);
        };
      }
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) {
        abort();
        return;
      }
      void (async () => {
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (closed) return;
            buffer += decoder.decode(value, { stream: !done });
            let boundary: RegExpExecArray | null;
            while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
              const frame = buffer
                .slice(0, boundary.index)
                .replace(/\r\n/g, "\n");
              buffer = buffer.slice(boundary.index + boundary[0].length);
              handle(frame);
              // Stop consuming upstream while the SDK is busy rendering.
              if ((controller.desiredSize ?? 0) <= 0) {
                await new Promise<void>((resolve) => {
                  resume = resolve;
                });
                if (closed) return;
              }
            }
            if (done) break;
          }
          if (buffer.trim()) handle(buffer.replace(/\r\n/g, "\n"));
          flush();
          closed = true;
          controller.close();
        } catch (error) {
          failAfterReceivedFrames(error);
        } finally {
          cleanup();
          await reader.cancel().catch(() => undefined);
        }
      })();
    },
    pull(controller) {
      if (failure) {
        if ((controller.desiredSize ?? 0) > 0) controller.error(failure.reason);
        return;
      }
      resume?.();
      resume = undefined;
    },
    cancel(reason) {
      closed = true;
      cleanup();
      return reader.cancel(reason);
    },
  });
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}
