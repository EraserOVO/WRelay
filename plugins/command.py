import asyncio
import datetime
import math
import re
import time
from dataclasses import dataclass
from weakref import WeakValueDictionary
from urllib.parse import urlsplit, parse_qs

from nonebot import logger
from nonebot import on_message
from nonebot import on_notice
from nonebot.adapters import Bot, Event

from nonebot.adapters.qq import Bot as QQBot
from nonebot.adapters.qq import MessageSegment as QQMessageSegment
from nonebot.adapters.qq import Message as QQMessage
from nonebot.adapters.qq.event import (
    C2CMessageCreateEvent,
    GroupAddRobotEvent,
    GroupMessageCreateEvent,
)

from plugins import identities
from plugins.qq_identity_lookup import schedule_identity_lookup
from plugins import qq_fwd
from plugins.config import (
    get_all_channels,
    get_active_user_openids,
    get_qq_group_entries,
    get_channel_translation_config,
    get_steam_polling_snapshot,
    get_x_source_translation_config,
    get_image_card_options,
    get_translation_config,
    get_manual_link_resolution_enabled,
    is_user_authorized,
    USER_NOT_AUTHORIZED_TEXT,
)
from plugins.fetch import (
    is_discord_url,
    fetch_message,
    build_parts,
)
from plugins.sender import send_relay_message
from plugins.message_card import CardSource, card_time, render_configured_card
from plugins.translation import translate_text_parts
from plugins.user_errors import localize_user_error
from plugins.filter import (
    DISCORD_MESSAGE_TYPES,
    X_MESSAGE_TYPES,
    BILIBILI_MESSAGE_TYPES,
    STEAM_MESSAGE_TYPES,
)
from plugins.x_rss import (
    is_x_status_url,
    fetch_x_post,
    render_x_post,
)
from plugins.bilibili_parser import parse_manual_post_url
from plugins.bilibili import fetch_bilibili_manual_post, render_bilibili_post
from plugins.json_io import (
    load_json,
    update_json,
)
from plugins.paths import data_path
from plugins.c2c_consumed import mark_consumed
from plugins.qq_keyboard import send_titled_reply
from plugins.media import AUDIO_EXTS, IMAGE_EXTS, VIDEO_EXTS, fetch_bytes, make_media_link, make_text


relay_command = on_message(
    priority=14,
    block=False
)

_PRIVATE_LINK_RE = re.compile(r'https?://(?:(?!https?://)[^\s<>"“”])+', re.IGNORECASE)


# =====================================================
# group_openid / 用户 openid 自动发现
#
# 机器人被拉进群 / 收到群消息时，自动把群 openid 打印到控制台
# 并写入 data/qq_group_openids.json；收到私聊消息时，把用户
# openid 写入 data/qq_user_openids.json。面板同步后勾选放行，
# 未放行的用户触发 relay 会被拒绝。
# =====================================================

OPENID_FILE = data_path("qq_group_openids.json")
USER_OPENID_FILE = data_path("qq_user_openids.json")


def _qq_bot_id(bot):
    return str(getattr(bot, "self_id", "") or getattr(bot, "id", "") or "").strip()


def save_group_openid(openid, bot_id=""):
    openid = str(openid or "").strip()
    bot_id = str(bot_id or "").strip()
    if not openid:
        return

    def mutate(data):
        if not isinstance(data, dict):
            data = {}
        openids = data.setdefault("group_openids", [])
        if not isinstance(openids, list):
            openids = []
            data["group_openids"] = openids
        changed = False
        if openid not in openids:
            openids.append(openid)
            changed = True
        if bot_id:
            bindings = data.setdefault("group_bot_ids", {})
            if not isinstance(bindings, dict):
                bindings = {}
                data["group_bot_ids"] = bindings
            if bindings.get(openid) != bot_id:
                bindings[openid] = bot_id
                changed = True
        return changed

    update_json(OPENID_FILE, mutate, default={}, indent=4, write_if=bool)

    logger.info(
        "[QQ group_openid] {}（Bot {}）",
        openid,
        bot_id or "未知",
    )


def save_user_openid(openid):
    def mutate(data):
        if not isinstance(data, dict):
            data = {}
        openids = data.setdefault("user_openids", [])
        if openid in openids:
            return False
        openids.append(openid)
        return True

    update_json(USER_OPENID_FILE, mutate, default={}, indent=4, write_if=bool)

    logger.info(
        "[QQ user_openid] {}",
        openid
    )


def _record_user_openid_activity(openid, nickname, last_active, bot_id=""):
    """Persist QQ user discovery and identity outside the event-loop thread."""
    save_user_openid(openid)
    try:
        identities.record_user_identity(
            openid,
            nickname=nickname,
            last_active=last_active,
            bot_id=bot_id,
        )
    except Exception as exc:
        logger.warning("QQ 用户身份资料写入失败，已跳过展示信息更新: {}", exc)


