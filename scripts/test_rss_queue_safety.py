"""Isolated checks for queue persistence, cursor ordering and account state."""
import asyncio
import json
from pathlib import Path
import sys
import tempfile
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import nonebot

nonebot.init(_env_file=None)

from plugins import bilibili, youtube, x_rss, bot_profiles, config
from plugins.profile_runtime import RSSProfiles, runtime_file, runtime_value


async def check_save_retry(module, error_type):
    state = {"version": 1, "queues": {}, "sent_at": []}
    with mock.patch.object(module, "_protection_runtime_error", ""), \
            mock.patch.object(module, "_save_protection_state", side_effect=[False, True]) as save:
        try:
            await module._save_protection_state_async(state)
        except error_type:
            pass
        else:
            raise AssertionError("failed save must stop processing")
        assert module._protection_runtime_error
        await module._retry_protection_save(state)
        assert not module._protection_runtime_error
        assert save.call_count == 2


async def check_filtered_cursor_waits(module, filter_name, filter_reader):
    state = {"version": 1, "queues": {}, "sent_at": []}
    source = {"id": "source", "name": "source"}
    posts = [{"id": "older", "cursor_id": "101"}, {"id": "filtered", "cursor_id": "102"}]
    skipped = mock.AsyncMock()
    with mock.patch.object(module, "_protection_runtime_error", ""), \
            mock.patch.object(module, "_load_source_groups", new=mock.AsyncMock(return_value=["group"])), \
            mock.patch.object(module, "_load_protection_state_async", new=mock.AsyncMock(return_value=(state, ""))), \
            mock.patch.object(module, "_save_protection_state_async", new=mock.AsyncMock(return_value=True)), \
            mock.patch.object(module, "_ensure_baseline", new=mock.AsyncMock()), \
            mock.patch.object(module, "load_last_messages_async", new=mock.AsyncMock(return_value={})), \
            mock.patch.object(module, filter_reader, return_value={}), \
            mock.patch.object(module, filter_name, side_effect=lambda _config, post: post["id"] != "filtered"), \
            mock.patch.object(module, "_load_protection_config", new=mock.AsyncMock(return_value={"backlog_limit": 10, "overflow_policy": "latest"})), \
            mock.patch.object(module, "_skip_queue_items", new=skipped), \
            mock.patch.object(module, "_dispatch_one_locked", new=mock.AsyncMock(return_value=(0, 0))):
        await module._send_posts(source, posts)
    assert [item["id"] for item in state["queues"]["source"]["items"]] == ["older"]
    assert [item["id"] for item in state["queues"]["source"]["deferred_skips"]] == ["filtered"]
    skipped.assert_not_awaited()


async def check_failed_save_prevents_send(module, error_type, filter_name, filter_reader):
    state = {"version": 1, "queues": {}, "sent_at": []}
    send = mock.AsyncMock(return_value=(0, 0))
    with mock.patch.object(module, "_protection_runtime_error", ""), \
            mock.patch.object(module, "_load_source_groups", new=mock.AsyncMock(return_value=["group"])), \
            mock.patch.object(module, "_load_protection_state_async", new=mock.AsyncMock(return_value=(state, ""))), \
            mock.patch.object(module, "_save_protection_state", return_value=False), \
            mock.patch.object(module, "_ensure_baseline", new=mock.AsyncMock()), \
            mock.patch.object(module, "load_last_messages_async", new=mock.AsyncMock(return_value={})), \
            mock.patch.object(module, filter_reader, return_value={}), \
            mock.patch.object(module, filter_name, return_value=True), \
            mock.patch.object(module, "_load_protection_config", new=mock.AsyncMock(return_value={"backlog_limit": 10, "overflow_policy": "latest"})), \
            mock.patch.object(module, "_dispatch_one_locked", new=send):
        try:
            await module._send_posts({"id": "source", "name": "source"}, [{"id": "post", "cursor_id": "101"}])
        except error_type:
            pass
        else:
            raise AssertionError("failed enqueue save must stop delivery")
        send.assert_not_awaited()
        assert state["queues"]["source"]["items"][0]["id"] == "post"


async def check_dispatch_lifecycle(module):
    started = asyncio.Event()
    stopped = asyncio.Event()
    async def wait_for_shutdown():
        started.set()
        try:
            await asyncio.Event().wait()
        finally:
            stopped.set()
    with mock.patch.object(module, "_poll_task", None), \
            mock.patch.object(module, "_dispatch_task", None), \
            mock.patch.object(module, "_loop_started", False), \
            mock.patch.object(module, "_poll_stopping", False), \
            mock.patch.object(module, "_feed_stopping", False), \
            mock.patch.object(module, "_poll_loop", side_effect=wait_for_shutdown), \
            mock.patch.object(module, "_dispatch_loop", side_effect=wait_for_shutdown):
        module._ensure_poll_loop_started()
        poll, dispatch = module._poll_task, module._dispatch_task
        await started.wait()
        module._ensure_poll_loop_started()
        assert module._poll_task is poll and module._dispatch_task is dispatch
        await module._close_feed_client()
        assert poll.done() and dispatch.done() and stopped.is_set()


