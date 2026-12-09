"""Global image card QR options apply to every source."""
from unittest.mock import patch

from plugins import config
from plugins.settings_model import SettingsModel, validate_settings

settings = SettingsModel.default().to_dict()
legacy = SettingsModel.from_data({"image_card_show_link_qr": False}).to_dict()
assert legacy["scheduled_image_card_show_link_qr"] is False
legacy = SettingsModel.from_data({"image_card_show_link_qr": False, "scheduled_image_card_show_link_qr": True}).to_dict()
assert legacy["scheduled_image_card_show_link_qr"] is True
settings["image_card_show_link_qr"] = False
settings["discord_channels"] = [{"id": "123", "filter_show_link_qr": True, "filter_message_types": ["文字"]}]
settings["x_rss_sources"] = [{"source": "alice", "filter_show_link_qr": True}]
settings["bilibili_sources"] = [{"id": "b", "kind": "up", "value": "123", "filter_show_link_qr": True}]
settings["youtube_sources"] = [{"id": "y", "kind": "channel", "value": "@example", "filter_show_link_qr": True}]
settings["steam_sources"] = [{"id": "s", "filter_show_link_qr": True}]
with patch.object(config, "_load_settings", return_value=settings):
    for getter, identity in ((config.get_channel_filter, "123"), (config.get_x_source_delivery_config, "alice"), (config.get_bilibili_source_delivery_config, "b"), (config.get_youtube_source_delivery_config, "y"), (config.get_steam_source_delivery_config, "s")):
        assert getter(identity)["image_card_show_link_qr"] is False
    settings["image_card_show_link_qr"] = True
    assert config.get_channel_filter("123")["image_card_show_link_qr"] is True
    assert config.get_image_card_options()["image_card_show_link_qr"] is True
settings["image_card_show_link_qr"] = "invalid"
assert "image_card_show_link_qr" in validate_settings(settings)
print("PASS - global image card QR setting across sources")
