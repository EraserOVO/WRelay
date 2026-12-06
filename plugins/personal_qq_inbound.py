"""Authorized personal QQ commands; never automatically relay group messages."""
import asyncio
import base64
import time
from collections import OrderedDict
from weakref import WeakValueDictionary

from nonebot import on_message, logger
from nonebot.adapters.onebot.v11 import Bot, MessageEvent, Message as OneBotMessage, MessageSegment as OneBotSegment
from nonebot.adapters.qq import Message, MessageSegment as Segment

from plugins import config, personal_qq
from plugins.json_io import run_in_thread_to_completion, update_json

_events = OrderedDict()
_recent = {}
_locks = WeakValueDictionary()
_seen = OrderedDict()
TTL = 600
LIMIT = 1000


def user_id(event):
    return "personal:" + str(event.user_id)


def conversation(bot, event):
    group = getattr(event, "group_id", None)
    return (str(bot.self_id), str(group) if group is not None else "private:" + str(event.user_id), str(event.user_id))


def _prune():
    now = time.monotonic()
    for cache in (_events, _seen):
        while cache and (len(cache) > LIMIT or next(iter(cache.values()))[0] < now - TTL):
            cache.popitem(last=False)
    for key, value in list(_recent.items()):
        if value not in _events:
            _recent.pop(key, None)


def remember(bot, event):
    key = (*conversation(bot, event)[:2], str(event.message_id))
    _events[key] = (time.monotonic(), event)
    _events.move_to_end(key)
    _recent[conversation(bot, event)] = key
    _prune()


def clear_connection(uin):
    for key in list(_events):
        if key[0] == str(uin):
            _events.pop(key, None)
    _prune()


def content_event(bot, event, *, require_quote=False):
    _prune()
    replies = [str(s.data.get("id", "")) for s in event.message if s.type == "reply"]
    if not replies and getattr(event, "reply", None) is not None:
        replies = [str(event.reply.message_id)]
    if require_quote and not replies:
        return None
    key = ((*conversation(bot, event)[:2], replies[0]) if replies
           else _recent.get(conversation(bot, event)))
    record = _events.get(key)
    return record[1] if record else None


async def registration_nickname(bot, event):
    """Prefer the event nickname; an optional protocol lookup fills missing data."""
    nickname = str(getattr(event.sender, "nickname", "") or "").strip()
    if nickname:
        return nickname[:80]
    try:
        info = await asyncio.wait_for(bot.get_stranger_info(user_id=int(event.user_id)), 5)
        if isinstance(info, dict) and str(info.get("user_id", event.user_id)) == str(event.user_id):
            return str(info.get("nickname") or "").strip()[:80]
    except Exception:
        logger.info("个人 QQ 用户昵称查询不可用，继续登记")
    return ""


def register_user(event, nickname=""):
    """An explicit request is discoverable but never grants permission."""
    def mutate(data):
        entries = data.setdefault("qq_user_openids", [])
        for item in entries:
            if item.get("openid") == user_id(event):
                if not item.get("qq_id"):
                    item["qq_id"] = str(event.user_id)
                if nickname and not item.get("name"):
                    item["name"] = nickname
                return
        if len(entries) >= LIMIT:
            raise ValueError("用户登记已达上限，请联系管理员")
        entries.append({"openid": user_id(event), "enabled": False,
                        "name": nickname, "qq_id": str(event.user_id),
                        "remark": "个人 QQ 注册申请"})
    from plugins import bot_profiles
    if bot_profiles.ids(config.SETTINGS_FILE):
        # CURRENT is inherited from the inbound account context. A revision
        # check prevents a concurrent panel edit from being overwritten.
        for attempt in range(3):
            revision = bot_profiles.revision(config.SETTINGS_FILE)
            data = bot_profiles.read(config.SETTINGS_FILE)
            mutate(data)
            try:
                bot_profiles.save(config.SETTINGS_FILE, data, expected_revision=revision)
                break
            except bot_profiles.ConcurrentWriteError:
                if attempt == 2:
                    raise
    else:
        update_json(config.SETTINGS_FILE, mutate, default={})


