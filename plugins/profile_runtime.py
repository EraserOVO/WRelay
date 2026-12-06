"""Keep RSS worker state and file paths scoped to each account."""
import asyncio
from contextvars import ContextVar
from copy import deepcopy
from pathlib import Path
from plugins import bot_profiles as profiles, config


_active_paths = ContextVar("wrelay_rss_profile_paths", default=None)
_active_state = ContextVar("wrelay_rss_profile_state", default=None)
_CONTEXT_KEYS = frozenset(("_posts_cache", "_youtube_rss_source_cooldowns", "_runtime_status",
                           "_dispatch_sent_since_poll", "_dispatch_failed_since_poll", "_state_load_error",
                           "_protection_runtime_state", "_protection_load_error", "_protection_runtime_error"))


def runtime_file(name, fallback):
    """Resolve a worker's account file without changing module globals."""
    paths = _active_paths.get()
    return paths.get(name, fallback) if paths is not None else fallback


def runtime_value(name, fallback):
    """Return account-owned mutable state for the current worker task."""
    state = _active_state.get()
    return state.get(name, fallback) if state is not None else fallback


def runtime_set(name, value):
    """Update scoped scalar state; return false for legacy unscoped callers."""
    state = _active_state.get()
    if state is None or name not in state:
        return False
    state[name] = value
    return True


def runtime_set_or_global(name, value, namespace):
    if not runtime_set(name, value):
        namespace[name] = value


