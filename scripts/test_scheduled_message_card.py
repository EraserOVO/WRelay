"""定时消息卡片与单次计划投递的针对性检查。"""
import asyncio
from io import BytesIO
from datetime import datetime, timedelta
from pathlib import Path
import sys
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from card_font_support import builtin_card_fonts
import nonebot
nonebot.init()

from nonebot.adapters.qq import MessageSegment
from plugins import scheduled_message as scheduled
from plugins import message_card
from plugins.message_card import CardSource, render_configured_card
from plugins.media import make_text


async def main():
    text = [make_text("定时正文")]
    video = {"kind": "定时视频", "segment": MessageSegment.file_video(b"video", "v.mp4")}
    source = CardSource("WRelay", "消息标题", header_metadata="定时消息")
    plain, media = await render_configured_card(source, {"image_card_enabled": False}, text, text, [video], header_parts=0)
    assert plain == text and media == [video]
    plain, media = await render_configured_card(source, {"image_card_enabled": True}, text, text, [video], header_parts=0)
    assert not plain and media[0]["card_part"] == "page-1" and media[1]["segment"] == video["segment"]
    plain, media = await render_configured_card(source, {"image_card_enabled": True}, [], [], [video], header_parts=0)
    assert not plain and media == [video]
    from PIL import Image
    image = BytesIO()
    Image.new("RGB", (12, 12), "red").save(image, format="PNG")
    picture = {"kind": "定时图片", "segment": MessageSegment.file_image(image.getvalue(), "p.png")}
    with mock.patch.object(message_card, "_png_page", wraps=message_card._png_page) as page:
        plain, media = await render_configured_card(source, {"image_card_enabled": True}, text, text, [picture], header_parts=0)
    header = page.call_args.args[1]
    assert [row[1] for row in header] == [35, 25]
    assert ["".join(run[0] for run in row[2]) for row in header] == ["消息标题", "定时消息"]
    assert any(row[1] == 38 for row in page.call_args.args[2]), "正文应使用普通转发行距"
    assert not plain and len(media) == 1 and media[0]["card_part"] == "page-1"

    due = datetime.now() - timedelta(seconds=1)
    message = {"id": "once", "content": "定时正文", "schedule_type": "once", "target_mode": "all"}
    send = mock.AsyncMock(return_value={"g": True})
    with mock.patch.object(scheduled, "get_scheduled_message_config", return_value={"target_groups": [], "messages": [message]}), \
         mock.patch.object(scheduled, "_try_next_scheduled_at", return_value=(due, False)), \
         mock.patch.object(scheduled, "_message_target_groups", return_value=["g"]), \
         mock.patch.object(scheduled, "set_scheduled_message_execution", return_value=True), \
         mock.patch.object(scheduled, "get_image_card_options", return_value={"image_card_enabled": True, "image_card_show_link_qr": True, "scheduled_image_card_show_link_qr": False}), \
         mock.patch.object(scheduled, "render_configured_card", wraps=scheduled.render_configured_card) as render, \
         mock.patch.object(scheduled, "send_relay_message", send), \
         mock.patch.object(scheduled.asyncio, "sleep", side_effect=asyncio.CancelledError):
        try:
            await scheduled._scheduled_owner_loop()
        except asyncio.CancelledError:
            pass
    assert send.await_count == 1
    assert send.await_args.kwargs["message_id"] == due.isoformat()
    assert send.await_args.args[1][0]["card_part"] == "page-1"
    assert render.await_args.args[1]["image_card_show_link_qr"] is False
    message["title"] = "消息标题"
    send.reset_mock()
    with mock.patch.object(scheduled, "get_scheduled_message_config", return_value={"target_groups": [], "messages": [message]}), \
         mock.patch.object(scheduled, "_try_next_scheduled_at", return_value=(due, False)), \
         mock.patch.object(scheduled, "_message_target_groups", return_value=["g"]), \
         mock.patch.object(scheduled, "set_scheduled_message_execution", return_value=True), \
         mock.patch.object(scheduled, "get_image_card_options", return_value={"image_card_enabled": False}), \
         mock.patch.object(scheduled, "send_relay_message", send), \
         mock.patch.object(scheduled.asyncio, "sleep", side_effect=asyncio.CancelledError):
        try:
            await scheduled._scheduled_owner_loop()
        except asyncio.CancelledError:
            pass
    assert [part.data["text"] for part in send.await_args.args[0]] == ["消息标题\n", "定时正文"]
    print("PASS - scheduled message cards and one-time delivery")


if __name__ == "__main__":
    with builtin_card_fonts():
        asyncio.run(main())