async def check_cooldown_isolation():
    namespace = {"_youtube_rss_source_cooldowns": {}, "_posts_cache": {}}
    runtime = RSSProfiles(namespace, "youtube")
    async def set_first():
        runtime_value("_youtube_rss_source_cooldowns", namespace["_youtube_rss_source_cooldowns"])["channel"] = 42
    async def read_second():
        assert runtime_value("_youtube_rss_source_cooldowns", namespace["_youtube_rss_source_cooldowns"]) == {}
    await runtime.call("111", set_first)
    await runtime.call("222", read_second)
    assert runtime.states["111"]["_youtube_rss_source_cooldowns"] == {"channel": 42}
    assert namespace["_youtube_rss_source_cooldowns"] == {}


async def check_account_retry_isolation():
    namespace = {"_protection_lock": asyncio.Lock(), "_dispatch_sent_since_poll": 0,
                 "_dispatch_failed_since_poll": 0}
    runtime = RSSProfiles(namespace, "bilibili")
    attempts = []
    async def dispatch():
        owner = bot_profiles.CURRENT.get()
        attempts.append(owner)
        return (0, 1) if owner == "111" else (1, 0)
    with mock.patch.object(runtime, "owners", return_value=["111", "222"]), \
            mock.patch("plugins.sender.get_qq_bots", return_value={"111": object(), "222": object()}), \
            mock.patch("plugins.personal_qq.connected_bots", return_value={}):
        await runtime.dispatch_counts(dispatch)
        await asyncio.gather(*runtime.dispatch_jobs.values())
        await runtime.dispatch_counts(dispatch)
        await asyncio.gather(*runtime.dispatch_jobs.values())
        assert attempts == ["111", "222", "222"]
        assert runtime.states["111"]["_dispatch_failed_since_poll"] == 1
        assert runtime.states["222"]["_dispatch_sent_since_poll"] == 2
        assert namespace["_dispatch_sent_since_poll"] == 0
        assert namespace["_dispatch_failed_since_poll"] == 0
        runtime.dispatch_retry_at["111"] = 0
        await runtime.dispatch_counts(dispatch)
        await asyncio.gather(*runtime.dispatch_jobs.values())
        assert attempts[-2:] == ["111", "222"]


async def check_profile_file_context():
    namespace = {"X_STATE_FILE": "legacy.json", "_posts_cache": {}}
    runtime = RSSProfiles(namespace, "x")
    async def operation():
        assert namespace["X_STATE_FILE"] == "legacy.json"
        path = await asyncio.to_thread(runtime_file, "X_STATE_FILE", namespace["X_STATE_FILE"])
        assert path.replace("\\", "/").endswith("/bot_profile_runtime/official_111/legacy.json")
        raise ValueError("simulated failure")
    try:
        await runtime.call("111", operation)
    except ValueError:
        pass
    else:
        raise AssertionError("worker failure must propagate")
    assert runtime_file("X_STATE_FILE", "legacy.json") == "legacy.json"
    assert namespace["X_STATE_FILE"] == "legacy.json"


async def check_real_profile_files():
    with tempfile.TemporaryDirectory(prefix="wrelay_rss_paths_") as directory:
        settings = str(Path(directory) / "settings.json")
        for module, prefix, name in ((x_rss, "x", "x_protection.json"),
                                     (bilibili, "bilibili", "bilibili_protection.json"),
                                     (youtube, "youtube", "youtube_protection.json")):
            runtime = RSSProfiles(vars(module), prefix)
            async def write():
                owner = bot_profiles.CURRENT.get()
                assert await asyncio.to_thread(module._save_protection_state, {"owner": owner})
            with mock.patch.object(config, "SETTINGS_FILE", settings):
                await asyncio.gather(runtime.call("111", write), runtime.call("222", write))
            for owner in ("111", "222"):
                path = bot_profiles.runtime_path(settings, owner, name)
                assert json.loads(Path(path).read_text(encoding="utf-8")) == {"owner": owner}


async def check_queue_state_isolation():
    with tempfile.TemporaryDirectory(prefix="wrelay_rss_state_") as directory:
        settings = str(Path(directory) / "settings.json")
        for module, prefix, name in ((x_rss, "x", "x_protection.json"),
                                     (bilibili, "bilibili", "bilibili_protection.json"),
                                     (youtube, "youtube", "youtube_protection.json")):
            runtime = RSSProfiles(vars(module), prefix)
            bad = Path(bot_profiles.runtime_path(settings, "111", name))
            good = Path(bot_profiles.runtime_path(settings, "222", name))
            bad.parent.mkdir(parents=True, exist_ok=True)
            good.parent.mkdir(parents=True, exist_ok=True)
            bad.write_text("{invalid", encoding="utf-8")
            good.write_text('{"version":1,"queues":{},"sent_at":[]}', encoding="utf-8")
            with mock.patch.object(config, "SETTINGS_FILE", settings):
                _, first_error = await runtime.call("111", module._load_protection_state_async)
                second_state, second_error = await runtime.call("222", module._load_protection_state_async)
            assert first_error and not second_error and second_state["queues"] == {}
            assert runtime.states["111"]["_protection_load_error"] == first_error
            assert runtime.states["222"]["_protection_load_error"] == ""
            assert module._protection_runtime_state is None


