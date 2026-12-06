"""Focused checks for explicitly quoted single-link relay."""
import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import nonebot
nonebot.init(_env_file=None)
from plugins import command, qq_fwd, sender, steam, youtube
from plugins.media import make_text


async def main():
    assert command.extract_single_link('see https://youtu.be/abcdefghijk') == 'https://youtu.be/abcdefghijk'
    for text in ('https://example.org https://example.org', 'https://a.test，https://b.test', ''):
        try:
            command.extract_single_link(text)
        except command._ManualRelayContentError:
            pass
        else:
            raise AssertionError('zero or multiple URLs must be rejected')
    assert command._youtube_video_id('https://youtu.be/abcdefghijk') == 'abcdefghijk'
    assert command._youtube_video_id('https://www.youtube.com/watch?v=abcdefghijk') == 'abcdefghijk'
    assert command._youtube_video_id('https://example.org/watch?v=abcdefghijk') is None
    assert not command._STEAM_NEWS_URL.fullmatch('https://steamcommunity.com/app/123/discussions/1/456')

    bot = SimpleNamespace(self_id='bot', send=AsyncMock())
    author = SimpleNamespace(bot=False, id='member', username='member')
    quote = SimpleNamespace(content='https://youtu.be/abcdefghijk', attachments=[], author=author)
    event = SimpleNamespace(reply=quote)
    prepared = AsyncMock(return_value=([make_text('content')], []))
    notice = AsyncMock()
    with patch.object(command, 'is_user_authorized', return_value=True), \
         patch.object(command, '_enabled_current_group', return_value=True), \
         patch.object(command, 'prepare_quoted_link', prepared), \
         patch.object(command, 'send_titled_reply', notice):
        await command.send_link_reply(bot, event, 'user', group='group')
        assert bot.send.await_count == 1 and prepared.await_count == 1
    bot.send.reset_mock()
    with patch.object(command, 'is_user_authorized', side_effect=[True, False]), \
         patch.object(command, 'prepare_quoted_link', prepared), \
         patch.object(command, 'send_titled_reply', notice):
        await command.send_link_reply(bot, event, 'user')
        assert bot.send.await_count == 0

    post = {'id':'x', 'media':[], 'is_retweet':False, 'rt_author':'', 'author':'x'}
    with patch.object(command, 'fetch_x_post', new=AsyncMock(return_value=(post, 'user', None))), \
         patch.object(command, 'get_x_source_translation_config', return_value={}), \
         patch.object(command, 'render_x_post', new=AsyncMock(return_value=([make_text('post')], []))) as render:
        await command._prepare_x_relay_content('https://x.com/user/status/123', 'user')
        assert render.await_args.kwargs['enabled_types'] == set(command.X_MESSAGE_TYPES)
        assert render.await_args.kwargs['include_quote_media'] is True

    response = SimpleNamespace(raise_for_status=lambda: None, json=lambda: {'title':'video', 'author_name':'channel'})
    with patch.object(youtube, '_youtube_get', new=AsyncMock(return_value=response)), \
         patch.object(youtube, '_render_post', new=AsyncMock(return_value=([make_text('video')], []))):
        result = await command._prepare_youtube_relay_content('abcdefghijk')
        assert result.card_source.platform == 'YouTube'

    url = 'https://store.steampowered.com/news/app/123/view/456'
    response = SimpleNamespace(json=lambda: {'appnews': {'appid':123, 'newsitems':[{'gid':'456','title':'news','contents':'body'}]}})
    with patch.object(steam, '_get', new=AsyncMock(return_value=response)):
        result = await command._prepare_steam_news_content(command._STEAM_NEWS_URL.fullmatch(url), url)
        assert 'news' in result.text_parts[0].data['text']

    for name, function, args in (
        ('fetch_message', command._prepare_discord_relay_content, ('https://discord.com/channels/1/2/3',)),
        ('fetch_x_post', command._prepare_x_relay_content, ('https://x.com/user/status/123',)),
        ('fetch_bilibili_manual_post', command._prepare_bilibili_relay_content, ('https://www.bilibili.com/video/BV1234567890',)),
    ):
        value = (None, 'failed') if name == 'fetch_message' else (None, '', 'failed')
        with patch.object(command, name, new=AsyncMock(return_value=value)):
            try:
                await function(*args)
            except command._ManualRelayContentError:
                pass
            else:
                raise AssertionError(name + ' did not report failed fetch')

    items = [{'kind': '视频', 'segment': make_text('video'), 'no_link_fallback': True},
             {'kind': '图片', 'segment': make_text('image')}]
    with patch.object(sender, '_send_to_groups', new=AsyncMock(side_effect=[{'g': False}, {'g': True}])) as send:
        result = await sender.send_media_items(None, ['g'], items, strict_media=True)
        assert result == {'g': False} and send.await_count == 2

    content = command._ManualRelayContent([make_text('video')], [], None)
    with patch.object(command, 'is_user_authorized', return_value=True), \
         patch.object(command, '_c2c_enabled_groups', return_value=[{'openid': 'g'}]), \
         patch.object(command, '_prepare_manual_relay_content', new=AsyncMock(return_value=content)), \
         patch.object(command, 'format_manual_relay_content', new=AsyncMock(return_value=([make_text('video')], []))), \
         patch.object(command, 'send_relay_message', new=AsyncMock(return_value={'g': True})) as send, \
         patch.object(command, 'send_titled_reply', new=AsyncMock()), \
         patch.object(command, '_stop_propagation'):
        await command._consume_next(bot, SimpleNamespace(id='event'),
            {'content':'https://youtu.be/abcdefghijk'}, ['g'], 'user')
        assert send.await_args.kwargs['channel_id'].startswith('qq_manual:')
        assert send.await_args.kwargs['message_id'] == 'event'
        assert send.await_args.kwargs['strict_media'] is True

    class GroupEvent:
        group_openid = 'g'
        author = SimpleNamespace(member_openid='user')
        def get_plaintext(self):
            return '/转发'
    class QQBot:
        self_id = 'bot'
    with patch.object(qq_fwd, 'QQBot', QQBot), \
         patch.object(qq_fwd, 'GroupMessageCreateEvent', GroupEvent), \
         patch.object(qq_fwd, '_group_not_registered', new=AsyncMock(return_value=False)), \
         patch.object(command, 'send_link_reply', new=AsyncMock()) as reply:
        await qq_fwd._handle_fwd_profile(QQBot(), GroupEvent())
        assert reply.await_args.kwargs['group'] == 'g'
    print('PASS - quoted link count, authorization, filter-free rendering and YouTube/Steam dispatch')


if __name__ == '__main__':
    asyncio.run(main())