def _record_group_openid_activity(openid, bot_id, group_name, last_active):
    """Persist QQ group discovery and identity outside the event-loop thread."""
    save_group_openid(openid, bot_id)
    try:
        identities.record_group_identity(
            openid,
            group_name=group_name,
            last_active=last_active,
            bot_id=bot_id,
        )
    except Exception as exc:
        logger.warning("QQ 群身份资料写入失败，已跳过展示信息更新: {}", exc)


# =====================================================
# OpenID 身份记录
#
# 在自动发现 openid 的同时，把昵称/群名、最后活动时间记录到
# data/qq_identities.json（独立于白名单的身份资料库）。名称只
# 用于面板展示识别，绝不参与放行判断（qq_user_openids 仍是唯一
# 权限来源）。新发现的用户只记录身份，不会自动加入白名单。
#
# 私聊优先使用事件昵称，缺失时尝试查询；群名按所属 Bot 查询。
# 查询失败时保留已有资料，不影响发现和授权。
# =====================================================

def _event_ts(event):
    """取有限且合理的事件时间（秒）；异常值回退到当前时间。"""
    now = time.time()
    ts = getattr(event, "timestamp", None)
    try:
        if isinstance(ts, datetime.datetime):
            value = ts.timestamp()
        elif isinstance(ts, (int, float)) and not isinstance(ts, bool):
            value = float(ts)
        elif isinstance(ts, str):
            value = float(ts)
        else:
            return now
        if value > 1e12:
            value /= 1000.0
        if not math.isfinite(value) or value <= 0 or value > now + 300:
            return now
        return value
    except (OverflowError, OSError, TypeError, ValueError):
        return now


openid_logger = on_message(
    priority=1,
    block=False
)


@openid_logger.handle()
async def log_group_message_openid(
    bot: Bot,
    event: Event
):

    if not isinstance(
        bot,
        QQBot
    ):
        return

    if isinstance(
        event,
        C2CMessageCreateEvent
    ):

        openid = event.author.user_openid

        # 记录身份：昵称取事件自带，缺失时保持未命名
        username = str(
            getattr(
                event.author,
                "username",
                ""
            ) or ""
        ).strip()

        await asyncio.to_thread(
            _record_user_openid_activity,
            openid,
            username or None,
            _event_ts(event),
            _qq_bot_id(bot),
        )
        if not username:
            schedule_identity_lookup(bot, "users", openid)

        return

    if not isinstance(
        event,
        GroupMessageCreateEvent
    ):
        return

    await asyncio.to_thread(
        _record_group_openid_activity,
        event.group_openid,
        _qq_bot_id(bot),
        None,
        _event_ts(event),
    )
    schedule_identity_lookup(bot, "groups", event.group_openid)


group_notice = on_notice(
    priority=1,
    block=False
)


@group_notice.handle()
async def log_group_add_openid(
    bot: Bot,
    event: Event
):

    if not isinstance(
        bot,
        QQBot
    ):
        return

    if not isinstance(
        event,
        GroupAddRobotEvent
    ):
        return

    await asyncio.to_thread(
        _record_group_openid_activity,
        event.group_openid,
        _qq_bot_id(bot),
        None,
        _event_ts(event),
    )
    schedule_identity_lookup(bot, "groups", event.group_openid)


# =====================================================
# 私聊 relay 命令（引用直发）
#
#   /转发 列表 / /私聊转发   列出全部已注册且 enabled 的群（纯文本，无按钮）
#   /转发 1 3               把引用消息转发到指定群（可多个）
#   /转发 全部              转发到全部可用群
#
# 裸 /转发 仅解析引用的单个链接并回到当前会话。带序号命令的普通内容可回退
# 到最近一条普通私聊（600 秒内）；链接必须引用。命令入口使用用户白名单。
#
# 与 manage.py（priority=20）的关系：本 matcher priority=14 先执行；relay
# 指令会 mark_consumed / stop_propagation，避免 manage.py 再把同一消息当
# 私聊命令回复。授权用户的普通文字只写入最近内容缓存、不消费消息，仍由
# manage.py 回复「未知命令」提示；含链接的内容同样缓存，但会消费事件，
# 不再回复提示。未授权用户不记录内容，由 manage.py 回复准入提示。
# =====================================================

_c2c_locks = WeakValueDictionary()

# 最近一条可转发内容：user_openid -> {"ts", "event", "message", "qq_message"}
_c2c_last_content = {}

CONTENT_MEMORY_SECONDS = 600


