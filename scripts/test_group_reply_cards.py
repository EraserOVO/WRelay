"""验证群内无按钮回复的图片化及按钮、私聊兼容。"""
import asyncio
from pathlib import Path
import sys
from types import SimpleNamespace
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from card_font_support import builtin_card_fonts
import nonebot
nonebot.init()
from nonebot.adapters.qq.event import GroupMessageCreateEvent, C2CMessageCreateEvent
from plugins import config, personal_qq_inbound, qq_keyboard


async def main():
    group = GroupMessageCreateEvent.model_construct()
    bot = SimpleNamespace(send=mock.AsyncMock())
    with mock.patch.object(config, "get_image_card_options", return_value={"image_card_enabled": True}):
        await qq_keyboard.send_titled_reply(bot, group, "转发结果", "已转发到目标群")
        assert bot.send.await_args.args[1][0].type == "file_image"
        bot.send.reset_mock()
        await qq_keyboard.send_titled_reply(bot, group, "群注册", "申请识别码：TEST-1234")
        assert bot.send.await_args.args[1][0].data["content"].startswith(b"\x89PNG")
        bot.send.reset_mock()
        rows = qq_keyboard.command_rows([qq_keyboard.command_button("test", "按钮", "/菜单")])
        await qq_keyboard.send_titled_reply(bot, group, "菜单", "内容", rows)
        assert bot.send.await_args.args[1]["keyboard"]
        bot.send.reset_mock()
        await qq_keyboard.send_titled_reply(bot, object(), "私聊", "内容")
        assert bot.send.await_args.args[1] == "私聊\n内容"
        bot.send.reset_mock()
        await personal_qq_inbound.reply(bot, SimpleNamespace(group_id=123), "转发成功")
        segment = bot.send.await_args.args[1]
        assert segment.type == "image" and segment.data["file"].startswith("base64://")
        bot.send.reset_mock()
        await personal_qq_inbound.reply(bot, SimpleNamespace(group_id=None), "私聊")
        assert bot.send.await_args.args[1].type == "image"
        bot.send.reset_mock()
        await qq_keyboard.send_titled_reply(bot, C2CMessageCreateEvent.model_construct(), "用户注册", "申请已提交")
        assert bot.send.await_args.args[1][0].type == "file_image"
    with mock.patch.object(config, "get_image_card_options", return_value={"image_card_enabled": False}):
        await qq_keyboard.send_titled_reply(bot, group, "转发结果", "成功")
        assert bot.send.await_args.args[1] == "转发结果\n成功"
    with mock.patch.object(qq_keyboard, "group_reply_card", return_value=[]):
        await qq_keyboard.send_titled_reply(bot, group, "错误", "失败")
        assert bot.send.await_args.args[1] == "错误\n失败"
    print("PASS - buttonless group reply cards")


if __name__ == "__main__":
    with builtin_card_fonts():
        asyncio.run(main())
