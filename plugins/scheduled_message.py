"""QQ 定时消息投递。

    配置保存于 settings.json 的 scheduled_message：按每条消息自己的
间隔或日历计划，把消息发送到显式选中的 QQ 接收群。配置实时读取，面板
或白名单私聊修改后无需重启机器人。
"""

import asyncio
import calendar
from datetime import datetime, time, timedelta

from nonebot import get_driver, logger
from nonebot.adapters.qq import Bot as QQBot
from nonebot.adapters.qq import MessageSegment as QQMessageSegment

from plugins.config import (
    get_active_groups,
    get_qq_group_entries,
    get_qq_forwarding_groups,
    get_scheduled_message_config,
    get_image_card_options,
    set_scheduled_message_execution,
    resolve_scheduled_targets,
)
from plugins.media import make_text
from plugins.message_card import CardSource, render_configured_card
from plugins.sender import send_relay_message
from plugins.scheduled_message_media import (
    decode_scheduled_image_data,
    read_scheduled_attachment,
)


_loop_task = None
_loop_started = False
_stopping = False


def _scheduled_time(value):
    try:
        hour, minute = value.split(":", 1)
        return time(int(hour), int(minute))
    except (AttributeError, TypeError, ValueError):
        return time(9, 0)


def _parse_datetime(value):
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%dT%H:%M")
    except ValueError:
        return None