def _get_c2c_lock(user_openid):
    lock = _c2c_locks.get(user_openid)
    if lock is None:
        lock = asyncio.Lock()
        _c2c_locks[user_openid] = lock
    return lock


def _stop_propagation():
    """阻止当前事件继续传播到更低优先级 matcher（防止 manage.py 双回复）。

    测试直接调用 handler 时无 current_matcher 上下文，静默忽略。"""
    try:
        from nonebot.internal.matcher import current_matcher
        current_matcher.get().stop_propagation()
    except Exception:
        pass


def _c2c_enabled_groups():
    """私聊可选目标：全部已注册且 enabled 的群（不受测试/正式隔离）"""
    return [
        e for e in get_qq_group_entries()
        if e.get("enabled") and e.get("openid") and not str(e["openid"]).startswith("personal:")
    ]


def _c2c_group_label(group):
    """群显示名：优先名称，其次备注，最后 openid。"""
    return (
        str(group.get("name") or group.get("remark") or "").strip()
        or str(group.get("openid") or "")
    )


def remember_c2c_content(user_openid, event, message, qq_message):
    """记住最近一条可转发内容，供未引用消息时回退。"""
    now = time.monotonic()
    if len(_c2c_last_content) >= 256:
        cutoff = now - CONTENT_MEMORY_SECONDS
        for key, record in list(_c2c_last_content.items()):
            if record.get("ts", 0) < cutoff:
                _c2c_last_content.pop(key, None)
    _c2c_last_content[user_openid] = {
        "ts": now,
        "event": event,
        "message": message,
        "qq_message": qq_message,
    }


def get_c2c_content(user_openid, now_ts=None):
    record = _c2c_last_content.get(user_openid)
    if not record:
        return None
    now = now_ts if now_ts is not None else time.monotonic()
    if now - record["ts"] > CONTENT_MEMORY_SECONDS:
        _c2c_last_content.pop(user_openid, None)
        return None
    return record


def _parse_c2c_relay_indexes(argument, group_count):
    """Parse private relay indexes as bounded ASCII decimal integers."""
    tokens = str(argument or "").split()
    if not tokens:
        return None

    max_digits = len(str(max(0, int(group_count))))
    indexes = []
    for token in tokens:
        if not token or any(char < "0" or char > "9" for char in token):
            return None
        normalized = token.lstrip("0") or "0"
        if len(normalized) > max_digits:
            return None
        index = int(normalized)
        if index < 1 or index > group_count:
            return None
        indexes.append(index)
    return indexes


@relay_command.handle()
async def handle(
    bot: Bot,
    event: Event
):
    from plugins.bot_profiles import scope
    with scope(_qq_bot_id(bot)):
        await _handle_profile(bot, event)


async def _handle_profile(bot, event):

    if not isinstance(
        bot,
        QQBot
    ):

        return

    if not isinstance(
        event,
        C2CMessageCreateEvent
    ):

        return

    qq_message = event.get_message()
    message = event.get_plaintext()
    user = event.author.user_openid

    async with _get_c2c_lock(user):
        stripped = message.strip()

        # ---- 私聊转发命令 ----
        if (
            stripped == "/转发"
            or stripped.startswith("/转发 ")
            or stripped.startswith("/私聊转发")
        ):
            mark_consumed(event)
            await _handle_relay_cmd(bot, event, stripped, user)
            return

        # 普通斜杠命令交给各自处理器，不作为转发内容。
        if stripped.startswith("/"):
            return

        if (
            not message
            and not qq_message["emoji"]
            and not (getattr(event, "attachments", None) or [])
        ):
            return

        # 未授权用户不记录内容，保留 manage.py 的准入提示。
        if not await asyncio.to_thread(is_user_authorized, user):
            return

        remember_c2c_content(user, event, message, qq_message)

        # 链接通常就是待转发内容；缓存后不再让 manage.py 回复「未知命令」。
        # 普通文字保持原有提示，未授权用户仍在上面提前返回。
        if _PRIVATE_LINK_RE.search(message):
            mark_consumed(event)


async def _send_c2c_list(bot, event):
    """发送纯文本目标群名单与转发方法。"""
    groups = await asyncio.to_thread(_c2c_enabled_groups)
    targets = [
        {"openid": str(group.get("openid")), "name": _c2c_group_label(group)}
        for group in groups
    ]
    await send_titled_reply(
        bot,
        event,
        "转发群列表",
        qq_fwd.build_relay_list(targets, allow_all=True),
    )


def _enabled_current_group(group, bot_id):
    return any(str(item.get("openid") or "") == str(group)
               and item.get("enabled") is True
               and (not item.get("bot_id") or str(item.get("bot_id")) == str(bot_id))
               for item in get_qq_group_entries())


