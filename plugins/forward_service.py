"""Discord 自动转发共用的消息准备流程。

实时转发、启动补发和失败重试都使用同一套 Discord 消息渲染与翻译规则，
这里只负责把规范化消息准备成可交给 sender 的文本段和媒体项；目标群、
游标、统计与重试仍由各自调用方负责。
"""

import asyncio

from plugins.config import get_channel_filter, get_channel_translation_config
from plugins.fetch import build_parts, discord_message_link
from plugins.filter import MESSAGE_TYPE_LINK, get_enabled_message_types
from plugins.message_card import CardSource, card_time, part_text, render_forward_card
from plugins.translation import translate_text_parts


async def load_channel_filter(channel_id):
    """在线程池读取当前 Discord 频道筛选设置。"""
    return await asyncio.to_thread(get_channel_filter, channel_id)


async def prepare_discord_message(
    message,
    channel_id,
    message_id,
    source_label="自动转发来自",
    filter_config=None,
):
    """渲染并翻译一条 Discord 消息，返回 ``(text_parts, media_items)``。

    消息经过当前消息类型筛选后没有可发送内容时返回 ``None``；调用方
    应将这类消息标记为已处理，但不要计入发送成功。``filter_config``
    可由实时/补发调用方传入，避免在一次处理内重复读取配置。
    """
    if filter_config is None:
        filter_config = await load_channel_filter(channel_id)
    translation_config = await asyncio.to_thread(
        get_channel_translation_config,
        channel_id,
    )

    enabled_types = get_enabled_message_types(filter_config)
    text_parts, media_items, has_content = await build_parts(
        message,
        source_label=source_label,
        enabled_types=enabled_types,
        show_datetime=translation_config.get("show_datetime") is True,
    )
    if not has_content:
        return None

    original = text_parts
    text_parts = await translate_text_parts(
        text_parts,
        ("discord", str(channel_id), str(message_id)),
        skip_leading_parts=1,
        config=translation_config,
    )
    if text_parts and filter_config.get("image_card_enabled", True):
        header = part_text(original[0]).split("\n", 1)[0]
        channel = message.get("channel_name") or header.removeprefix("【Discord】#").rsplit(" · ", 1)[0]
        detail = " · ".join(value for value in (f"#{channel}", card_time(original)) if value)
        url = ""
        if enabled_types is None or MESSAGE_TYPE_LINK in enabled_types:
            url = await discord_message_link(message, channel_id, message_id)
        source = CardSource("Discord", message.get("username") or "unknown", detail, url,
                            avatar_url=message.get("avatar_url", ""))
        return await render_forward_card(source, filter_config.get("image_card_theme", "dark"),
                                         original, text_parts, media_items, translation_config,
                                         show_link_qr=filter_config.get("image_card_show_link_qr", True))
    return text_parts, media_items