def _next_interval_at(now, message):
    """按基准时间和日/时/分间隔计算下一个严格晚于 now 的时间。"""
    try:
        days = int(message.get("interval_days") or 0)
        hours = int(message.get("interval_hours") or 0)
        minutes = int(message.get("interval_minutes") or 0)
    except (TypeError, ValueError):
        days, hours, minutes = 0, 0, 1
    delta = timedelta(days=max(0, days), hours=max(0, hours), minutes=max(0, minutes))
    if delta.total_seconds() <= 0:
        delta = timedelta(minutes=1)
    anchor = _parse_datetime(message.get("anchor_at")) or now
    if anchor > now:
        return anchor
    elapsed = now - anchor
    steps = int(elapsed.total_seconds() // delta.total_seconds()) + 1
    return anchor + delta * steps


def _next_calendar_at(now, message):
    """寻找下一次周/月/年日历计划；不存在的日期跳过。"""
    target_time = _scheduled_time(message.get("send_time", "09:00"))
    calendar_type = message.get("calendar_type")
    if calendar_type == "weekly":
        weekdays = set(message.get("weekdays") or [])
        if not weekdays:
            return None
        for offset in range(8):
            candidate_date = now.date() + timedelta(days=offset)
            if candidate_date.weekday() not in weekdays:
                continue
            candidate = datetime.combine(candidate_date, target_time)
            if candidate > now:
                return candidate
    elif calendar_type == "monthly":
        try:
            day = int(message.get("day_of_month") or 1)
        except (TypeError, ValueError):
            day = 1
        for offset in range(0, 367):
            candidate_date = now.date() + timedelta(days=offset)
            if candidate_date.day != day:
                continue
            candidate = datetime.combine(candidate_date, target_time)
            if candidate > now:
                return candidate
    elif calendar_type == "yearly":
        try:
            month = int(message.get("month") or 1)
            day = int(message.get("day") or 1)
        except (TypeError, ValueError):
            month, day = 1, 1
        if not 1 <= month <= 12 or not 1 <= day <= calendar.monthrange(2000, month)[1]:
            return None
        for offset in range(0, 366 * 8):
            candidate_date = now.date() + timedelta(days=offset)
            if candidate_date.month != month or candidate_date.day != day:
                continue
            candidate = datetime.combine(candidate_date, target_time)
            if candidate > now:
                return candidate
    return now + timedelta(minutes=1)


def next_scheduled_at(now, message):
    """计算单条消息下一次发送时间。"""
    if message.get("schedule_type") == "once":
        return _parse_datetime(message.get("once_at"))
    if message.get("schedule_type") == "calendar":
        return _next_calendar_at(now, message)
    return _next_interval_at(now, message)


def _try_next_scheduled_at(now, message, key):
    """隔离单条计划的时间计算异常，避免阻断同轮其他计划。"""
    try:
        return next_scheduled_at(now, message), False
    except Exception as exc:
        logger.exception("定时消息计划计算异常，已暂停该条 {}：{}", key, exc)
        return None, True


def _message_target_groups(message):
    """按当前群与转发组配置解析一条定时消息的目标群。"""
    from plugins.bot_profiles import CURRENT
    owner = CURRENT.get()
    groups = get_qq_group_entries()
    if owner:
        groups = [group for group in groups if str(group.get("bot_id") or "") == owner]
    allowed = {str(group.get("openid") or "") for group in groups}
    active = [group for group in get_active_groups() if not owner or str(group) in allowed]
    return resolve_scheduled_targets(message, groups, get_qq_forwarding_groups(), active)


def _message_has_targets(message):
    """快速判断是否值得启动定时循环：任一条消息可能解析出目标即可。

    「全部群」模式直接视为有目标（生效群数在发送时再判断），其余模式看配置。"""
    mode = str((message or {}).get("target_mode") or "groups")
    if mode == "all":
        return True
    if mode == "forward_group":
        wanted = set(
            str(group_id) for group_id in (message or {}).get("forward_groups") or []
        )
        return any(
            str(group.get("id") or "") in wanted and group.get("enabled") is not False
            for group in get_qq_forwarding_groups() or []
        )
    return bool((message or {}).get("target_groups"))


async def _scheduled_owner_loop():
    """每秒检查配置，分别处理每条消息的下一次发送时间。

    每条消息可自带目标（指定群 / QQ→QQ 转发组 / 全部群）；缺少目标的旧消息
    沿用顶层 target_groups。任一消息有可用目标即可运行，不再要求顶层列表非空。"""
    last_config = None
    next_send_at = {}

    while True:
        try:
            config = await asyncio.to_thread(get_scheduled_message_config)
            target_groups = set(config["target_groups"])
            messages = config.get("messages") or []
            message_signature = tuple(
                tuple(sorted(
                    (str(key), repr(value))
                    for key, value in message.items()
                    if key not in (
                        "image_data", "image_name", "attachment_id",
                        "attachment_type", "attachment_mime", "attachment_name",
                        "attachment_size",
                    )
                ))
                for message in messages
            )
            signature = (
                tuple(sorted(target_groups)),
                message_signature,
            )

            if signature != last_config:
                last_config = signature
                next_send_at = {}

            now = datetime.now()
            active_keys = set()
            has_targets = any(
                _message_has_targets(message) for message in messages
            )
            if has_targets:
                for index, message in enumerate(messages):
                    key = str(message.get("id") or "message-" + str(index + 1)) + ":" + str(index)
                    active_keys.add(key)
                    if key not in next_send_at:
                        if message.get("schedule_type") == "once" and message.get("completed_at"):
                            next_send_at[key] = None
                            continue
                        next_send_at[key], calculation_failed = _try_next_scheduled_at(now, message, key)
                        if calculation_failed:
                            continue
                        if next_send_at[key] is None:
                            logger.error(
                                "定时消息计划日期无效，已暂停该条：{}",
                                message.get("id") or key,
                            )
                    if next_send_at[key] is None:
                        continue
                    if now < next_send_at[key]:
                        continue
                    send_at = next_send_at[key]
                    if message.get("schedule_type") == "once":
                        target_at = next_send_at[key]
                        status = "missed" if now - target_at > timedelta(minutes=1) else "sent"
                        completed_at = datetime.now().isoformat(timespec="seconds")
                        persisted = await asyncio.to_thread(
                            set_scheduled_message_execution, message.get("id"), status, completed_at
                        )
                        if not persisted:
                            next_send_at.pop(key, None)
                            continue
                        next_send_at[key] = None
                        if status == "missed":
                            logger.info("按时点发送的定时消息已错过，不补发：{}", message.get("id") or key)
                            continue
                    try:
                        groups = await asyncio.to_thread(
                            _message_target_groups, message
                        )
                        if groups:
                            title = str(message.get("title") or "").strip()
                            content = message.get("content") or ""
                            text_parts = []
                            if title:
                                text_parts.append(make_text(title + "\n"))
                            if content:
                                text_parts.append(make_text(content))
                            media_items = []
                            if message.get("attachment_id"):
                                attachment_data, attachment_type, mime_type = read_scheduled_attachment(
                                    message["attachment_id"],
                                    message.get("attachment_type"),
                                    message.get("attachment_mime"),
                                    message.get("attachment_size"),
                                )
                                segment_builder = {
                                    "image": QQMessageSegment.file_image,
                                    "video": QQMessageSegment.file_video,
                                    "audio": QQMessageSegment.file_audio,
                                }[attachment_type]
                                media_items.append({
                                    "kind": "定时图片" if attachment_type == "image" else "定时视频" if attachment_type == "video" else "定时音频",
                                    "url": "",
                                    "segment": segment_builder(
                                        attachment_data,
                                        message.get("attachment_name") or ("scheduled-message" + {
                                            "image/png": ".png",
                                            "image/jpeg": ".jpg",
                                            "image/gif": ".gif",
                                            "image/webp": ".webp",
                                            "video/mp4": ".mp4",
                                            "video/webm": ".webm",
                                            "audio/mpeg": ".mp3",
                                            "audio/wav": ".wav",
                                            "audio/ogg": ".ogg",
                                            "audio/mp4": ".m4a",
                                        }[mime_type]),
                                    ),
                                })
                            elif message.get("image_data"):
                                image_data, mime_type = decode_scheduled_image_data(
                                    message["image_data"]
                                )
                                extension = {
                                    "image/png": ".png",
                                    "image/jpeg": ".jpg",
                                    "image/gif": ".gif",
                                    "image/webp": ".webp",
                                }[mime_type]
                                media_items.append({
                                    "kind": "定时图片",
                                    "url": "",
                                    "segment": QQMessageSegment.file_image(
                                        image_data,
                                        "scheduled-message" + extension,
                                    ),
                                })
                            options = await asyncio.to_thread(get_image_card_options)
                            options["image_card_show_link_qr"] = options.get("scheduled_image_card_show_link_qr", options.get("image_card_show_link_qr", True))
                            text_parts, media_items = await render_configured_card(
                                CardSource(
                                    "WRelay", title or "定时消息",
                                    subtitle_only=not bool(title),
                                    header_metadata="定时消息",
                                ),
                                options, text_parts, text_parts, media_items,
                                header_parts=1 if title else 0,
                            )
                            ok_map = await send_relay_message(
                                text_parts,
                                media_items,
                                groups=groups,
                                channel_id="scheduled:" + str(message.get("id") or key),
                                message_id=send_at.isoformat(),
                            )
                            if ok_map and all(ok_map.values()):
                                logger.info("定时消息发送成功（{} 个群）", len(ok_map))
                            elif ok_map:
                                logger.warning("定时消息部分发送失败: {}", ok_map)
                            else:
                                logger.warning("定时消息发送失败：QQ Bot 未连接")
                        else:
                            logger.info(
                                "定时消息跳过：本条消息没有可用的目标 QQ 群（模式 {}）",
                                message.get("target_mode") or "groups",
                            )
                    except Exception as exc:
                        logger.exception("定时消息处理异常，跳过本次计划 {}：{}", key, exc)
                    finally:
                        if message.get("schedule_type") != "once":
                            next_send_at[key], _ = _try_next_scheduled_at(datetime.now(), message, key)
            next_send_at = {
                key: value for key, value in next_send_at.items()
                if key in active_keys
            }

            await asyncio.sleep(1)
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("定时消息循环异常")
            await asyncio.sleep(1)


async def _scheduled_message_loop():
    """Keep one independent scheduler per configured account."""
    from plugins import bot_profiles, config
    tasks = {}

    async def run_owner(owner):
        with bot_profiles.scope(owner):
            await _scheduled_owner_loop()

    try:
        while True:
            try:
                owners = await asyncio.to_thread(bot_profiles.ids, config.SETTINGS_FILE)
                owners = [owner for owner in owners if owner != "unassigned"] or ([""] if not owners else [])
                for owner in list(tasks):
                    if owner not in owners or tasks[owner].done():
                        task = tasks.pop(owner)
                        if not task.done():
                            task.cancel()
                        await asyncio.gather(task, return_exceptions=True)
                for owner in owners:
                    if owner not in tasks:
                        tasks[owner] = asyncio.create_task(run_owner(owner))
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("读取定时消息账号列表失败")
            await asyncio.sleep(5)
    finally:
        for task in tasks.values():
            task.cancel()
        await asyncio.gather(*tasks.values(), return_exceptions=True)


@get_driver().on_bot_connect
async def _start_scheduled_message_loop(bot):
    """QQ Bot 连接后启动定时消息循环（仅启动一次）。"""
    global _loop_task, _loop_started
    from plugins.personal_qq import connected_bots
    personal_ready = any(sender.bot is bot for sender in connected_bots().values())
    if (not isinstance(bot, QQBot) and not personal_ready) or _stopping:
        return
    if _loop_task is not None and not _loop_task.done():
        return
    _loop_started = True
    _loop_task = asyncio.create_task(_scheduled_message_loop())
    logger.info("定时消息循环已启动")


@get_driver().on_shutdown
async def _stop_scheduled_message_loop():
    global _loop_task, _loop_started, _stopping
    _stopping = True
    task = _loop_task
    _loop_task = None
    _loop_started = False
    if task is not None and not task.done():
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