async def prepare_quoted_link(message, user):
    text = str((message or {}).get("content") or "")
    extract_single_link(text)
    content = await _prepare_manual_relay_content(message, user=user)
    return await format_manual_relay_content(content, header_parts=1)


async def send_link_reply(bot, event, user, group=None):
    """Reply to an explicitly quoted link after checking current grants."""
    quote = qq_fwd.extract_quoted_message(event)
    if quote is None:
        await send_titled_reply(bot, event, "转发结果", "请引用包含一个链接的消息后发送 /转发。")
        return
    error = qq_fwd.quoted_message_error(quote, bot)
    if error:
        await send_titled_reply(bot, event, "转发结果", error)
        return
    if not await asyncio.to_thread(is_user_authorized, user):
        await send_titled_reply(bot, event, "准入提示", USER_NOT_AUTHORIZED_TEXT)
        return
    if group and not await asyncio.to_thread(_enabled_current_group, group, _qq_bot_id(bot)):
        await send_titled_reply(bot, event, "转发结果", "当前群未启用或不属于此机器人。")
        return
    try:
        parts, media = await prepare_quoted_link(quote, user)
    except _ManualRelayContentError as exc:
        await send_titled_reply(bot, event, "转发结果", str(exc))
        return
    except Exception as exc:
        logger.exception("链接解析失败: {}", exc)
        await send_titled_reply(bot, event, "转发结果", "链接解析失败，请稍后重试。")
        return
    if not await asyncio.to_thread(is_user_authorized, user):
        await send_titled_reply(bot, event, "转发结果", "授权已撤销，转发已取消。")
        return
    if not await asyncio.to_thread(get_manual_link_resolution_enabled):
        await send_titled_reply(bot, event, "转发结果", "手动链接解析已关闭。")
        return
    if group and not await asyncio.to_thread(_enabled_current_group, group, _qq_bot_id(bot)):
        await send_titled_reply(bot, event, "转发结果", "当前群已不可用，转发已取消。")
        return
    from plugins.sender import split_long_text
    try:
        for part in parts:
            if getattr(part, "type", "") == "text":
                for chunk in split_long_text(str(part.data.get("text") or "")):
                    await bot.send(event, QQMessage([QQMessageSegment.text(chunk)]))
            else:
                await bot.send(event, QQMessage([part]))
        for item in media:
            await bot.send(event, QQMessage([item["segment"]]))
    except Exception as exc:
        logger.warning("链接内容发送失败: {}", exc)
        await send_titled_reply(bot, event, "转发结果", "部分内容发送失败，请检查机器人权限和媒体限制。")


async def _handle_relay_cmd(bot, event, stripped, user):

    # 白名单校验：私聊转发仅允许管理面板中勾选放行的用户使用
    active_users = await asyncio.to_thread(get_active_user_openids)
    if user not in active_users:

        logger.info(
            "拒绝未授权用户转发: {}",
            user
        )

        await send_titled_reply(
            bot,
            event,
            "准入提示",
            USER_NOT_AUTHORIZED_TEXT,
        )

        _stop_propagation()
        return

    if stripped == "/转发":
        await send_link_reply(bot, event, user)
        _stop_propagation()
        return

    if (
        stripped in ("/转发 列表", "/私聊转发", "/转发 私聊")
        or stripped.startswith("/转发 列表 ")
        or stripped.startswith("/私聊转发 ")
    ):
        await _send_c2c_list(bot, event)
        _stop_propagation()
        return

    arg = stripped[len("/转发"):].strip() if stripped.startswith("/转发 ") else ""

    groups = await asyncio.to_thread(_c2c_enabled_groups)
    if not groups:
        await send_titled_reply(
            bot,
            event,
            "转发结果",
            "当前没有可用的QQ接收群（请在管理面板勾选）",
        )
        _stop_propagation()
        return

    # /转发 全部：直接发往全部可用群。
    if arg == "全部":
        targets = [str(group.get("openid")) for group in groups]
        await _forward_quoted_or_recent(bot, event, targets, user)
        _stop_propagation()
        return

    # /转发 {序号1} {序号2} ...：按名单序号直接转发。
    indexes = _parse_c2c_relay_indexes(arg, len(groups))
    if indexes is None:
        tokens = arg.split()
        if tokens and all(token.isascii() and token.isdecimal() for token in tokens):
            reply = "无法找到对应的转发群"
        else:
            reply = qq_fwd.USAGE_TEXT
        await send_titled_reply(
            bot,
            event,
            "转发结果",
            reply,
        )
        _stop_propagation()
        return

    targets = []
    seen = set()
    for index in indexes:
        openid = str(groups[index - 1].get("openid"))
        if openid in seen:
            continue
        seen.add(openid)
        targets.append(openid)

    await _forward_quoted_or_recent(bot, event, targets, user)
    _stop_propagation()


