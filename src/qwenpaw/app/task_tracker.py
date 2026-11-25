# -*- coding: utf-8 -*-
"""Task tracker for background runs: streaming, reconnect, multi-subscriber.

``run_key`` is typically ``ChatSpec.id`` (chat_id). Per run: task, queues,
event buffer. Reconnects get buffer replay + new events. Cleanup when task
completes.
"""

from __future__ import annotations

import asyncio
import json
import logging
import weakref
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import (
    Any,
    AsyncGenerator,
    AsyncIterator,
    Awaitable,
    Callable,
    Literal,
    Optional,
)
from uuid import uuid4

logger = logging.getLogger(__name__)

_SENTINEL = None

# Indirection so tests can simulate a failing task creation without
# patching the process-wide ``asyncio`` module.
_create_task = asyncio.create_task

# Emitted to reconnect subscribers right after the buffered events, so
# the client can render the replayed part instantly (no token-by-token
# re-animation) and switch to live streaming afterwards.
REPLAY_END_SSE = f"data: {json.dumps({'type': 'replay_end'})}\n\n"


def response_outcome(
    object_type: object,
    status: object,
    error: object,
) -> Literal["completed", "failed", "cancelled"] | None:
    """Classify terminal responses and stream errors."""
    if error:
        return "failed"
    if object_type != "response":
        return None
    if status == "completed":
        return "completed"
    if status == "cancelled":
        return "cancelled"
    if status == "failed":
        return "failed"
    return None


def _has_successful_response(events: list[str]) -> bool:
    """Require a successful response terminal, not just message completion."""
    for sse in reversed(events):
        for line in reversed(sse.splitlines()):
            if not line.startswith(f"data:"):
                continue
            try:
                event = json.loads(line.removeprefix(f"data:"))
            except json.JSONDecodeError:
                continue
            if not isinstance(event, dict):
                continue
            outcome = response_outcome(
                event.get("object"),
                event.get("status"),
                event.get("error"),
            )
            if outcome is not None:
                return outcome == "completed"
    return False


@dataclass
class _RunState:
    """Per-run state (task, queues, buffer) on the owning event loop."""

    task: asyncio.Future
    queues: list[asyncio.Queue] = field(default_factory=list)
    buffer: list[str] = field(default_factory=list)
    start_time: Optional[datetime] = None
    finish_time: Optional[datetime] = None
    owner: object | None = None
    channel_id: str | None = None
    stream_done: asyncio.Event = field(default_factory=asyncio.Event)
    run_id: str = field(default_factory=lambda: uuid4().hex)
    steering: Any = None
    channel_handoff_safe: bool = False


async def _broadcast_stream(
    tracker_ref: weakref.ReferenceType[TaskTracker],
    run: _RunState,
    stream: AsyncIterator[str],
) -> None:
    try:
        async for sse in stream:
            tracker = tracker_ref()
            if tracker is None:
                return
            async with tracker.lock:
                run.buffer.append(sse)
                for queue in run.queues:
                    queue.put_nowait(sse)
    finally:
        # Cancellation while broadcasting leaves an async generator
        # suspended at yield. Release its plugin custody before host
        # completion persistence starts.
        close = getattr(stream, "aclose", None)
        if close is not None:
            await close()