def targets(bot, event):
    entries = config.get_qq_group_entries()
    group_id = getattr(event, "group_id", None)
    if group_id is not None:
        source = "personal:" + str(group_id)
        if not any(e.get("openid") == source and e.get("enabled")
                   and e.get("bot_id") == "personal:" + str(bot.self_id) for e in entries):
            return []
        related = config.get_related_group_openids(source)
        return [e for e in entries if e.get("enabled") and e.get("openid") in related]
    # Explicitly authorized private commands use the same global target selection as official C2C.
    return [e for e in entries if e.get("enabled") and e.get("openid")]


async def reply(bot, event, text, *, title="消息", result_targets=()):
    # No automatic retry for replies whose outcome is unknown.
    from nonebot.adapters.onebot.v11 import MessageSegment
    from plugins.qq_keyboard import group_reply_card
    pages = await group_reply_card(title, text, result_targets=result_targets)
    if pages:
        for data in pages:
            await bot.send(event, MessageSegment.image("base64://" + base64.b64encode(data).decode("ascii")))
        return
    await bot.send(event, str(text))


async def prepare(event, *, resolve_links=True):
    from plugins import command
    from plugins.media import fetch_bytes
    from plugins.qq_fwd import clean_share_card_text
    text = event.get_plaintext().strip()
    if resolve_links and command._PRIVATE_LINK_RE.search(text):
        content = await command._prepare_manual_relay_content({"content": text}, user=user_id(event))
        return await command.format_manual_relay_content(content, header_parts=1)
    parts, media = [], []
    for segment in event.message:
        if segment.type == "text":
            parts.append(Segment.text(clean_share_card_text(segment.data["text"])))
        elif segment.type == "face":
            parts.append(Segment.text("[表情 " + str(segment.data.get("id", "")) + "]"))
        elif segment.type == "at":
            parts.append(Segment.text("@" + str(segment.data.get("qq", ""))))
        elif segment.type in ("image", "record", "video"):
            url = segment.data.get("url") or segment.data.get("file") or ""
            if not str(url).startswith(("https://", "http://")):
                raise ValueError("媒体没有可访问的网络地址，不能转发本地路径")
            data = await fetch_bytes(url)
            if not data:
                raise ValueError("媒体下载失败或超过大小限制")
            kind = {"image": "图片", "record": "音频", "video": "视频"}[segment.type]
            constructor = {"image": Segment.file_image, "record": Segment.file_audio,
                           "video": Segment.file_video}[segment.type]
            media.append({"kind": kind, "url": url, "segment": constructor(data)})
        elif segment.type != "reply":
            raise ValueError("该消息包含暂不支持的附件类型")
    content = command._ManualRelayContent(parts, media, ("qq_group", str(event.message_id)))
    sender = getattr(event, "sender", None)
    return await command.format_manual_relay_content(content, qq_sender={
        "author_qq_id": getattr(event, "user_id", ""),
        "author_name": getattr(sender, "card", None) or getattr(sender, "nickname", ""),
        "author_avatar_url": getattr(sender, "avatar_url", ""),
    })


async def reply_link(bot, event):
    from plugins import command
    original = content_event(bot, event, require_quote=True)
    if original is None:
        await reply(bot, event, "请引用本次连接收到的包含一个链接的消息。")
        return
    if str(original.user_id) == str(bot.self_id) or getattr(original.sender, "role", None) == "bot":
        await reply(bot, event, "请引用普通用户的消息。")
        return
    group_id = getattr(event, "group_id", None)
    group = "personal:" + str(group_id) if group_id is not None else None
    bot_id = "personal:" + str(bot.self_id)
    if group and not await asyncio.to_thread(command._enabled_current_group, group, bot_id):
        await reply(bot, event, "当前群未启用或不属于此机器人。")
        return
    try:
        parts, media = await command.prepare_quoted_link({"content": original.get_plaintext()}, user_id(event))
    except command._ManualRelayContentError as exc:
        await reply(bot, event, str(exc))
        return
    except Exception as exc:
        logger.exception("链接解析失败: {}", exc)
        await reply(bot, event, "链接解析失败，请稍后重试。")
        return
    if not await asyncio.to_thread(config.is_user_authorized, user_id(event)):
        await reply(bot, event, "授权已撤销，转发已取消。")
        return
    if not await asyncio.to_thread(config.get_manual_link_resolution_enabled):
        await reply(bot, event, "手动链接解析已关闭。")
        return
    if group and not await asyncio.to_thread(command._enabled_current_group, group, bot_id):
        await reply(bot, event, "当前群已不可用，转发已取消。")
        return
    try:
        for part in parts:
            converted = personal_qq.convert_message(Message([part]))
            await bot.send(event, OneBotMessage([OneBotSegment(**item) for item in converted]))
        for item in media:
            converted = personal_qq.convert_message(Message([item["segment"]]))
            await bot.send(event, OneBotMessage([OneBotSegment(**part) for part in converted]))
    except Exception as exc:
        logger.warning("链接内容发送失败: {}", exc)
        await reply(bot, event, "部分内容发送失败，请检查机器人权限和媒体限制。")