async def _forward_quoted_or_recent(bot, event, targets, user):
    """优先转发引用消息，未引用时回退最近一条普通私聊内容。"""
    quote = qq_fwd.extract_quoted_message(event)
    error = qq_fwd.quoted_message_error(quote, bot)
    if error:
        await send_titled_reply(bot, event, "转发结果", error)
        return

    content_event = event
    qq_message = None
    if quote is not None:
        message = quote
    else:
        record = get_c2c_content(user)
        if record is None:
            await send_titled_reply(
                bot, event, "转发结果", qq_fwd.NO_CONTENT_TEXT
            )
            return
        message = qq_fwd.normalize_event_message(record["event"])
        if _PRIVATE_LINK_RE.search(message.get("content") or ""):
            await send_titled_reply(bot, event, "转发结果", "请引用链接消息后再使用转发命令。")
            return
        if not message["content"].strip() and not message["attachments"]:
            await send_titled_reply(
                bot, event, "转发结果", qq_fwd.NO_CONTENT_TEXT
            )
            return
        content_event = record["event"]
        qq_message = record.get("qq_message")

    await _consume_next(
        bot,
        event,
        message,
        targets,
        user,
        qq_message=qq_message,
        content_event=content_event,
    )


@dataclass
class _ManualRelayContent:
    text_parts: list
    media_items: list
    translation_key: tuple | None
    translation_config: dict | None = None
    card_source: CardSource | None = None


class _ManualRelayContentError(Exception):
    """An expected fetch or filtering failure with a user-facing message."""


class _ManualRelaySilentSkip(Exception):
    """内容为空但不应回复提示（如仅启用视频且视频本体拿不到）。"""


def _has_media_fallback(media):
    return any(getattr(item.get("segment"), "type", "") == "text" for item in media)


async def _prepare_discord_relay_content(message, user=None):
    logger.info("检测到Discord消息链接")
    msg, fetch_err = await fetch_message(message)
    if msg is None:
        raise _ManualRelayContentError(
            "获取Discord消息失败"
            + (f"（{localize_user_error(fetch_err)}）" if fetch_err else "")
        )

    # 频道名：面板配置名优先，未配置时由 build_parts 兜底查真实名。
    all_channels = await asyncio.to_thread(get_all_channels)
    msg["channel_name"] = all_channels.get(msg["channel_id"])
    translation_config = await asyncio.to_thread(
        get_channel_translation_config, msg["channel_id"], manual=True
    )
    enabled_types = set(DISCORD_MESSAGE_TYPES)
    text_parts, media_items, has_content = await build_parts(
        msg,
        source_label="手动转发来自",
        enabled_types=enabled_types,
        show_datetime=translation_config.get("show_datetime") is True,
    )
    if not has_content:
        raise _ManualRelayContentError("未能获取可转发的消息内容。")

    media_urls = {item.get("url") for item in media_items}
    expected = [item for item in msg.get("attachments", []) if isinstance(item, dict)
                and str(item.get("filename") or "").lower().endswith(tuple(IMAGE_EXTS | AUDIO_EXTS | VIDEO_EXTS))]
    if any(item.get("url") and item["url"] not in media_urls for item in expected):
        text_parts.append(make_text("\n部分媒体获取失败或超过大小限制。"))

    translation_key = (
        "discord",
        str(msg.get("channel_id") or ""),
        str(msg.get("message_id") or ""),
    )
    detail = " · ".join(value for value in ("#" + str(msg["channel_name"] or msg["channel_id"]), card_time(text_parts)) if value)
    source = CardSource("Discord", msg.get("username") or "Discord", detail,
                        message if enabled_types is None or "链接" in enabled_types else "",
                        avatar_url=msg.get("avatar_url", ""))
    return _ManualRelayContent(text_parts, media_items, translation_key, translation_config, source)