async def check_slow_account_and_queue_lock():
    namespace = {"_protection_lock": asyncio.Lock(), "_runtime_status": {},
                 "_read_poll_interval": mock.AsyncMock(return_value=60)}
    runtime = RSSProfiles(namespace, "bilibili")
    slow_started, release_slow, fast_ran = asyncio.Event(), asyncio.Event(), asyncio.Event()
    fast_count = 0
    async def poll():
        nonlocal fast_count
        if bot_profiles.CURRENT.get() == "111":
            slow_started.set()
            await release_slow.wait()
        else:
            fast_count += 1
            fast_ran.set()
    with mock.patch.object(runtime, "owners", return_value=["111", "222"]), \
            mock.patch("plugins.sender.get_qq_bots", return_value={"111": object(), "222": object()}), \
            mock.patch("plugins.personal_qq.connected_bots", return_value={}):
        try:
            await runtime.poll(poll)
            await asyncio.wait_for(slow_started.wait(), 2)
            await asyncio.wait_for(fast_ran.wait(), 2)
            await asyncio.wait_for(runtime.poll_jobs["222"], 2)
            assert not runtime.poll_jobs["111"].done()
            runtime.next["222"] = 0
            fast_ran.clear()
            await runtime.poll(poll)
            await asyncio.wait_for(fast_ran.wait(), 2)
            assert fast_count == 2
        finally:
            release_slow.set()
            await runtime.close()

    entered, release, second_entered, other_entered = (asyncio.Event() for _ in range(4))
    async def first():
        async with runtime_value("_protection_lock", namespace["_protection_lock"]):
            entered.set()
            await release.wait()
    async def second():
        async with runtime_value("_protection_lock", namespace["_protection_lock"]):
            second_entered.set()
    async def other():
        async with runtime_value("_protection_lock", namespace["_protection_lock"]):
            other_entered.set()
    first_task = asyncio.create_task(runtime.call("111", first))
    await asyncio.wait_for(entered.wait(), 2)
    second_task = asyncio.create_task(runtime.call("111", second))
    other_task = asyncio.create_task(runtime.call("222", other))
    try:
        await asyncio.wait_for(other_entered.wait(), 2)
        assert not second_entered.is_set()
    finally:
        release.set()
        await asyncio.gather(first_task, second_task, other_task)
    assert second_entered.is_set()


async def check_slow_dispatch_does_not_hold_other_account():
    namespace = {"_protection_lock": asyncio.Lock(), "_dispatch_sent_since_poll": 0,
                 "_dispatch_failed_since_poll": 0}
    runtime = RSSProfiles(namespace, "youtube")
    slow_started, release_slow, fast_done = asyncio.Event(), asyncio.Event(), asyncio.Event()
    fast_count = 0
    async def dispatch():
        nonlocal fast_count
        if bot_profiles.CURRENT.get() == "111":
            slow_started.set()
            await release_slow.wait()
        else:
            fast_count += 1
            fast_done.set()
        return 1, 0
    with mock.patch.object(runtime, "owners", return_value=["111", "222"]), \
            mock.patch("plugins.sender.get_qq_bots", return_value={"111": object(), "222": object()}), \
            mock.patch("plugins.personal_qq.connected_bots", return_value={}):
        try:
            await runtime.dispatch_counts(dispatch)
            await asyncio.wait_for(slow_started.wait(), 2)
            await asyncio.wait_for(fast_done.wait(), 2)
            await asyncio.wait_for(runtime.dispatch_jobs["222"], 2)
            assert not runtime.dispatch_jobs["111"].done()
            fast_done.clear()
            await runtime.dispatch_counts(dispatch)
            await asyncio.wait_for(fast_done.wait(), 2)
            assert fast_count == 2
        finally:
            release_slow.set()
            await runtime.close()


async def main():
    for module, error_type, filter_name, filter_reader in (
        (bilibili, bilibili.BilibiliProtectionError, "check_bilibili_video_filter", "get_bilibili_source_filter"),
        (youtube, youtube.YoutubeProtectionError, "check_youtube_video_filter", "get_youtube_source_filter"),
    ):
        await check_save_retry(module, error_type)
        await check_filtered_cursor_waits(module, filter_name, filter_reader)
        await check_failed_save_prevents_send(module, error_type, filter_name, filter_reader)
        await check_dispatch_lifecycle(module)
    await check_cooldown_isolation()
    await check_account_retry_isolation()
    await check_profile_file_context()
    await check_real_profile_files()
    await check_queue_state_isolation()
    await check_slow_account_and_queue_lock()
    await check_slow_dispatch_does_not_hold_other_account()
    print("PASS - queue save recovery, deferred cursor and account cooldown isolation")


if __name__ == "__main__":
    asyncio.run(main())