async def forward(bot, event, text):
    from plugins.qq_fwd import parse_relay, _selected_targets, build_relay_list
    from plugins.sender import send_relay_message
    if text.strip() == "/转发":
        await reply_link(bot, event)
        return
    available = await asyncio.to_thread(targets, bot, event)
    kind, numbers = parse_relay(text)
    private = getattr(event, "group_id", None) is None
    if kind == "list":
        await reply(bot, event, build_relay_list(available, allow_all=private), title="转发群列表")
        return
    selected = available if private and text.strip() == "/转发 全部" else (
        _selected_targets(available, numbers) if kind == "forward" else None)
    if not selected:
        await reply(bot, event, "请发送 /转发 列表，再引用消息发送 /转发 序号。")
        return
    original = content_event(bot, event)
    if original is None:
        await reply(bot, event, "没有可转发内容：请引用最近十分钟内本次连接收到的普通消息，或先发送内容。")
        return
    from plugins.command import _ManualRelaySilentSkip, _ManualRelayContentError, _PRIVATE_LINK_RE
    if private and _PRIVATE_LINK_RE.search(original.get_plaintext()) and content_event(bot, event, require_quote=True) is None:
        await reply(bot, event, "请引用链接消息后再使用转发命令。")
        return
    try:
        parts, media = await prepare(original) if private else await prepare(original, resolve_links=False)
    except _ManualRelaySilentSkip:
        return
    except _ManualRelayContentError as exc:
        await reply(bot, event, str(exc))
        return
    if not media and not any(str(part.data.get("text", "")).strip() for part in parts):
        await reply(bot, event, "引用的消息没有可转发的内容")
        return
    # Recheck grants and routing after media/network work.
    if not await asyncio.to_thread(config.is_user_authorized, user_id(event)):
        await reply(bot, event, "未授权，转发已取消")
        return
    if private and _PRIVATE_LINK_RE.search(original.get_plaintext()) and not await asyncio.to_thread(config.get_manual_link_resolution_enabled):
        await reply(bot, event, "手动链接解析已关闭。")
        return
    valid = {e["openid"] for e in await asyncio.to_thread(targets, bot, event)}
    groups = [e["openid"] for e in selected if e["openid"] in valid]
    result = await send_relay_message(parts, media, groups=groups,
        channel_id="qq_manual:" + ":".join(conversation(bot, event)), message_id=str(event.message_id),
        strict_media=private and bool(_PRIVATE_LINK_RE.search(original.get_plaintext()))) if groups else {}
    if private:
        await reply(bot, event, "转发成功" if result and set(result) == set(groups) and all(result.values()) and len(groups) == len(selected) else "部分内容或目标群未成功转发，请查看消息追踪及待确认投递")
        return
    result_targets = [(str(item.get("name") or item.get("remark") or item["openid"]).strip(),
                       bool(result.get(item["openid"]))) for item in selected]
    lines = ["{}：{}".format(name, "已确认送达" if delivered else "未确认送达")
             for name, delivered in result_targets]
    if any(not delivered for _, delivered in result_targets):
        lines.append("请查看消息追踪及待确认投递。")
    await reply(bot, event, "\n".join(lines), title="转发结果", result_targets=result_targets)