async def _prepare_x_relay_content(message, user=None):
    logger.info("检测到 X 消息链接")
    post, source_name, fetch_err = await fetch_x_post(message)
    if post is None:
        raise _ManualRelayContentError(
            "获取X消息失败"
            + (f"（{localize_user_error(fetch_err)}）" if fetch_err else "")
        )

    x_match = is_x_status_url(message)
    translation_config = await asyncio.to_thread(
        get_x_source_translation_config,
        x_match.group(1) if x_match else source_name,
        manual=True,
    )
    rendered = await render_x_post(
        post,
        source_name,
        enabled_types=set(X_MESSAGE_TYPES),
        show_datetime=translation_config.get("show_datetime") is True,
        include_quote_media=True,
    )
    if rendered is None:
        raise _ManualRelayContentError("未能获取可转发的消息内容或媒体。")

    text_parts, media_items = rendered
    expected_media = list(post.get("media") or [])
    if isinstance(post.get("quote"), dict):
        expected_media += list(post["quote"].get("media") or [])
    delivered_urls = {item.get("url") for item in media_items}
    if (_has_media_fallback(media_items) or
            any(item.get("url") not in delivered_urls for item in expected_media if isinstance(item, dict))):
        text_parts.append(make_text("\n部分媒体获取失败或超过大小限制。"))
    translation_key = ("x_manual", str(post.get("id") or ""))
    attribution = f"转发 {post['rt_author']}" if post.get("is_retweet") and post.get("rt_author") else ""
    detail = " · ".join(value for value in (card_time(text_parts), attribution) if value)
    source = CardSource("X", post.get("author") or source_name, detail, post.get("link") or message,
                        avatar_url=post.get("avatar_url", ""))
    return _ManualRelayContent(text_parts, media_items, translation_key, translation_config, source)


async def _prepare_bilibili_relay_content(message, user=None):
    logger.info("检测到 Bilibili 投稿链接")
    post, source_name, fetch_err = await fetch_bilibili_manual_post(message)
    if post is None:
        raise _ManualRelayContentError(
            "获取Bilibili投稿失败"
            + (f"（{localize_user_error(fetch_err)}）" if fetch_err else "")
        )

    enabled_types = set(BILIBILI_MESSAGE_TYPES)
    rendered = await render_bilibili_post(
        post,
        source_name,
        enabled_types=enabled_types,
    )
    if rendered is None:
        raise _ManualRelayContentError("未能获取可转发的投稿内容或媒体。")

    text_parts, media_items = rendered
    if _has_media_fallback(media_items):
        text_parts.append(make_text("\n部分图片获取失败或超过大小限制。"))
    if str(post.get("post_type") or "视频") == "视频" and not any(
        item.get("kind") == "视频" for item in media_items
    ):
        text_parts.append(make_text("\n视频获取失败或超过大小限制。"))
    translation_key = ("bilibili_manual", str(post.get("id") or ""))
    source = CardSource("Bilibili", post.get("author") or source_name, post.get("post_type") or "投稿",
                        post.get("link", "") if enabled_types is None or "链接" in enabled_types else "",
                        avatar_url=post.get("avatar_url", ""))
    return _ManualRelayContent(text_parts, media_items, translation_key, card_source=source)


_STEAM_STORE_URL = re.compile(r"^https://store\.steampowered\.com/app/([1-9]\d*)(?:/[^?#\s]*)?(?:\?[^#\s]*)?(?:#[^\s]*)?$", re.I)
_STEAM_NEWS_URL = re.compile(
    r"^https://(?:store\.steampowered\.com/news/app/([1-9]\d*)/view/([1-9]\d*)|"
    r"steamcommunity\.com/(?:app|games)/([1-9]\d*)/announcements/detail/([1-9]\d*))/?(?:[?#][^\s]*)?$", re.I
)


async def _prepare_steam_news_content(match, url):
    from plugins.steam import _get
    appid = match.group(1) or match.group(3)
    item_id = match.group(2) or match.group(4)
    try:
        response = await _get("https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/",
                              {"appid": appid, "count": 100, "maxlength": 0})
        payload = response.json().get("appnews", {})
        if str(payload.get("appid")) != appid:
            raise ValueError("游戏编号不匹配")
        item = next((row for row in payload.get("newsitems", [])
                     if isinstance(row, dict) and str(row.get("gid")) == item_id), None)
        if not item or not item.get("title"):
            raise ValueError("未找到该公告或新闻")
        body = re.sub(r"\[/?[^\]]+\]", "", str(item.get("contents") or "")).strip()
        text = "【Steam · 新闻】\n" + str(item["title"]).strip()
        if body:
            text += "\n" + body
        text += "\n" + url
    except Exception as exc:
        logger.warning("获取 Steam 新闻失败: {}", exc)
        raise _ManualRelayContentError("获取 Steam 公告或新闻失败，内容可能不可用或超出可查询范围。") from exc
    return _ManualRelayContent([make_text(text)], [], ("steam_news_manual", appid, item_id),
                               card_source=CardSource("Steam", "Steam", "新闻", url))