class RSSProfiles:
    def __init__(self, ns, prefix):
        self.ns, self.prefix = ns, prefix
        self.context_keys = _CONTEXT_KEYS
        names = ("_posts_cache", "_youtube_rss_source_cooldowns", "_protection_runtime_state", "_protection_load_error", "_protection_runtime_error",
                 "_state_load_error", "_runtime_status", "_dispatch_sent_since_poll", "_dispatch_failed_since_poll")
        self.defaults = {k: deepcopy(ns[k]) for k in names if k in ns}
        self.paths = {k: ns[k] for k in ns if k.endswith("_FILE") and ("STATE" in k or "PROTECTION" in k)}
        self.states, self.next, self.connected = {}, {}, set()
        self.dispatch_retry_at = {}
        self.poll_jobs = {}
        self.dispatch_jobs = {}

    async def close(self):
        """Cancel and reap all account workers before clients are closed."""
        tasks = set(self.poll_jobs.values()) | set(self.dispatch_jobs.values())
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        self.poll_jobs.clear()
        self.dispatch_jobs.clear()

    def owners(self):
        return [x for x in profiles.ids(config.SETTINGS_FILE) if x != "unassigned"]

    async def call(self, owner, operation):
        if "_runtime_status" not in self.defaults and "_runtime_status" in self.ns:
            self.defaults["_runtime_status"] = deepcopy(self.ns["_runtime_status"])
        state = self.states.get(owner)
        if state is None:
            state = deepcopy(self.defaults)
            self.states[owner] = state
        if "_protection_lock" not in state:
            state["_protection_lock"] = asyncio.Lock()
        paths = {k: profiles.runtime_path(config.SETTINGS_FILE, owner, Path(p).name) for k, p in self.paths.items()}
        path_token = _active_paths.set(paths)
        state_token = _active_state.set(state)
        try:
            with profiles.scope(owner):
                task = asyncio.create_task(operation())
                try:
                    return await asyncio.shield(task)
                except asyncio.CancelledError as cancellation:
                    while not task.done():
                        try:
                            await asyncio.shield(task)
                        except asyncio.CancelledError:
                            if task.cancelled():
                                raise
                        except Exception:
                            break
                    try:
                        await task
                    except Exception:
                        pass
                    raise cancellation
        finally:
            _active_state.reset(state_token)
            _active_paths.reset(path_token)

    async def poll(self, operation, *, retry_interval=None):
        owners = await asyncio.to_thread(self.owners)
        if not owners:
            return await operation()
        from plugins.sender import get_qq_bots
        from plugins.personal_qq import connected_bots
        connected = set(get_qq_bots()) | set(connected_bots())
        for owner in connected - self.connected:
            self.next.pop(owner, None)
        self.connected = connected
        loop = asyncio.get_running_loop()
        async def run_owner(owner):
            try:
                retry = bool(await self.call(owner, operation))
                with profiles.scope(owner):
                    interval = await self.ns["_read_poll_interval"]()
                if retry and retry_interval is not None:
                    interval = min(interval, retry_interval)
                self.next[owner] = loop.time() + interval
            except asyncio.CancelledError:
                raise
            except Exception:
                self.next[owner] = loop.time() + 30
                self.ns["logger"].exception("Bot {} 来源配置异常，暂停本轮", owner)

        for owner in owners:
            job = self.poll_jobs.get(owner)
            if job is not None and job.done():
                self.poll_jobs.pop(owner, None)
                job = None
            if owner not in connected or job is not None or loop.time() < self.next.get(owner, 0):
                continue
            self.poll_jobs[owner] = asyncio.create_task(run_owner(owner))
        return False

    async def interval(self, reader):
        return 5 if await asyncio.to_thread(self.owners) else await reader()

    async def dispatch(self, operation):
        from plugins.sender import get_qq_bots
        from plugins.personal_qq import connected_bots
        connected = set(get_qq_bots()) | set(connected_bots())
        async def run_owner(owner):
            async def run():
                async with runtime_value("_protection_lock", self.ns["_protection_lock"]):
                    return await operation()
            try:
                await self.call(owner, run)
            except asyncio.CancelledError:
                raise
            except Exception:
                self.ns["logger"].exception("Bot {} 队列异常，保留待重试", owner)
        for owner in await asyncio.to_thread(self.owners):
            job = self.dispatch_jobs.get(owner)
            if job is not None and job.done():
                self.dispatch_jobs.pop(owner, None)
                job = None
            if owner not in connected or job is not None:
                continue
            self.dispatch_jobs[owner] = asyncio.create_task(run_owner(owner))
        return 5

    async def dispatch_counts(self, operation):
        """Attempt one queued item per connected profile and report failures."""
        from plugins.sender import get_qq_bots
        from plugins.personal_qq import connected_bots
        connected = set(get_qq_bots()) | set(connected_bots())
        owners = await asyncio.to_thread(self.owners)
        for owner in set(self.dispatch_retry_at) - set(owners):
            self.dispatch_retry_at.pop(owner, None)
        loop = asyncio.get_running_loop()
        async def run_owner(owner):
            async def run():
                async with runtime_value("_protection_lock", self.ns["_protection_lock"]):
                    sent, errors = await operation()
                    runtime_set("_dispatch_sent_since_poll", runtime_value("_dispatch_sent_since_poll", 0) + sent)
                    runtime_set("_dispatch_failed_since_poll", runtime_value("_dispatch_failed_since_poll", 0) + errors)
                    return bool(errors)
            try:
                failed = await self.call(owner, run)
            except asyncio.CancelledError:
                raise
            except Exception:
                failed = True
                self.ns["logger"].exception("Bot {} 队列异常，保留待重试", owner)
            if failed:
                self.dispatch_retry_at[owner] = loop.time() + 30
            else:
                self.dispatch_retry_at.pop(owner, None)
        for owner in owners:
            job = self.dispatch_jobs.get(owner)
            if job is not None and job.done():
                self.dispatch_jobs.pop(owner, None)
                job = None
            if owner not in connected or job is not None:
                continue
            if loop.time() < self.dispatch_retry_at.get(owner, 0):
                continue
            self.dispatch_jobs[owner] = asyncio.create_task(run_owner(owner))
        # Other accounts remain eligible on the normal scheduler cadence.
        return False

    async def status(self, owner):
        if not await asyncio.to_thread(self.owners):
            return deepcopy(self.ns.get("_runtime_status", {}))
        state = self.states.get(owner, self.defaults)
        data = deepcopy(state.get("_runtime_status", {}))
        try:
            with profiles.scope(owner):
                settings = await asyncio.to_thread(config._load_settings)
            key = "x_rss_sources" if self.prefix == "x" else self.prefix + "_sources"
            sources = settings.get(key, [])
            if self.prefix == "x":
                forwarding_groups = config._ensure_x_forwarding_groups(settings)
            elif self.prefix == "bilibili":
                forwarding_groups = config._ensure_bilibili_forwarding_groups(settings)
            else:
                forwarding_groups = config._ensure_youtube_forwarding_groups(settings)

            def source_key(source):
                if self.prefix == "x":
                    return config._x_source_key(str(source.get("source") or "").strip())
                if self.prefix == "bilibili":
                    return str(source.get("id") or config._bilibili_source_id(
                        source.get("kind"), source.get("value")
                    )).strip()
                return str(source.get("id") or config._youtube_source_id(
                    source.get("value")
                )).strip()

            active_targets = set(config._enabled_group_openids(settings))
            routed_source_keys = {
                str(source_id)
                for group in forwarding_groups
                if group.get("enabled", True) is not False
                and active_targets.intersection(group.get("groups", []))
                for source_id in group.get("sources", [])
            }
            routed_sources = [
                source for source in sources
                if isinstance(source, dict) and source_key(source) in routed_source_keys
            ]
            routable_sources = sum(1 for source in routed_sources if source.get("enabled") is True)
            queue = state.get("_protection_runtime_state") or {}
            from plugins.sender import get_qq_bots
            from plugins.personal_qq import connected_bots
            data.update(ok=True, running=bool(self.ns.get("_loop_started")), sources_total=len(routed_sources),
                sources_enabled=routable_sources,
                forwarding_groups=len(settings.get("x_forwarding_groups" if self.prefix == "x" else self.prefix + "_forwarding_groups", [])),
                poll_interval=settings.get("x_rss_poll_interval" if self.prefix == "x" else self.prefix + "_poll_interval", 300),
                protection=settings.get(self.prefix + "_protection", {}),
                protection_queue_pending=sum(len(b.get("items", [])) for b in queue.get("queues", {}).values()),
                protection_error=state.get("_protection_load_error", "") or state.get("_protection_runtime_error", ""),
                qq_connected=owner in (set(get_qq_bots()) | set(connected_bots())))
        except Exception:
            message = "账号配置读取失败，请检查配置，并确认机器人和面板已更新及重启"
            data.update(ok=False, last_result="config_failed", last_error=message,
                        config_error=message, protection_error="")
        return data

    async def status_all(self):
        values = [(owner, await self.status(owner)) for owner in await asyncio.to_thread(self.owners)]
        result = dict(ok=True, running=bool(self.ns.get("_loop_started")), source_health=[])
        for key in ("sources_total", "sources_enabled", "forwarding_groups", "protection_queue_pending",
                    "last_new_count", "last_sent_count", "last_failed_count"):
            result[key] = sum(value.get(key, 0) for _, value in values)
        result["last_poll_ts"] = max((value.get("last_poll_ts", 0) for _, value in values), default=0)
        result["qq_connected"] = any(value.get("qq_connected") for _, value in values)
        failures = []
        config_errors = []

        def tagged_source(owner, item):
            return dict(item, key=owner + ":" + str(item.get("key", "")),
                        id=owner + ":" + str(item.get("id", item.get("key", ""))),
                        name=owner + " / " + str(item.get("name", "")))

        for owner, value in values:
            if value.get("config_error"):
                config_errors.append(owner + "：" + value["config_error"])
            result["source_health"].extend(tagged_source(owner, item) for item in value.get("source_health", []))
            progress = value.get("poll_progress")
            if progress is not None:
                combined = result.setdefault("poll_progress", {"total": 0, "completed": []})
                combined["total"] += progress["total"]
                combined["completed"].extend(tagged_source(owner, item) for item in progress["completed"])
            if value.get("last_error") or value.get("protection_error"):
                failures.append(owner + "：" + str(value.get("last_error") or value.get("protection_error")))
        failure_result = next((value.get("last_result") or "protection_failed" for _, value in values
                               if value.get("last_error") or value.get("protection_error")), "ok")
        result.update(last_result=failure_result, last_error="；".join(failures),
                      config_error="；".join(config_errors),
                      protection_error="；".join(value["protection_error"] for _, value in values if value.get("protection_error")))
        return result