async def confirm_restart(bot):
    from plugins import manage
    async with manage._restart_confirm_lock:
        data = await manage._load_restart_pending_async()
        if not isinstance(data, dict) or data.get("bot_id") != "personal:" + str(bot.self_id):
            return
        user = data.get("openid", "")
        stamp = data.get("time")
        if (not isinstance(user, str) or not user.startswith("personal:")
                or type(stamp) not in (int, float) or not -60 <= time.time() - stamp <= 300):
            await manage._clear_restart_pending_async()
            return
        try:
            from plugins.bot_profiles import scope
            with scope("personal:" + str(bot.self_id)):
                authorized = await asyncio.to_thread(config.is_user_authorized, user)
            if authorized:
                from nonebot.adapters.onebot.v11 import MessageSegment
                from plugins.qq_keyboard import group_reply_card
                with scope("personal:" + str(bot.self_id)):
                    pages = await group_reply_card("机器人重启", "重启完毕")
                if pages:
                    for page in pages:
                        segment = MessageSegment.image("base64://" + base64.b64encode(page).decode("ascii"))
                        await bot.send_private_msg(user_id=int(user.split(":", 1)[1]), message=segment)
                else:
                    await bot.send_private_msg(user_id=int(user.split(":", 1)[1]), message="重启完毕")
        except Exception as exc:
            logger.warning("个人 QQ 重启确认失败: {}", type(exc).__name__)
        finally:
            await manage._clear_restart_pending_async()


async def dispatch(bot, event):
    sender = personal_qq.connected_bots().get("personal:" + str(bot.self_id))
    if sender is None or sender.bot is not bot or str(event.self_id) != str(bot.self_id):
        return
    accounts = await asyncio.to_thread(personal_qq.config.enabled_connections)
    account = accounts.get(str(bot.self_id))
    if not account or (sender.token is not None and sender.token != account["token"]):
        return
    if str(event.user_id) == str(bot.self_id) or getattr(event.sender, "role", None) == "bot":
        return
    key = (*conversation(bot, event)[:2], str(event.message_id))
    _prune()
    if key in _seen:
        return
    _seen[key] = (time.monotonic(), None)
    text = event.get_plaintext().strip()
    private = getattr(event, "group_id", None) is None
    if private and text == "/注册":
        nickname = await registration_nickname(bot, event)
        await run_in_thread_to_completion(register_user, event, nickname)
        await reply(bot, event, "已登记个人 QQ。\nQQ 账号：{}\n昵称：{}\n请联系管理员在 QQ → QQ 页的白名单中明确启用。".format(
            event.user_id, nickname or "未获取"))
        return
    authorized = await asyncio.to_thread(config.is_user_authorized, user_id(event))
    if text.startswith("/"):
        if not authorized:
            await reply(bot, event, "未授权，请先私聊 /注册 并联系管理员启用白名单")
            return
        if text == "/转发" or text.startswith("/转发 "):
            await forward(bot, event, text)
        elif private:
            from plugins import manage
            command, *args = text.split()
            result = await manage._dispatch(command, args)
            normalized_cmd, _ = manage._normalize_management_command(command, args)
            await reply(bot, event, result, title=manage._reply_title(normalized_cmd, result))
        return
    if private:
        if authorized:
            remember(bot, event)
    else:
        if not await asyncio.to_thread(config.is_group_registered, "personal:" + str(event.group_id), sender.self_id):
            return
        remember(bot, event)


personal_messages = on_message(priority=5, block=False)


@personal_messages.handle()
async def handle(bot: Bot, event: MessageEvent):
    if not isinstance(bot, Bot) or not isinstance(event, MessageEvent):
        return
    lock = _locks.setdefault(conversation(bot, event), asyncio.Lock())
    async with lock:
        try:
            from plugins.bot_profiles import scope
            with scope("personal:" + str(bot.self_id)):
                await dispatch(bot, event)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.warning("个人 QQ 入站处理失败: {}", type(exc).__name__)
            await reply(bot, event, "处理失败，请检查连接、授权及待确认投递")
