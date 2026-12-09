"""共享图片卡片保留动画附件和动态表情。"""
import asyncio
from io import BytesIO
from pathlib import Path
import sys
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from card_font_support import builtin_card_fonts
import nonebot
nonebot.init()
from PIL import Image
from nonebot.adapters.qq import MessageSegment
from plugins.media import make_text
from plugins.message_card import CardSource, render_configured_card
from plugins import message_card


def image_bytes(fmt, animated):
    out = BytesIO()
    first = Image.new("RGB", (8, 8), "red")
    kwargs = {"save_all": True, "append_images": [Image.new("RGB", (8, 8), "blue")], "duration": 100, "loop": 0} if animated else {}
    first.save(out, format=fmt, **kwargs)
    return out.getvalue()


async def main():
    source = CardSource("QQ", "测试")
    gif = image_bytes("GIF", True)
    webp = image_bytes("WEBP", True)
    static_gif = image_bytes("GIF", False)
    emoji = MessageSegment.file_image(gif, "emoji.gif")
    parts = [make_text("正文"), emoji, emoji]
    media = [{"kind": "图片", "url": "https://example.test/animated", "segment": MessageSegment.file_image(webp, "image.jpg")},
             {"kind": "图片", "segment": MessageSegment.file_image(static_gif, "still.gif")}]
    text, items = await render_configured_card(source, {"image_card_enabled": True}, parts, parts, media, header_parts=0)
    assert not text and len(items) == 1 and items[0]["card_part"] == "page-1"
    with Image.open(BytesIO(items[0]["segment"].data["content"])) as rendered:
        assert rendered.format == "GIF" and rendered.n_frames >= 2
        rendered.seek(0)
        first = rendered.convert("RGB")
        rendered.seek(1)
        assert first.tobytes() != rendered.convert("RGB").tobytes()
    with mock.patch.object(message_card, "_render_animation", side_effect=ValueError("limit")):
        text, items = await render_configured_card(source, {"image_card_enabled": True}, parts, parts, media, header_parts=0)
    assert not text and [i["card_part"] for i in items] == ["page-1", "media-1", "media-2", "media-3"]
    assert [i["segment"].data["content"] for i in items[1:]] == [gif, gif, webp]
    assert items[-1]["url"] == "https://example.test/animated"
    text, items = await render_configured_card(source, {"image_card_enabled": False}, parts, parts, media, header_parts=0)
    assert text == parts and items == media
    text, items = await render_configured_card(source, {"image_card_enabled": True}, [], [], [media[0]], header_parts=0)
    assert not text and items[0]["segment"].data["content"].startswith(b"GIF")
    with mock.patch.object(message_card, "MAX_ANIMATION_DURATION", 50):
        text, items = await render_configured_card(source, {"image_card_enabled": True}, [], [], [media[0]], header_parts=0)
    assert not text and items[-1]["segment"].data["content"] == webp
    print("PASS - animated cards and bounded fallback")


if __name__ == "__main__":
    with builtin_card_fonts():
        asyncio.run(main())