async def _prepare_steam_relay_content(match, user=None):
    from plugins.steam import _details
    appid = match.group(1)
    enabled = set(STEAM_MESSAGE_TYPES)
    if not enabled:
        raise _ManualRelayContentError("消息被筛选，未转发")
    try:
        region = (await asyncio.to_thread(get_steam_polling_snapshot)).get("region", "CN")
        game = await _details(appid, region, {})
        if game.get("type") != "game":
            raise ValueError("该商店页面不是游戏")
    except Exception as exc:
        logger.warning("获取 Steam 游戏失败: {}", exc)
        raise _ManualRelayContentError("获取 Steam 游戏页面失败") from exc
    url = "https://store.steampowered.com/app/" + appid + "/"
    lines = []
    if "文字" in enabled:
        lines.append(str(game["name"]))
        price = game.get("price") or {}
        if game.get("free"):
            lines.append("免费游玩")
        elif price.get("final_formatted"):
            lines.append("价格：" + str(price["final_formatted"]))
        release = game.get("release") or {}
        if release.get("date"):
            lines.append("发行日期：" + str(release["date"]))
    if "链接" in enabled:
        lines.append(url)
    media = []
    image = "https://cdn.cloudflare.steamstatic.com/steam/apps/" + appid + "/header.jpg"
    if "图片" in enabled:
        data = await fetch_bytes(image)
        segment = QQMessageSegment.file_image(data, "steam-cover.jpg") if data else make_media_link("图片", image)
        media.append({"kind": "图片", "url": image, "segment": segment})
    if not lines and not media:
        raise _ManualRelayContentError("消息被筛选，未转发")
    source = CardSource("Steam", game["name"] if "文字" in enabled else "Steam", "商店游戏",
                        url if "链接" in enabled else "", avatar_url=image if "图片" in enabled else "")
    return _ManualRelayContent([make_text("\n".join(lines))] if lines else [], media,
                               ("steam_manual", appid), card_source=source)


def extract_single_link(text, *, required=True):
    """Validate the number of URL occurrences before any network request."""
    links = _PRIVATE_LINK_RE.findall(str(text or ""))
    if len(links) > 1:
        raise _ManualRelayContentError("消息中包含多个链接，请只引用包含一个链接的消息。")
    if not links:
        if required:
            raise _ManualRelayContentError("请引用包含一个链接的消息。")
        return None
    return links[0].rstrip(".,，。！!；;）)】]〉>、\"'")


def _youtube_video_id(url):
    try:
        parsed = urlsplit(url)
        host = (parsed.hostname or "").lower()
        parts = [part for part in parsed.path.split("/") if part]
        if host in ("youtu.be", "www.youtu.be") and len(parts) == 1:
            candidate = parts[0]
        elif host in ("youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"):
            if parsed.path == "/watch":
                ids = parse_qs(parsed.query).get("v", [])
                candidate = ids[0] if len(ids) == 1 else ""
            elif len(parts) == 2 and parts[0] in ("shorts", "live", "embed"):
                candidate = parts[1]
            else:
                candidate = ""
        else:
            candidate = ""
        return candidate if re.fullmatch(r"[A-Za-z0-9_-]{11}", candidate) else None
    except ValueError:
        return None


async def _prepare_youtube_relay_content(video_id):
    from plugins.youtube import _youtube_get, _render_post
    url = "https://www.youtube.com/watch?v=" + video_id
    try:
        response = await _youtube_get("https://www.youtube.com/oembed", params={"url": url, "format": "json"}, timeout=20)
        response.raise_for_status()
        info = response.json()
        title = str(info.get("title") or "").strip()
        if not title:
            raise ValueError("视频标题不可用")
        post = {"id": video_id, "title": title, "author": str(info.get("author_name") or ""),
                "link": url, "thumbnail": "https://i.ytimg.com/vi/" + video_id + "/hqdefault.jpg"}
        parts, media = await _render_post(post, {})
        if _has_media_fallback(media):
            parts.append(make_text("\n封面获取失败或超过大小限制。"))
    except Exception as exc:
        logger.warning("获取 YouTube 视频失败: {}", exc)
        raise _ManualRelayContentError("获取 YouTube 视频失败，请检查链接及网络。") from exc
    return _ManualRelayContent(parts, media, ("youtube_manual", video_id),
                               card_source=CardSource("YouTube", post["author"] or "YouTube", "视频", url,
                                                      avatar_url=post["thumbnail"]))


