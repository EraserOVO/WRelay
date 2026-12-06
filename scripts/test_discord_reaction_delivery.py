import asyncio
import unittest
from unittest import mock

import nonebot
from nonebot.adapters.discord import Bot as DiscordBot
nonebot.init(_env_file=("__wrelay_test_missing_env__",))
from plugins import bot_profiles, config, retry
from plugins.settings_model import SettingsModel, validate_settings


class ReactionTests(unittest.IsolatedAsyncioTestCase):
    async def test_only_successful_discord_delivery_schedules_feedback(self):
        with mock.patch.object(retry.discord_gaps, "processed_targets_async", new=mock.AsyncMock(return_value=set())), \
             mock.patch.object(retry.discord_gaps, "resolve_async", new=mock.AsyncMock()), \
             mock.patch.object(retry, "update_last_messages", new=mock.AsyncMock()), \
             mock.patch.object(retry, "_purge_delivered_async", new=mock.AsyncMock()), \
             mock.patch.object(retry, "send_relay_message", new=mock.AsyncMock(return_value={"group": True})) as send, \
             mock.patch.object(retry, "_schedule_discord_reaction", new=mock.AsyncMock()) as schedule:
            result = await retry.send_and_record("123", "456", [], [], ["group"])
            self.assertTrue(result["group"])
            schedule.assert_awaited_once_with("123", "456")
            schedule.reset_mock()
            send.return_value = {"group": False}
            result = await retry.send_and_record("123", "457", [], [], ["group"])
            self.assertFalse(result["group"])
            schedule.assert_not_awaited()

    async def test_existing_reactions_do_not_prevent_feedback(self):
        bot = mock.Mock(spec=DiscordBot)
        bot.call_api = mock.AsyncMock()
        with mock.patch("nonebot.get_bots", return_value={"bot": bot}), \
             mock.patch.object(config, "get_discord_forward_reaction_enabled", return_value=True), \
             mock.patch.object(retry.asyncio, "sleep", new_callable=mock.AsyncMock) as sleep:
            await retry._react_to_forwarded_discord_message("123", "456", 120)
            sleep.assert_awaited_with(120)
            self.assertEqual([call.args[0] for call in bot.call_api.call_args_list], ["create_reaction"])
            bot.call_api.reset_mock()
            with mock.patch.object(config, "get_discord_forward_reaction_enabled", return_value=False):
                await retry._react_to_forwarded_discord_message("123", "456", 0)
            bot.call_api.assert_not_called()

    async def test_policy_is_captured_without_waiting_for_delay(self):
        gate = asyncio.Event()
        calls = []
        async def deferred(*args):
            calls.append(args)
            await gate.wait()
        with mock.patch.object(config, "get_discord_reaction_policy", return_value=(True, 120)), \
             mock.patch.object(retry, "_react_to_forwarded_discord_message", side_effect=deferred):
            await asyncio.wait_for(retry._schedule_discord_reaction("123", "456"), 1)
            await asyncio.sleep(0)
            self.assertEqual(calls, [("123", "456", 120)])
            gate.set()
            await asyncio.gather(*tuple(retry._reaction_tasks))
        with mock.patch.object(config, "get_discord_reaction_policy", return_value=(False, 120)), \
             mock.patch.object(retry, "_react_to_forwarded_discord_message") as react:
            await retry._schedule_discord_reaction("123", "456")
            react.assert_not_called()

    async def test_account_context_follows_the_scheduled_task(self):
        owners = []
        async def deferred(*_args):
            owners.append(bot_profiles.CURRENT.get())
        with mock.patch.object(config, "get_discord_reaction_policy", return_value=(True, 120)), \
             mock.patch.object(retry, "_react_to_forwarded_discord_message", side_effect=deferred):
            with bot_profiles.scope("12345"):
                await retry._schedule_discord_reaction("123", "456")
            await asyncio.gather(*tuple(retry._reaction_tasks))
        self.assertEqual(owners, ["12345"])

    def test_defaults_and_validation(self):
        settings = SettingsModel.default()
        self.assertEqual(settings["discord_reaction_delay_seconds"], 120)
        self.assertIn("discord_reaction_delay_seconds", bot_profiles.OWNED)
        with mock.patch.object(config, "_load_settings", return_value={"discord_reaction_delay_seconds": 25, "discord_reaction_skip_existing": False}):
            self.assertEqual(config.get_discord_reaction_policy(), (True, 0))
        settings["discord_reaction_delay_seconds"] = -1
        self.assertIn("discord_reaction_delay_seconds", validate_settings(settings))


if __name__ == "__main__":
    unittest.main()