class TaskTracker:
    """Per-agent tracker: run_key -> RunState.

    Async operations use _lock; synchronous background admission and cleanup
    cannot yield. Producer broadcasts under lock.
    Subscribers use unbounded per-connection queues; disconnect removes them
    via :meth:`detach_subscriber`. A workspace reload reuses the same tracker
    so active runs remain reconnectable.
    """

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._runs: dict[str, _RunState] = {}
        self._global_last_run_at: Optional[datetime] = None
        self._global_last_finish_at: Optional[datetime] = None

    @property
    def lock(self) -> asyncio.Lock:
        return self._lock

    def start_background_task(
        self,
        run_key: str,
        start: Callable[[], asyncio.Task],
    ) -> asyncio.Task:
        """Admit and track an externally owned task on the current loop.

        Registration is synchronous so admission cannot race an idle check.
        The caller must keep the task alive until its resources settle.
        """
        state = self._runs.get(run_key)
        if state is not None and not state.task.done():
            raise ValueError(f"Task is already tracked: {run_key}")
        task = start()
        state = _RunState(task=task)
        self._runs[run_key] = state

        def finished(completed):
            if self._runs.get(run_key) is state:
                for queue in state.queues:
                    queue.put_nowait(_SENTINEL)
                self._runs.pop(run_key)

        task.add_done_callback(finished)
        return task

    async def get_status(self, run_key: str) -> str:
        """Return ``'idle'`` or ``'running'``."""
        async with self._lock:
            state = self._runs.get(run_key)
        if state is None or state.task.done():
            return "idle"
        return "running"

    async def get_steering_state(self, run_key: str) -> tuple[str | None, Any]:
        """Return the exact execution identity, never a next-turn identity."""
        async with self._lock:
            run = self._runs.get(run_key)
            if run is None or run.task.done() or run.stream_done.is_set():
                return None, None
            return run.run_id, run.steering

    @asynccontextmanager
    async def steering_state_guard(self, run_key: str):
        """Hold a run identity stable during durable receipt recovery.

        Lock order is tracker before controller. Consumption only acquires
        the controller lock, so waiting for a checkpoint cannot deadlock.
        """
        async with self._lock:
            run = self._runs.get(run_key)
            if run is None or run.task.done() or run.stream_done.is_set():
                yield None, None
            else:
                yield run.run_id, run.steering

    async def get_global_status(self) -> dict:
        """Get global agent status summary.

        Returns:
            dict with keys:
                - status: 'idle' | 'running'
                - running_task_count: int
                - last_run_at: Optional[datetime]
                - last_finish_at: Optional[datetime]
        """
        async with self._lock:
            running_count = sum(
                1 for state in self._runs.values() if not state.task.done()
            )
            status = "running" if running_count > 0 else "idle"

            return {
                "status": status,
                "running_task_count": running_count,
                "last_run_at": self._global_last_run_at,
                "last_finish_at": self._global_last_finish_at,
            }

    async def has_active_tasks(self) -> bool:
        """Check if any tasks are currently running.

        Returns:
            bool: True if any tasks are active, False otherwise
        """
        async with self._lock:
            for state in self._runs.values():
                if not state.task.done():
                    return True
            return False

    async def has_active_tasks_excluding(
        self,
        excluded_task: asyncio.Future | None,
    ) -> bool:
        """Check for active tasks other than ``excluded_task``."""
        async with self._lock:
            return any(
                not state.task.done() and state.task is not excluded_task
                for state in self._runs.values()
            )

    async def list_active_tasks(self) -> list[str]:
        """List all currently running task keys.

        Returns:
            list[str]: List of active run_keys
        """
        async with self._lock:
            return [
                run_key
                for run_key, state in self._runs.items()
                if not state.task.done()
            ]

    async def snapshot_active_tasks(
        self,
        owner: object | None = None,
        channel_id: str | None = None,
        *,
        channel_handoff: bool = False,
    ) -> dict[str, asyncio.Future]:
        """Snapshot active tasks; handoff omits only dynamically routed runs.

        The omission affects this drain snapshot, never tracking or stopping.
        """
        async with self._lock:
            return {
                run_key: state.task
                for run_key, state in self._runs.items()
                if not state.task.done()
                and (owner is None or state.owner is owner)
                and (channel_id is None or state.channel_id == channel_id)
                and not (channel_handoff and state.channel_handoff_safe)
            }

    async def wait_channel_streams_done(
        self,
        *,
        owner: object,
        channel_id: str,
        timeout: float,
        channel_handoff: bool = False,
    ) -> bool:
        """Drain channel resources while host persistence finishes.

        Host persistence can finish separately from the channel stream.
        """
        async with self._lock:
            streams = [
                state.stream_done
                for state in self._runs.values()
                if state.owner is owner
                and state.channel_id == channel_id
                and not state.stream_done.is_set()
                and not (channel_handoff and state.channel_handoff_safe)
            ]
        if not streams:
            return True
        try:
            await asyncio.wait_for(
                asyncio.gather(*(event.wait() for event in streams)),
                timeout=timeout,
            )
        except asyncio.TimeoutError:
            return False
        return True

    async def wait_tasks_done(
        self,
        tasks: list[asyncio.Future],
        timeout: float = 300.0,
    ) -> bool:
        """Wait for a fixed task snapshot without cancelling on timeout."""
        if not tasks:
            return True

        async def _wait_snapshot() -> None:
            await asyncio.gather(
                *(asyncio.shield(task) for task in tasks),
                return_exceptions=True,
            )

        try:
            await asyncio.wait_for(_wait_snapshot(), timeout=timeout)
            return True
        except asyncio.TimeoutError:
            return False

    async def wait_all_done(self, timeout: float = 300.0) -> bool:
        """Wait for all active tasks to complete.

        Args:
            timeout: Maximum time to wait in seconds (default: 300s = 5min)

        Returns:
            bool: True if all tasks completed, False if timeout occurred
        """

        async def _wait_loop() -> None:
            while await self.has_active_tasks():
                await asyncio.sleep(0.5)

        try:
            await asyncio.wait_for(_wait_loop(), timeout=timeout)
            return True
        except asyncio.TimeoutError:
            return False

    async def attach(self, run_key: str) -> asyncio.Queue | None:
        """Attach to an existing run.

        Returns a new queue pre-filled with the event buffer plus a
        ``replay_end`` marker, or ``None`` if no run is active for
        *run_key*.
        """
        async with self._lock:
            state = self._runs.get(run_key)
            if state is None or state.task.done():
                return None
            q: asyncio.Queue = asyncio.Queue()
            for sse in state.buffer:
                q.put_nowait(sse)
            q.put_nowait(REPLAY_END_SSE)
            state.queues.append(q)
            return q

    async def detach_subscriber(
        self,
        run_key: str,
        queue: asyncio.Queue,
    ) -> None:
        """Remove *queue* from *run_key*'s subscriber list.

        Idempotent if the run ended or *queue* was already removed.
        """
        async with self._lock:
            state = self._runs.get(run_key)
            if state is None:
                return
            try:
                state.queues.remove(queue)
            except ValueError:
                pass

    async def request_stop(
        self,
        run_key: str,
        *,
        reason: str = "user",
    ) -> bool:
        """Cancel the run. Returns ``True`` if it was running."""
        logger.debug("[STOP] request_stop called for run_key=%s", run_key)
        async with self._lock:
            state = self._runs.get(run_key)
            logger.debug(
                "[STOP] run_key=%s state=%s done=%s",
                run_key,
                "found" if state else "not_found",
                state.task.done() if state else "N/A",
            )
            if state is None or state.task.done():
                logger.debug(
                    "[STOP] Cannot stop run_key=%s (not running)",
                    run_key,
                )
                return False
            logger.debug(
                "[STOP] Calling task.cancel() for run_key=%s",
                run_key,
            )
            task = state.task
            task.cancel(reason)
            logger.debug("[STOP] task.cancel() called for run_key=%s", run_key)
        try:
            await task
        except asyncio.CancelledError:
            pass
        return True

    async def attach_or_start(
        self,
        run_key: str,
        payload: Any,
        stream_fn: Callable[[Any], AsyncIterator[str]],
        owner: object | None = None,
        on_finished: Callable[[str, datetime], Awaitable[Any]] | None = None,
        channel_id: str | None = None,
        steering: Any = None,
        on_succeeded: Callable[[str, datetime], Awaitable[Any]] | None = None,
        *,
        channel_handoff_safe: bool = False,
    ) -> tuple[asyncio.Queue, bool]:
        # Keep producer ownership, admission and cancellation cleanup in one
        # lifecycle.
        # pylint: disable=R0915
        """Attach to an existing run or start a new one.

        Returns ``(queue, is_new_run)``.
        ``on_finished`` runs for every terminal outcome after stream cleanup.
        ``on_succeeded`` requires a successful response and normal exhaustion.
        """
        async with self._lock:
            state = self._runs.get(run_key)
            if state is not None and not state.task.done():
                q: asyncio.Queue = asyncio.Queue()
                for sse in state.buffer:
                    q.put_nowait(sse)
                state.queues.append(q)
                return q, False
            my_queue: asyncio.Queue = asyncio.Queue()
            run = _RunState(
                task=asyncio.Future(),  # placeholder, replaced below
                queues=[my_queue],
                buffer=[],
                owner=owner,
                channel_id=channel_id,
                steering=steering,
                channel_handoff_safe=channel_handoff_safe,
            )
            if steering is not None:
                run.run_id = steering.run_id
            tracker_ref = weakref.ref(self)

            async def _producer() -> None:
                # Keep producer ownership, admission and cancellation cleanup
                # in one lifecycle.
                # pylint: disable=R0912
                start_time = datetime.now(timezone.utc)
                from .steering import CURRENT_STEERING

                steering_token = CURRENT_STEERING.set(steering)
                successful = False

                try:
                    tracker = tracker_ref()
                    if tracker is not None:
                        async with tracker.lock:
                            run.start_time = start_time
                            # pylint: disable=protected-access
                            tracker._global_last_run_at = start_time
                    await _broadcast_stream(
                        tracker_ref,
                        run,
                        stream_fn(payload),
                    )
                    successful = (
                        on_succeeded is not None
                        and _has_successful_response(run.buffer)
                    )
                except asyncio.CancelledError:
                    logger.debug("run cancelled run_key=%s", run_key)
                except Exception:
                    logger.exception("run error run_key=%s", run_key)
                    err_sse = (
                        "data: "
                        f"{json.dumps({'error': 'internal server error'})}\n\n"
                    )
                    tracker = tracker_ref()
                    if tracker is not None:
                        async with tracker.lock:
                            run.buffer.append(err_sse)
                            for q in run.queues:
                                q.put_nowait(err_sse)
                finally:
                    if steering is not None:
                        try:
                            from ..utils.io_utils import (
                                run_async_to_completion,
                            )

                            await run_async_to_completion(steering.close())
                        except asyncio.CancelledError:
                            pass
                        except Exception:
                            logger.exception(
                                "Could not finalize steering receipts",
                            )
                    CURRENT_STEERING.reset(steering_token)
                    # Stream resources belong to the channel invocation;
                    # host persistence may continue after that invocation ends.
                    run.stream_done.set()
                    finish_time = datetime.now(timezone.utc)
                    for callback in (
                        on_finished,
                        on_succeeded if successful else None,
                    ):
                        if callback is None:
                            continue
                        try:
                            await callback(run_key, finish_time)
                        except Exception:  # pylint: disable=broad-except
                            logger.exception(
                                "run completion callback failed run_key=%s",
                                run_key,
                            )
                    tracker = tracker_ref()
                    if tracker is not None:
                        async with tracker.lock:
                            run.finish_time = finish_time
                            # pylint: disable=protected-access
                            tracker._global_last_finish_at = finish_time
                            for q in run.queues:
                                q.put_nowait(_SENTINEL)
                            # pylint: disable=protected-access
                            tracker._runs.pop(
                                run_key,
                                None,
                            )

            # Register the run only once the producer task exists.
            # Registering a placeholder first would leak a permanent
            # "running" entry -- the status counters read
            # ``not state.task.done()``, and a bare Future is never done --
            # if task creation ever failed. This is defensive hardening:
            # the window is synchronous and a running loop cannot be
            # closed, so the failure is not reachable in practice.
            run.task = _create_task(_producer())
            self._runs[run_key] = run
            return my_queue, True

    async def stream_from_queue(
        self,
        queue: asyncio.Queue,
        run_key: str,
        *,
        cancel_run: bool = False,
    ) -> AsyncGenerator[str, None]:
        """Yield SSE strings from *queue* until the sentinel ``None``.

        Always detaches *queue* from *run_key* when this stream ends or is
        closed (including client disconnect), so reconnects do not leak queues.
        Channel queue executions opt into cancelling and joining their exact
        producer; ordinary subscribers leave the run alive on disconnect.
        """

        async def owned_task():
            async with self._lock:
                state = self._runs.get(run_key)
                return (
                    (state.task, state.stream_done)
                    if state is not None and queue in state.queues
                    else None
                )

        producer = None
        try:
            if cancel_run:
                producer = await owned_task()
            while True:
                try:
                    event = await queue.get()
                    if event is _SENTINEL:
                        break
                    yield event
                except asyncio.CancelledError:
                    if cancel_run:
                        raise
                    break
        finally:
            if cancel_run and asyncio.current_task().cancelling():
                from ..utils.io_utils import run_async_to_completion

                async def stop_and_detach():
                    # Capture may itself have been cancelled waiting on the
                    # lock. The exact subscriber queue excludes later runs
                    # that reuse this key.
                    owned = producer or await owned_task()
                    if owned is not None:
                        task, stream_done = owned
                        if (
                            not stream_done.is_set()
                            and not task.done()
                            and not task.cancelling()
                        ):
                            task.cancel()
                        await stream_done.wait()
                    await self.detach_subscriber(run_key, queue)

                await run_async_to_completion(stop_and_detach())
            else:
                await self.detach_subscriber(run_key, queue)