async def _prepare_manual_relay_content(
    message,
    qq_message=None,
    content_event=None,
    user=None,
):
    original_text = str((message or {}).get("content") or "").strip()
    text = extract_single_link(original_text, required=False)
    if text is not None and not await asyncio.to_thread(get_manual_link_resolution_enabled):
        raise _ManualRelayContentError("手动链接解析已关闭。")
    if text is None:
        text = original_text
    elif _youtube_video_id(text):
        return await _prepare_youtube_relay_content(_youtube_video_id(text))
    if is_discord_url(text):
        return await _prepare_discord_relay_content(text, user)
    if is_x_status_url(text):
        return await _prepare_x_relay_content(text, user)
    if parse_manual_post_url(text):
        return await _prepare_bilibili_relay_content(text, user)
    steam_news = _STEAM_NEWS_URL.fullmatch(text)
    if steam_news:
        return await _prepare_steam_news_content(steam_news, text)
    steam_match = _STEAM_STORE_URL.fullmatch(text)
    if steam_match:
        return await _prepare_steam_relay_content(steam_match, user)
    if _PRIVATE_LINK_RE.search(original_text):
        raise _ManualRelayContentError("不支持此链接，或链接格式无效。")

    text_parts, media_items = await qq_fwd.build_forward_content(qq_fwd.relay_message_payload(message or {}))

    if qq_message is not None and qq_message["emoji"]:
        # QQ 表情不在 get_plaintext() 中；优先保留原有文本和表情段。
        emoji_parts = [
            (QQMessageSegment.text(qq_fwd.clean_share_card_text(segment.data.get("text", "")))
             if segment.type == "text" else segment.copy())
            for segment in qq_message
            if segment.type in ("text", "emoji")
        ]
        if emoji_parts:
            text_parts = emoji_parts

    event_id = str(getattr(content_event, "id", "") or "")
    translation_key = ("qq_c2c", event_id) if event_id else None
    return _ManualRelayContent(text_parts, media_items, translation_key)


async def format_manual_relay_content(content, *, header_parts=0, qq_sender=None):
    translation = content.translation_config
    if translation is None:
        translation = await asyncio.to_thread(get_translation_config)
    translated = await translate_text_parts(content.text_parts, content.translation_key,
                                            skip_leading_parts=header_parts, config=translation)
    options = await asyncio.to_thread(get_image_card_options)
    source = content.card_source
    if source is None:
        source = CardSource("QQ", "手动转发")
        if qq_sender is not None and options.get("image_card_enabled", True):
            source = await qq_fwd.qq_card_source(qq_sender)
    return await render_configured_card(source, options, content.text_parts, translated,
                                        content.media_items, translation, header_parts=header_parts)


async def _consume_next(
    bot,
    event,
    message,
    targets,
    user,
    qq_message=None,
    content_event=None,
):

    # 准入复查：授权状态可能在引用内容后被撤销，未获准不再转发。
    if not await asyncio.to_thread(is_user_authorized, user):
        await send_titled_reply(
            bot,
            event,
            "准入提示",
            USER_NOT_AUTHORIZED_TEXT,
        )
        _stop_propagation()
        return

    groups = [str(group) for group in targets or [] if group]
    if not groups:

        await send_titled_reply(
            bot,
            event,
            "转发结果",
            "无法找到对应的转发群",
        )

        _stop_propagation()
        return

    try:
        content = await _prepare_manual_relay_content(
            message,
            qq_message=qq_message,
            content_event=content_event,
            user=user,
        )
    except _ManualRelaySilentSkip:
        _stop_propagation()
        return
    except _ManualRelayContentError as exc:
        await send_titled_reply(bot, event, "转发结果", str(exc))
        _stop_propagation()
        return

    text = str((message or {}).get("content") or "").strip()
    text_parts, media_items = await format_manual_relay_content(
        content,
        qq_sender=message,
        header_parts=1 if (
            is_discord_url(text)
            or is_x_status_url(text)
            or parse_manual_post_url(text)
        ) else 0,
    )

    if not await asyncio.to_thread(is_user_authorized, user):
        await send_titled_reply(bot, event, "转发结果", "授权已撤销，转发已取消。")
        return
    if _PRIVATE_LINK_RE.search(text) and not await asyncio.to_thread(get_manual_link_resolution_enabled):
        await send_titled_reply(bot, event, "转发结果", "手动链接解析已关闭。")
        return
    current_groups = {str(group.get("openid")) for group in await asyncio.to_thread(_c2c_enabled_groups)}
    originally_selected = set(groups)
    groups = [group for group in groups if group in current_groups]
    if not groups:
        await send_titled_reply(bot, event, "转发结果", "目标群已不可用，转发已取消。")
        return

    ok_map = await send_relay_message(
        text_parts,
        media_items,
        groups=groups,
        channel_id="qq_manual:" + _qq_bot_id(bot) + ":" + str(user),
        message_id=str(getattr(event, "id", "") or ""),
        strict_media=bool(_PRIVATE_LINK_RE.search(text)),
    )

    if ok_map and set(ok_map) == set(groups) and all(ok_map.values()) and set(groups) == originally_selected:
        result = "转发成功"
    else:
        result = "部分内容或目标群未成功转发，请检查媒体和目标群状态。"

    await send_titled_reply(
        bot,
        event,
        "转发结果",
        result,
    )
    _stop_propagation()
