# -*- coding: utf-8 -*-
"""Admission and bounded interruption for plugin command invocations."""

import asyncio
from contextlib import asynccontextmanager, contextmanager
from threading import RLock

INTERRUPT_TIMEOUT_SECONDS = 5.0


class PluginBusyError(RuntimeError):
    """A lifecycle operation cannot replace resources used by a command."""

    def __init__(self, plugin_id, count, *, can_interrupt=True):
        message = (
            "插件正在执行任务" if can_interrupt else "插件任务尚未停止，请稍后重试；若持续无法停止，请重启后再操作"
        )
        super().__init__(message)
        self.detail = {
            "code": "plugin_busy",
            "plugin_id": plugin_id,
            "message": message,
            "active_tasks": count,
            "can_interrupt": can_interrupt,
            "quiescent": False,
            "needs_restart": not can_interrupt,
        }


class PluginActivity:
    """Keep active requests alive across replacement of plugin instances."""

    def __init__(self, plugin_id):
        self.plugin_id = plugin_id
        self.tasks = {}
        self.blocked = False
        self.mutator = None
        self.cleanup_tasks = set()
        self.protected_cleanup_tasks = set()
        self.cleanup_retries = {}
        self._cleanup_changed = asyncio.Event()
        self._interrupted_tasks = set()
        self._admission_lock = RLock()
        self.sync_calls = 0

    @contextmanager
    def sync_invocation(self):
        """Keep synchronous prompt callbacks owned even on worker threads."""
        with self._admission_lock:
            if self.blocked:
                raise PluginBusyError(
                    self.plugin_id,
                    self.sync_calls,
                    can_interrupt=False,
                )
            self.sync_calls += 1
        try:
            yield
        finally:
            with self._admission_lock:
                self.sync_calls -= 1

    @contextmanager
    def invocation(self, *, cleanup=False, owner=None):
        task = owner if owner is not None else asyncio.current_task()
        if self.blocked and not (cleanup and task in self.cleanup_tasks):
            raise PluginBusyError(
                self.plugin_id,
                len(self.tasks),
                can_interrupt=False,
            )
        self.tasks[task] = self.tasks.get(task, 0) + 1
        try:
            yield
        finally:
            self.tasks[task] -= 1
            if not self.tasks[task]:
                del self.tasks[task]
                self._cleanup_changed.set()

    def retain_cleanup(self, task):
        """Reserve only an already-admitted SDK request's terminal callback."""
        self.cleanup_tasks.add(task)
        task.add_done_callback(self.cleanup_tasks.discard)
        self._cleanup_changed.set()

    def release_cleanup(self, task):
        """Release a terminal callback before its host task continues."""
        self.cleanup_tasks.discard(task)
        self._cleanup_changed.set()

    def protect_cleanup(self, task):
        """Shield an admitted producer's teardown from repeated cancellation.

        The producer remains an active invocation, not a terminal callback:
        ordinary reload must still refuse while it owns a live resource.
        """
        self.protected_cleanup_tasks.add(task)
        task.add_done_callback(self.protected_cleanup_tasks.discard)

    def release_cleanup_protection(self, task):
        """End protection before the producer returns to host bookkeeping."""
        self.protected_cleanup_tasks.discard(task)

    async def retry_cleanup(self):
        """Wait for lifecycle retry without cancelling live work."""
        task = asyncio.current_task()
        retry = asyncio.Event()
        self.cleanup_retries[task] = retry
        self._cleanup_changed.set()
        try:
            await retry.wait()
        except asyncio.CancelledError:
            return True
        finally:
            self.cleanup_retries.pop(task, None)
        return False

    def _pending(self):
        return {
            task
            for task in self.tasks.keys() | self.cleanup_tasks
            if not task.done()
        }

    def _interrupt_pending(self, pending, retried, interrupt_tasks):
        for task in pending:
            retry = self.cleanup_retries.get(task)
            if retry is not None:
                if task not in retried:
                    retry.set()
                    retried.add(task)
            elif (
                interrupt_tasks
                and task not in self._interrupted_tasks
                and task not in self.cleanup_tasks
                and task not in self.protected_cleanup_tasks
                and not task.cancelling()
            ):
                self._interrupted_tasks.add(task)
                task.add_done_callback(self._interrupted_tasks.discard)
                task.cancel()

    async def _wait_pending(self, pending, deadline):
        changed = asyncio.create_task(self._cleanup_changed.wait())
        try:
            await asyncio.wait(
                pending | {changed},
                return_when=asyncio.FIRST_COMPLETED,
                timeout=max(
                    0,
                    deadline - asyncio.get_running_loop().time(),
                ),
            )
        finally:
            changed.cancel()
            await asyncio.gather(changed, return_exceptions=True)
        # Waiter teardown yields too: an invocation may exit or a terminal
        # callback may be retained before it finishes. Read ownership after
        # that final await, even when the interruption deadline has elapsed.
        return self._pending()

    @asynccontextmanager
    async def mutation(self, *, interrupt_tasks=False):
        current = asyncio.current_task()
        if self.mutator is current:
            yield
            return
        # Threads cannot be safely interrupted. Refuse replacement until the
        # callback exits, and atomically close admission before any await.
        with self._admission_lock:
            if self.sync_calls:
                raise PluginBusyError(
                    self.plugin_id,
                    self.sync_calls,
                    can_interrupt=False,
                )
            pending = self._pending()
            previously_blocked = self.blocked
            self.blocked = True
        if current in pending:
            self.blocked = previously_blocked
            raise PluginBusyError(
                self.plugin_id,
                len(pending),
                can_interrupt=False,
            )
        drainable = pending <= (
            self.cleanup_retries.keys()
            | self.cleanup_tasks
            | self._interrupted_tasks
        )
        if pending and not interrupt_tasks and not drainable:
            self.blocked = previously_blocked
            raise PluginBusyError(
                self.plugin_id,
                len(pending),
                can_interrupt=not self.blocked,
            )
        self.mutator = current
        try:
            if pending:
                deadline = (
                    asyncio.get_running_loop().time()
                    + INTERRUPT_TIMEOUT_SECONDS
                )
                retried = set()
                # A cancelled request may enqueue its terminal callback while
                # draining. Keep the gate closed until those new owners finish.
                while pending:
                    self._cleanup_changed.clear()
                    self._interrupt_pending(pending, retried, interrupt_tasks)
                    pending = await self._wait_pending(pending, deadline)
                    if (
                        pending
                        and asyncio.get_running_loop().time() >= deadline
                    ):
                        raise PluginBusyError(
                            self.plugin_id,
                            len(pending),
                            can_interrupt=False,
                        )
            yield
        finally:
            self.mutator = None
            # A timed-out/cancelled cleanup must not admit new work.
            self.blocked = bool(self._pending())


@contextmanager
def plugin_invocation(plugin_id):
    """Track managed commands; leave core and standalone registries alone."""
    from .lifecycle import _LIVE_INSTANCES

    instance = _LIVE_INSTANCES.get(plugin_id)
    if instance is None:
        yield
    else:
        with instance.activity.invocation():
            if instance.delegate is not None and not instance.activated:
                raise RuntimeError(
                    f"Plugin '{plugin_id}' is not active; "
                    "commands are unavailable until activation completes",
                )
            yield
