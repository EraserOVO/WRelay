"""共享的 WRelay settings 模型、默认值和基础校验。

Bot 与管理面板都使用同一套默认字段和顶层结构。路由迁移仍由各自调用方
负责，因为 Bot 需要保持内存兼容，而面板保存时还要清理悬空引用。
"""

from copy import deepcopy
from datetime import date, datetime
import re

from plugins.scheduled_message_media import (
    SCHEDULED_ATTACHMENT_MAX_BYTES,
    SCHEDULED_ATTACHMENTS_TOTAL_MAX_BYTES,
    SCHEDULED_IMAGES_TOTAL_MAX_BYTES,
    decode_scheduled_image_data,
    validate_attachment_metadata,
)
from plugins.filter import (
    ALL_MESSAGE_TYPES,
    DISCORD_MESSAGE_TYPES,
    X_MESSAGE_TYPES,
    BILIBILI_MESSAGE_TYPES,
    YOUTUBE_MESSAGE_TYPES,
)

AI_TIMEOUT_SECONDS_MAX = 300
AI_OUTPUT_TOKENS_MAX = 1_000_000

# 定时消息的目标模式：指定群 / QQ→QQ 转发组 / 全部已启用群。
# 缺少 target_mode 的旧消息按「指定群」处理，并沿用顶层 target_groups。
SCHEDULED_TARGET_GROUP = "groups"
SCHEDULED_TARGET_FORWARD_GROUP = "forward_group"
SCHEDULED_TARGET_ALL = "all"
SCHEDULED_TARGET_MODES = (
    SCHEDULED_TARGET_GROUP,
    SCHEDULED_TARGET_FORWARD_GROUP,
    SCHEDULED_TARGET_ALL,
)


def _legacy_scheduled_entry(scheduled):
    """把旧版单条定时消息转换为新版 messages 条目。"""
    content = scheduled.get("content")
    if not isinstance(content, str) or not content.strip():
        return None
    send_time = scheduled.get("send_time")
    if not isinstance(send_time, str) or re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", send_time) is None:
        send_time = "09:00"
    anchor_date = scheduled.get("anchor_date")
    if not isinstance(anchor_date, str) or not anchor_date:
        anchor_date = ""
    schedule_mode = scheduled.get("schedule_mode")
    if schedule_mode == "weekly":
        weekdays = scheduled.get("weekdays")
        if not isinstance(weekdays, list):
            weekdays = [0]
        weekdays = [
            value for value in weekdays
            if isinstance(value, int) and not isinstance(value, bool) and 0 <= value <= 6
        ] or [0]
        return {
            "id": "legacy-1",
            "content": content,
            "schedule_type": "calendar",
            "calendar_type": "weekly",
            "weekdays": weekdays,
            "day_of_month": 1,
            "month": 1,
            "day": 1,
            "send_time": send_time,
        }
    if schedule_mode == "monthly":
        day = 1
        try:
            if anchor_date:
                day = date.fromisoformat(anchor_date).day
        except ValueError:
            pass
        return {
            "id": "legacy-1",
            "content": content,
            "schedule_type": "calendar",
            "calendar_type": "monthly",
            "weekdays": [0],
            "day_of_month": day,
            "month": 1,
            "day": 1,
            "send_time": send_time,
        }
    if scheduled.get("every_days") is not None:
        try:
            total_minutes = max(1, int(scheduled.get("every_days") or 1)) * 24 * 60
        except (OverflowError, TypeError, ValueError):
            total_minutes = 24 * 60
    else:
        try:
            total_minutes = max(1, int(scheduled.get("interval") or 3600) + 59) // 60
        except (OverflowError, TypeError, ValueError):
            total_minutes = 60
    every_days, remainder = divmod(total_minutes, 24 * 60)
    every_hours, every_minutes = divmod(remainder, 60)
    return {
        "id": "legacy-1",
        "content": content,
        "schedule_type": "interval",
        "interval_days": every_days,
        "interval_hours": every_hours,
        "interval_minutes": every_minutes,
        "anchor_at": (anchor_date + "T" + send_time) if anchor_date else "",
        "calendar_type": "weekly",
        "weekdays": [0],
        "day_of_month": 1,
        "month": 1,
        "day": 1,
        "send_time": send_time,
    }


def _legacy_qq_forwarding_groups(data, default_groups=None):
    """为旧配置生成独立的 QQ→QQ 转发组。

    旧版 QQ→QQ 复用 Discord 转发组；首次读取没有
    ``qq_forwarding_groups`` 的配置时，分别复制 Discord/X 转发组中的群成员
    关系，保留“同组可互转”的既有关系。生成后 QQ→QQ 运行时不再读取这两套组。
    """
    result = []
    seen_ids = set()
    invalid_group_data = False
    for source_key, prefix in (
        ("forwarding_groups", "discord"),
        ("x_forwarding_groups", "x"),
    ):
        if source_key not in data:
            continue
        groups = data.get(source_key)
        if not isinstance(groups, list):
            invalid_group_data = True
            continue
        for index, item in enumerate(groups, start=1):
            if not isinstance(item, dict):
                invalid_group_data = True
                continue
            members = []
            raw_members = item.get("groups")
            if not isinstance(raw_members, list):
                invalid_group_data = True
                continue
            for value in raw_members:
                value = str(value).strip()
                if value and value not in members:
                    members.append(value)
            if not members:
                continue
            old_id = str(item.get("id") or index).strip()
            group_id = "qqfg_legacy_%s_%s" % (prefix, old_id)
            if group_id in seen_ids:
                continue
            seen_ids.add(group_id)
            result.append({
                "id": group_id,
                "name": str(item.get("name") or "转发组%d" % index).strip(),
                "enabled": item.get("enabled", True) is not False,
                "groups": members,
            })
    if result:
        return result
    if invalid_group_data:
        # A damaged explicit legacy relation must not fall back to every
        # enabled group, which would widen the QQ→QQ relay scope.
        return []
    return [{
        "id": "qq_default",
        "name": "转发组1",
        "enabled": True,
        "groups": [str(value) for value in (default_groups or []) if str(value).strip()],
    }]


class SettingsModel(dict):
    """兼容旧 dict 调用方式的 settings 模型。"""

    @classmethod
    def default(cls, discord_channels=None, qq_group_openids=None):
        channels = [
            {
                "id": str(key),
                "name": value,
                "enabled": True,
                "translation_show_datetime": False,
            }
            for key, value in (discord_channels or {}).items()
        ]
        groups = [
            {"openid": str(openid), "enabled": True, "remark": "", "bot_id": ""}
            for openid in (qq_group_openids or [])
        ]
        return cls({
            "qq_group_openids": groups,
            "qq_user_openids": [],
            "qq_forwarding_groups": [{
                "id": "qq_default",
                "name": "转发组1",
                "enabled": True,
                "groups": [str(group.get("openid")) for group in groups if group.get("openid")],
                "disabled_groups": [],
            }],
            "discord_channels": channels,
            "discord_forward_reaction": True,
            "discord_reaction_delay_seconds": 120,
            "manual_link_resolution_enabled": True,
            "image_card_enabled": True,
            "image_card_theme": "dark",
            "image_card_show_link_qr": True,
            "scheduled_image_card_show_link_qr": True,
            "qq_c2c_relay_filter": {
                "filter_message_types": list(DISCORD_MESSAGE_TYPES),
            },
            "x_c2c_relay_filter": {
                "filter_message_types": list(X_MESSAGE_TYPES),
            },
            "bilibili_c2c_relay_filter": {
                "filter_message_types": list(BILIBILI_MESSAGE_TYPES),
            },
            "backfill_enabled": True,
            "backfill_limit": 10,
            "failure_notification": {
                "enabled": False,
                "cooldown_seconds": 900,
            },
            "qq_appid": "",
            "qq_fwd_recency_limit": 1800,
            "qq_fwd_select_timeout": 60,
            "x_rss_sources": [],
            "x_rss_poll_interval": 300,
            "x_rsshub_base": "http://localhost:1200",
            "x_protection": {
                "min_send_interval": 5,
                "hourly_limit": 300,
                "backlog_limit": 100,
                "overflow_policy": "latest",
            },
            "bilibili_sources": [],
            "bilibili_poll_interval": 300,
            "bilibili_rsshub_base": "http://localhost:1200",
            "bilibili_protection": {
                "min_send_interval": 60,
                "hourly_limit": 10,
                "backlog_limit": 10,
                "overflow_policy": "latest",
            },
            "bilibili_forwarding_groups": [],
            "bilibili_auto_resolve": {"enabled": False},
            "youtube_sources": [],
            "youtube_poll_interval": 300,
            "youtube_protection": {
                "min_send_interval": 60,
                "hourly_limit": 10,
                "backlog_limit": 10,
                "overflow_policy": "latest",
            },
            "youtube_forwarding_groups": [],
            "steam_sources": [],
            "steam_forwarding_groups": [],
            "steam_poll_interval": 900,
            "steam_region": "CN",
            "steam_protection": {"min_send_interval": 60, "hourly_limit": 30, "backlog_limit": 500},
            "scheduled_message": {
                "content": "",
                "interval": 3600,
                "target_groups": [],
                "schedule_mode": "days",
                "every_days": 1,
                "every_weeks": 1,
                "every_months": 1,
                "weekdays": [0],
                "send_time": "09:00",
                "anchor_date": "",
                "messages": [],
                "message_groups": [],
            },
            # 翻译服务路由：是否翻译及是否保留原文由每个来源条目决定。
            "translation": {
                "enabled": False,
                "provider": "tencent_tmt",
                "fallback_provider": "ai",
                "target_language": "zh",
                "append_original": True,
                "only_non_chinese": True,
            },
            # X RSS 沿用 translation 的服务路由；保留该字段仅为旧配置兼容。
            "x_translation": {
                "enabled": False,
                "provider": "tencent_tmt",
                "fallback_provider": "ai",
                "target_language": "zh",
                "append_original": True,
                "only_non_chinese": True,
            },
            "ai": {
                "base_url": "",
                "model": "",
                "api_key_env": "WRELAY_AI_API_KEY",
                "timeout_seconds": 25,
                "max_output_tokens": 800,
            },
            # AI API 配置档案：保留上面的 ai 字段作为旧版兼容镜像，
            # ai_profile_priority 按顺序指定主用及备用模型。
            "ai_profiles": [],
            "ai_active_profile": "",
            "ai_profile_priority": [],
            "tencent_tmt": {
                "secret_id_env": "WRELAY_TENCENT_SECRET_ID",
                "secret_key_env": "WRELAY_TENCENT_SECRET_KEY",
                "region": "ap-guangzhou",
                "project_id": 0,
            },
        })

    @classmethod
    def from_data(cls, data, discord_channels=None, qq_group_openids=None):
        """把磁盘数据转换为模型，并补齐缺失的旧版字段。

        已存在但类型错误的字段不在这里静默修复，由 validate_settings
        报错后交给调用方按安全默认值处理，避免掩盖损坏配置。
        """
        defaults = cls.default(discord_channels, qq_group_openids)
        if not isinstance(data, dict):
            return cls(deepcopy(defaults))
        result = cls(deepcopy(dict(data)))
        if "scheduled_image_card_show_link_qr" not in result:
            result["scheduled_image_card_show_link_qr"] = result.get("image_card_show_link_qr", True)
        qq_forwarding_groups_missing = "qq_forwarding_groups" not in result
        # AI 对话不属于 WRelay 的功能范围。兼容曾保存过该字段的配置：
        # 读取时忽略，后续由管理面板保存时自然从磁盘配置移除。
        result.pop("ai_chat", None)
        # 服务级 enabled 从未参与实际调用；链路级 translation.enabled /
        # x_translation.enabled 才是唯一开关。读取时移除遗留字段，避免
        # 用户误以为它能关闭某个服务，后续保存时会自然完成迁移。
        for service_name in ("ai", "tencent_tmt"):
            service = result.get(service_name)
            if isinstance(service, dict):
                service.pop("enabled", None)
        for key, value in defaults.items():
            if key not in result:
                result[key] = deepcopy(value)
        # 旧配置没有模型优先级时，以原主用模型开头，再沿用现有档案顺序。
        if "ai_profile_priority" not in data and isinstance(result.get("ai_profiles"), list):
            profile_ids = [
                str(profile.get("id") or "")
                for profile in result["ai_profiles"]
                if isinstance(profile, dict) and str(profile.get("id") or "")
            ]
            active_id = str(result.get("ai_active_profile") or "")
            if active_id in profile_ids:
                profile_ids.remove(active_id)
                profile_ids.insert(0, active_id)
            result["ai_profile_priority"] = profile_ids
        # Discord/X 共用服务路由。将旧的 x_translation 路由字段同步为
        # translation 的值，保留字段本身以兼容旧配置格式。
        shared_translation = result.get("translation")
        legacy_x_translation = result.get("x_translation")
        if isinstance(shared_translation, dict) and isinstance(legacy_x_translation, dict):
            for key in (
                "provider",
                "fallback_provider",
                "target_language",
                "append_original",
                "only_non_chinese",
            ):
                if key in shared_translation:
                    legacy_x_translation[key] = deepcopy(shared_translation[key])

        # 自动翻译原为 Discord/X 各一组全局开关。迁移到来源条目时，
        # 未单独设置过的频道/账号继承共享 translation 的旧值，避免升级后转发内容突变。
        for item_key, config_key in (
            ("discord_channels", "translation"),
            ("x_rss_sources", "translation"),
            ("bilibili_sources", "translation"),
            ("youtube_sources", "translation"),
        ):
            items = result.get(item_key)
            if not isinstance(items, list):
                continue
            translation = result.get(config_key)
            if not isinstance(translation, dict):
                continue
            legacy_enabled = translation.get("enabled") is True
            legacy_append_original = translation.get("append_original") is not False
            for item in items:
                if isinstance(item, dict):
                    item.setdefault("translation_enabled", legacy_enabled)
                    item.setdefault("translation_append_original", legacy_append_original)
                    item.setdefault("translation_show_datetime", False)
        if qq_forwarding_groups_missing:
            qq_groups = result.get("qq_group_openids")
            if not isinstance(qq_groups, list):
                qq_groups = []
            result["qq_forwarding_groups"] = _legacy_qq_forwarding_groups(
                result,
                [
                    item.get("openid")
                    for item in qq_groups
                    if isinstance(item, dict) and item.get("openid") and item.get("enabled")
                ],
            )
        # 旧转发组把接收群状态保存在 qq_group_openids.enabled。迁移时将
        # 当时未启用的成员写入组内停用列表，保留各组原有投递结果。
        identity_groups = result.get("qq_group_openids")
        if not isinstance(identity_groups, list):
            identity_groups = []
        global_disabled = {
            str(item.get("openid"))
            for item in identity_groups
            if isinstance(item, dict) and item.get("openid") and item.get("enabled") is not True
        }
        for key in (
            "forwarding_groups", "x_forwarding_groups", "bilibili_forwarding_groups",
            "youtube_forwarding_groups", "steam_forwarding_groups", "qq_forwarding_groups",
        ):
            groups = result.get(key)
            if not isinstance(groups, list):
                continue
            for group in groups:
                if not isinstance(group, dict):
                    continue
                if "disabled_groups" not in group:
                    members = group.get("groups") if isinstance(group.get("groups"), list) else []
                    group["disabled_groups"] = [str(value) for value in members if str(value) in global_disabled]
        # 定时消息组也迁移成组内接收群开关。all / forward_group 模式按当前
        # 解析出的成员迁移；之后的勾选状态不再读写 QQ 群全局开关。
        scheduled = result.get("scheduled_message")
        if isinstance(scheduled, dict):
            message_groups = scheduled.get("message_groups")
            if isinstance(message_groups, list):
                configured_groups = result.get("qq_forwarding_groups")
                if not isinstance(configured_groups, list):
                    configured_groups = []
                group_map = {str(item.get("id")): item for item in configured_groups if isinstance(item, dict)}
                known = {str(item.get("openid")) for item in identity_groups if isinstance(item, dict) and item.get("openid")}
                for group in message_groups:
                    if not isinstance(group, dict) or "disabled_target_groups" in group:
                        continue
                    mode = group.get("target_mode") or "groups"
                    if mode == "all":
                        members = known
                    elif mode == "forward_group":
                        members = {str(value) for forward_id in group.get("forward_groups", []) for value in group_map.get(str(forward_id), {}).get("groups", [])}
                    else:
                        members = {str(value) for value in group.get("target_groups", [])}
                    group["disabled_target_groups"] = sorted(members & global_disabled)
        # bot_id 为空表示沿用第一个已连接 QQ Bot。旧配置补上空值，
        # 以保持原有单 Bot 投递行为不变。
        qq_groups = result.get("qq_group_openids")
        if not isinstance(qq_groups, list):
            qq_groups = []
        for item in qq_groups:
            if isinstance(item, dict):
                item.setdefault("bot_id", "")
        # 定时消息配置曾只有 enabled/content/interval 三个字段；新增
        # 周期字段时只补缺失的嵌套字段，旧配置安全迁移为每日计划。
        scheduled = result.get("scheduled_message")
        if isinstance(scheduled, dict):
            if "messages" not in scheduled:
                legacy = _legacy_scheduled_entry(scheduled)
                scheduled["messages"] = [legacy] if legacy else []
            for key, value in defaults["scheduled_message"].items():
                if key not in scheduled:
                    scheduled[key] = deepcopy(value)
        return result

    def to_dict(self):
        """返回不与模型共享可变子对象的普通 dict。"""
        return deepcopy(dict(self))



def _validate_account_entries(data):
    for key in ("qq_group_openids", "qq_user_openids", "discord_channels"):
        items = data.get(key)
        if not isinstance(items, list):
            return "%s 必须是列表" % key
        for item in items:
            if not isinstance(item, dict):
                return "%s 的每一项必须是对象" % key
            for translation_key in (
                "translation_enabled",
                "translation_append_original",
                "translation_show_datetime",
            ):
                if translation_key in item and not isinstance(item[translation_key], bool):
                    return "%s.%s 必须是布尔值" % (key, translation_key)
            if key == "qq_group_openids" and (
                not isinstance(item.get("bot_id", ""), str)
            ):
                return "qq_group_openids.bot_id 必须是字符串"
            if key == "qq_group_openids":
                from plugins.personal_qq_config import is_personal, numeric_id, PREFIX
                target, owner = item.get("openid", ""), item.get("bot_id", "")
                if is_personal(target) != is_personal(owner):
                    return "个人 QQ 接收群必须绑定个人 QQ 账号"
                if is_personal(target) and (
                    not numeric_id(str(target)[len(PREFIX):]) or not numeric_id(owner[len(PREFIX):])
                ):
                    return "个人 QQ 的群号或账号格式无效"


def _validate_image_card(data):
    if not isinstance(data.get("image_card_enabled", True), bool):
        return "image_card_enabled 必须是布尔值"
    if data.get("image_card_theme", "dark") not in ("dark", "light"):
        return "image_card_theme 必须是 dark 或 light"
    if not isinstance(data.get("image_card_show_link_qr", True), bool):
        return "image_card_show_link_qr 必须是布尔值"
    if not isinstance(data.get("scheduled_image_card_show_link_qr", data.get("image_card_show_link_qr", True)), bool):
        return "scheduled_image_card_show_link_qr 必须是布尔值"
    key = "filter_show_link_qr"
    for collection in ("discord_channels", "x_rss_sources", "bilibili_sources", "youtube_sources", "steam_sources"):
        for item in data.get(collection, []) if isinstance(data.get(collection, []), list) else []:
            if isinstance(item, dict) and key in item and not isinstance(item[key], bool):
                return "%s.%s 必须是布尔值" % (collection, key)
    filter_keys = ("qq_c2c_relay_filter", "x_c2c_relay_filter", "bilibili_c2c_relay_filter", "steam_c2c_relay_filter")
    owners = [data] + (data.get("qq_user_openids", []) if isinstance(data.get("qq_user_openids", []), list) else [])
    for owner in owners:
        if not isinstance(owner, dict):
            continue
        for filter_key in filter_keys:
            value = owner.get(filter_key)
            if isinstance(value, dict) and key in value and not isinstance(value[key], bool):
                return "%s.%s 必须是布尔值" % (filter_key, key)
    return None


def _validate_x_sources(data):
    x_sources = data.get("x_rss_sources")
    if not isinstance(x_sources, list):
        return "x_rss_sources 必须是列表"
    for item in x_sources:
        if not isinstance(item, dict):
            return "x_rss_sources 的每一项必须是对象"
        if "include_quote_media" in item and not isinstance(item["include_quote_media"], bool):
            return "x_rss_sources.include_quote_media 必须是布尔值"
        for translation_key in (
            "translation_enabled",
            "translation_append_original",
            "translation_show_datetime",
        ):
            if translation_key in item and not isinstance(item[translation_key], bool):
                return "x_rss_sources.%s 必须是布尔值" % translation_key
        if "filter_keywords" in item:
            keywords = item["filter_keywords"]
            if not isinstance(keywords, list) or any(not isinstance(keyword, str) for keyword in keywords):
                return "x_rss_sources.filter_keywords 必须是字符串列表"
        if "filter_post_types" in item:
            post_types = item["filter_post_types"]
            allowed_post_types = {"原创", "转发", "引用"}
            if not isinstance(post_types, list) or any(
                not isinstance(post_type, str) or post_type not in allowed_post_types
                for post_type in post_types
            ):
                return "x_rss_sources.filter_post_types 包含不支持的类型"
        if "filter_message_types" in item:
            values = item["filter_message_types"]
            allowed = set(X_MESSAGE_TYPES) | set(ALL_MESSAGE_TYPES)
            if not isinstance(values, list) or any(
                not isinstance(value, str) or value not in allowed
                for value in values
            ):
                return "x_rss_sources.filter_message_types 包含不支持的类型"
            # 接受旧六类型配置，读取层将「文件」迁移为「视频」。

    if "x_protection" in data:
        protection = data.get("x_protection")
        if not isinstance(protection, dict):
            return "x_protection 必须是对象"
        for key in ("min_send_interval", "hourly_limit", "backlog_limit"):
            value = protection.get(key)
            if not isinstance(value, int) or isinstance(value, bool):
                return "x_protection.%s 必须是整数" % key
        if not 0 <= protection["min_send_interval"] <= 86400:
            return "x_protection.min_send_interval 范围必须是 0-86400"
        if not 1 <= protection["hourly_limit"] <= 10000:
            return "x_protection.hourly_limit 范围必须是 1-10000"
        if not 1 <= protection["backlog_limit"] <= 1000:
            return "x_protection.backlog_limit 范围必须是 1-1000"
        if protection.get("overflow_policy") not in {"latest", "oldest"}:
            return "x_protection.overflow_policy 只支持 latest 或 oldest"


def _validate_bilibili_sources_and_protection(data):
    bilibili_sources = data.get("bilibili_sources")
    if not isinstance(bilibili_sources, list):
        return "bilibili_sources 必须是列表"
    allowed_bilibili_kinds = {"up", "tag", "keyword"}
    for item in bilibili_sources:
        if not isinstance(item, dict):
            return "bilibili_sources 的每一项必须是对象"
        kind = item.get("kind", "up")
        if kind not in allowed_bilibili_kinds:
            return "bilibili_sources.kind 只支持 up、tag、keyword"
        for key in ("id", "value", "name"):
            if key in item and not isinstance(item[key], str):
                return "bilibili_sources.%s 必须是字符串" % key
        if "enabled" in item and not isinstance(item["enabled"], bool):
            return "bilibili_sources.enabled 必须是布尔值"
        if "filter_bilibili_post_types" in item:
            post_types = item["filter_bilibili_post_types"]
            allowed_post_types = {"视频", "专栏", "动态"}
            if not isinstance(post_types, list) or not post_types or any(
                not isinstance(post_type, str) or post_type not in allowed_post_types
                for post_type in post_types
            ):
                return "bilibili_sources.filter_bilibili_post_types 必须是非空的视频、专栏或动态类型列表"
            if kind != "up" and any(post_type != "视频" for post_type in post_types):
                return "标签与关键词来源只支持视频投稿类型"
        if "filter_message_types" in item:
            values = item["filter_message_types"]
            allowed = set(BILIBILI_MESSAGE_TYPES) | set(ALL_MESSAGE_TYPES)
            if not isinstance(values, list) or any(
                not isinstance(value, str) or value not in allowed
                for value in values
            ):
                return "bilibili_sources.filter_message_types 包含不支持的类型"
            # 与投稿类型筛选取交集后，若没有任何可用内容组件，该条不投递。
        for key in (
            "filter_tags",
            "filter_keywords",
            "filter_title_keywords",
            "filter_exclude_keywords",
            "filter_authors",
        ):
            values = item.get(key)
            if values is not None and (
                not isinstance(values, list)
                or any(not isinstance(value, str) for value in values)
            ):
                return "bilibili_sources.%s 必须是字符串列表" % key
        if "translation_enabled" in item and not isinstance(item["translation_enabled"], bool):
            return "bilibili_sources.translation_enabled 必须是布尔值"
        if "translation_append_original" in item and not isinstance(item["translation_append_original"], bool):
            return "bilibili_sources.translation_append_original 必须是布尔值"
        if "translation_show_datetime" in item and not isinstance(item["translation_show_datetime"], bool):
            return "bilibili_sources.translation_show_datetime 必须是布尔值"

    if "bilibili_protection" in data:
        protection = data.get("bilibili_protection")
        if not isinstance(protection, dict):
            return "bilibili_protection 必须是对象"
        for key in ("min_send_interval", "hourly_limit", "backlog_limit"):
            value = protection.get(key)
            if not isinstance(value, int) or isinstance(value, bool):
                return "bilibili_protection.%s 必须是整数" % key
        if not 0 <= protection["min_send_interval"] <= 86400:
            return "bilibili_protection.min_send_interval 范围必须是 0-86400"
        if not 1 <= protection["hourly_limit"] <= 10000:
            return "bilibili_protection.hourly_limit 范围必须是 1-10000"
        if not 1 <= protection["backlog_limit"] <= 1000:
            return "bilibili_protection.backlog_limit 范围必须是 1-1000"
        if protection.get("overflow_policy") not in {"latest", "oldest"}:
            return "bilibili_protection.overflow_policy 只支持 latest 或 oldest"

    if not isinstance(data.get("discord_forward_reaction", True), bool):
        return "discord_forward_reaction 必须是布尔值"
    delay = data.get("discord_reaction_delay_seconds", 120)
    if isinstance(delay, bool) or not isinstance(delay, int) or not 0 <= delay <= 86400:
        return "discord_reaction_delay_seconds 范围必须是 0-86400 的整数"

    if not isinstance(data.get("manual_link_resolution_enabled", True), bool):
        return "manual_link_resolution_enabled 必须是布尔值"

    auto_resolve = data.get("bilibili_auto_resolve")
    if auto_resolve is not None:
        if not isinstance(auto_resolve, dict):
            return "bilibili_auto_resolve 必须是对象"
        if not isinstance(auto_resolve.get("enabled", False), bool):
            return "bilibili_auto_resolve.enabled 必须是布尔值"


def _validate_youtube_sources_and_protection(data):
    # 缺省按空列表处理：接入 YouTube 之前的 settings.json 和老备份没有该字段，
    # 而维护检查与备份校验读的是未归一化的原始文件，要求字段存在会把
    # 正常老配置判成"损坏"，并让每小时自动备份一直失败。
    youtube_sources = data.get("youtube_sources", [])
    if not isinstance(youtube_sources, list):
        return "youtube_sources 必须是列表"
    for item in youtube_sources:
        if not isinstance(item, dict):
            return "youtube_sources 的每一项必须是对象"
        if "kind" in item and item["kind"] != "channel":
            return "youtube_sources.kind 只支持 channel"
        for key in ("id", "value", "channel", "name"):
            if key in item and not isinstance(item[key], str):
                return "youtube_sources.%s 必须是字符串" % key
        if "enabled" in item and not isinstance(item["enabled"], bool):
            return "youtube_sources.enabled 必须是布尔值"
        if "filter_keywords" in item:
            keywords = item["filter_keywords"]
            if not isinstance(keywords, list) or any(
                not isinstance(keyword, str) for keyword in keywords
            ):
                return "youtube_sources.filter_keywords 必须是字符串列表"
        if "filter_message_types" in item:
            values = item["filter_message_types"]
            allowed = set(YOUTUBE_MESSAGE_TYPES) | set(ALL_MESSAGE_TYPES)
            if not isinstance(values, list) or any(
                not isinstance(value, str) or value not in allowed
                for value in values
            ):
                return "youtube_sources.filter_message_types 包含不支持的类型"
        for translation_key in (
            "translation_enabled",
            "translation_append_original",
            "translation_show_datetime",
        ):
            if translation_key in item and not isinstance(item[translation_key], bool):
                return "youtube_sources.%s 必须是布尔值" % translation_key

    if "youtube_protection" in data:
        protection = data.get("youtube_protection")
        if not isinstance(protection, dict):
            return "youtube_protection 必须是对象"
        for key in ("min_send_interval", "hourly_limit", "backlog_limit"):
            value = protection.get(key)
            if not isinstance(value, int) or isinstance(value, bool):
                return "youtube_protection.%s 必须是整数" % key
        if not 0 <= protection["min_send_interval"] <= 86400:
            return "youtube_protection.min_send_interval 范围必须是 0-86400"
        if not 1 <= protection["hourly_limit"] <= 10000:
            return "youtube_protection.hourly_limit 范围必须是 1-10000"
        if not 1 <= protection["backlog_limit"] <= 1000:
            return "youtube_protection.backlog_limit 范围必须是 1-1000"
        if protection.get("overflow_policy") not in {"latest", "oldest"}:
            return "youtube_protection.overflow_policy 只支持 latest 或 oldest"


def _validate_steam(data):
    from plugins.steam_data import app_id, creator_url
    sources = data.get("steam_sources", [])
    if not isinstance(sources, list) or len(sources) > 100:
        return "steam_sources 必须是最多 100 项的列表"
    seen = set()
    for item in sources:
        if not isinstance(item, dict):
            return "Steam 来源必须是对象"
        identity = item.get("id")
        if not isinstance(identity, str) or not identity.strip() or len(identity) > 128 or identity in seen:
            return "Steam 来源标识无效或重复"
        seen.add(identity)
        kind, value = item.get("kind"), item.get("value")
        if not isinstance(kind, str) or kind not in {"game", "creator"} or not isinstance(value, str) or (kind == "game" and not app_id(value)) or (kind == "creator" and not creator_url(value)):
            return "Steam 游戏或开发商、发行商主页地址无效"
        if not isinstance(item.get("name", ""), str) or len(item.get("name", "")) > 200 or not isinstance(item.get("enabled", True), bool):
            return "Steam 来源名称或启用状态无效"
        for key in ("translation_enabled", "translation_append_original"):
            if key in item and not isinstance(item[key], bool):
                return "Steam 来源翻译选项必须是布尔值"
        for key in ("include_dlc", "include_bundles"):
            if not isinstance(item.get(key, False), bool):
                return "Steam 附加内容选项必须是布尔值"
        events = item.get("events", [])
        allowed = {"announcements", "news", "discount"} if kind == "game" else {"discount", "new_listing", "early_access", "release", "full_release"}
        if not isinstance(events, list) or any(not isinstance(event, str) or event not in allowed for event in events) or len(events) != len(set(events)):
            return "Steam 来源监控内容无效"
        feeds = item.get("news_feeds", [])
        if not isinstance(feeds, list) or len(feeds) > 50 or any(not isinstance(x, str) or not x.strip() or len(x) > 200 for x in feeds):
            return "Steam 新闻来源筛选无效"
    interval = data.get("steam_poll_interval", 900)
    if type(interval) is not int or not 300 <= interval <= 86400:
        return "Steam 轮询间隔必须为 300 至 86400 秒"
    region = data.get("steam_region", "CN")
    if not isinstance(region, str) or len(region) != 2 or not region.isascii() or not region.isalpha() or region != region.upper():
        return "Steam 商店地区须为两个大写英文字母"
    protection = data.get("steam_protection", {"min_send_interval": 60, "hourly_limit": 30, "backlog_limit": 500})
    if not isinstance(protection, dict):
        return "Steam 投递保护配置无效"
    for key, low, high in (("min_send_interval", 1, 86400), ("hourly_limit", 1, 10000), ("backlog_limit", 1, 10000)):
        if type(protection.get(key)) is not int or not low <= protection[key] <= high:
            return "Steam 投递保护 %s 数值无效" % key
    groups = data.get("steam_forwarding_groups", [])
    if not isinstance(groups, list):
        return "Steam 转发组必须是列表"
    for group in groups:
        if not isinstance(group, dict):
            return "Steam 转发组必须是对象"
        for key in ("sources", "groups"):
            members = group.get(key)
            if not isinstance(members, list) or any(not isinstance(x, str) or not x.strip() for x in members):
                return "Steam 转发组成员必须是非空字符串列表"


def _validate_qq_c2c_filters(data):
    """校验三条手动转发的类型筛选，各自使用该链路支持的类型集。

    面板只写该链路支持的类型；这里按同一集合校验，避免手改配置写入
    永远不会被渲染的类型。

    兼容性：老版本三条链路共用六类型集合，存量配置里可能存着本链路不支持
    的类型（例如 X 的「表情」）。这些值在校验层必须继续接受——否则会被判为
    "配置损坏"，触发内存降级到默认值并丢掉用户全部配置。读取层
    （config._c2c_relay_filter）会按链路支持集归一化，面板保存时也会写回
    规范值，因此老配置会在下一次保存时自然收敛。
    """
    from plugins.filter import STEAM_MESSAGE_TYPES
    legacy_types = set(ALL_MESSAGE_TYPES)
    for user in data.get("qq_user_openids", []):
        if not isinstance(user, dict):
            continue
        for key, supported in (("qq_c2c_relay_filter", DISCORD_MESSAGE_TYPES),
                               ("x_c2c_relay_filter", X_MESSAGE_TYPES),
                               ("bilibili_c2c_relay_filter", BILIBILI_MESSAGE_TYPES),
                               ("steam_c2c_relay_filter", STEAM_MESSAGE_TYPES)):
            if key not in user:
                continue
            value = user[key]
            if key == "x_c2c_relay_filter" and isinstance(value, dict) and "include_quote_media" in value and not isinstance(value["include_quote_media"], bool):
                return "qq_user_openids.x_c2c_relay_filter.include_quote_media 必须是布尔值"
            types = value.get("filter_message_types") if isinstance(value, dict) else None
            if not isinstance(types, list) or any(not isinstance(t, str) or t not in supported for t in types):
                return "qq_user_openids.%s.filter_message_types 包含不支持的类型" % key
    for key, supported, label in (
        ("qq_c2c_relay_filter", DISCORD_MESSAGE_TYPES, "qq_c2c_relay_filter"),
        ("x_c2c_relay_filter", X_MESSAGE_TYPES, "x_c2c_relay_filter"),
        ("bilibili_c2c_relay_filter", BILIBILI_MESSAGE_TYPES, "bilibili_c2c_relay_filter"),
    ):
        relay_filter = data.get(key)
        if not isinstance(relay_filter, dict):
            return "%s 必须是对象" % label
        if key == "x_c2c_relay_filter" and "include_quote_media" in relay_filter and not isinstance(relay_filter["include_quote_media"], bool):
            return "x_c2c_relay_filter.include_quote_media 必须是布尔值"
        values = relay_filter.get("filter_message_types")
        if not isinstance(values, list):
            return "%s.filter_message_types 必须是列表" % label
        # 接受该链路支持的类型与老版本的六类型集合（后者由读取层归一化）。
        allowed_types = set(supported) | legacy_types
        if any(not isinstance(value, str) or value not in allowed_types for value in values):
            return "%s.filter_message_types 包含不支持的类型" % label


def _validate_backfill_and_failure_notifications(data):
    if "backfill_enabled" in data and not isinstance(data["backfill_enabled"], bool):
        return "backfill_enabled 必须是布尔值"
    if "backfill_limit" in data:
        limit = data["backfill_limit"]
        if not isinstance(limit, int) or isinstance(limit, bool) or limit <= 0:
            return "backfill_limit 必须是正整数"

    failure_notification = data.get("failure_notification")
    if not isinstance(failure_notification, dict):
        return "failure_notification 必须是对象"
    if not isinstance(failure_notification.get("enabled"), bool):
        return "failure_notification.enabled 必须是布尔值"
    cooldown = failure_notification.get("cooldown_seconds")
    if (
        not isinstance(cooldown, int)
        or isinstance(cooldown, bool)
        or not 60 <= cooldown <= 86400
    ):
        return "failure_notification.cooldown_seconds 必须是 60 到 86400 之间的整数"


def _validate_interval_schedule(message, prefix):
    for key, maximum in (("interval_days", 3650), ("interval_hours", 23), ("interval_minutes", 59)):
        value = message.get(key)
        if not isinstance(value, int) or isinstance(value, bool) or value < 0 or value > maximum:
            return "%s.%s 数值无效" % (prefix, key)
    if (
        message.get("interval_days", 0) == 0
        and message.get("interval_hours", 0) == 0
        and message.get("interval_minutes", 0) == 0
    ):
        return prefix + " 的间隔至少需要 1 分钟"
    anchor_at = message.get("anchor_at", "")
    if not isinstance(anchor_at, str):
        return prefix + ".anchor_at 必须是日期时间字符串"
    if anchor_at:
        try:
            datetime.strptime(anchor_at, "%Y-%m-%dT%H:%M")
        except ValueError:
            return prefix + ".anchor_at 必须是 YYYY-MM-DD HH:MM 格式"


def _validate_calendar_schedule(message, prefix):
    calendar_type = message.get("calendar_type")
    if calendar_type not in ("weekly", "monthly", "yearly"):
        return prefix + ".calendar_type 必须是 weekly、monthly 或 yearly"
    send_time = message.get("send_time")
    if (
        not isinstance(send_time, str)
        or re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", send_time) is None
    ):
        return prefix + ".send_time 必须是 HH:MM 格式"
    if calendar_type == "weekly":
        weekdays = message.get("weekdays")
        if not isinstance(weekdays, list) or not weekdays:
            return prefix + ".weekdays 必须至少选择一天"
        for weekday in weekdays:
            if not isinstance(weekday, int) or isinstance(weekday, bool) or weekday < 0 or weekday > 6:
                return prefix + ".weekdays 必须是 0 到 6 之间的整数"
        if len(set(weekdays)) != len(weekdays):
            return prefix + ".weekdays 不能有重复值"
    elif calendar_type == "monthly":
        day_of_month = message.get("day_of_month")
        if not isinstance(day_of_month, int) or isinstance(day_of_month, bool) or not 1 <= day_of_month <= 31:
            return prefix + ".day_of_month 必须是 1 到 31 之间的整数"
    else:
        month = message.get("month")
        day = message.get("day")
        if not isinstance(month, int) or isinstance(month, bool) or not 1 <= month <= 12:
            return prefix + ".month 必须是 1 到 12 之间的整数"
        if not isinstance(day, int) or isinstance(day, bool) or not 1 <= day <= 31:
            return prefix + ".day 必须是 1 到 31 之间的整数"


def _validate_scheduled_messages(data):
    scheduled = data.get("scheduled_message")
    if not isinstance(scheduled, dict):
        return "scheduled_message 必须是对象"
    if "command_paused" in scheduled and not isinstance(scheduled["command_paused"], bool):
        return "scheduled_message.command_paused 必须是布尔值"
    if not isinstance(scheduled.get("content"), str):
        return "scheduled_message.content 必须是字符串"
    if len(scheduled["content"]) > 20000:
        return "scheduled_message.content 不能超过 20000 个字符"
    target_groups = scheduled.get("target_groups")
    if not isinstance(target_groups, list):
        return "scheduled_message.target_groups 必须是列表"
    for group_openid in target_groups:
        if not isinstance(group_openid, str) or not group_openid.strip():
            return "scheduled_message.target_groups 的每一项必须是非空字符串"
    messages = scheduled.get("messages")
    if not isinstance(messages, list):
        return "scheduled_message.messages 必须是列表"
    message_groups = scheduled.get("message_groups")
    if message_groups is not None:
        if not isinstance(message_groups, list):
            return "scheduled_message.message_groups 必须是列表"
        grouped_messages = []
        for group_index, group in enumerate(message_groups, start=1):
            prefix = "scheduled_message.message_groups[%d]" % group_index
            if not isinstance(group, dict):
                return prefix + " 必须是对象"
            for key in ("id", "name"):
                if key in group and (not isinstance(group[key], str) or not group[key].strip()):
                    return prefix + ".%s 必须是非空字符串" % key
            if "enabled" in group and not isinstance(group["enabled"], bool):
                return prefix + ".enabled 必须是布尔值"
            target_mode = group.get("target_mode", "groups")
            if target_mode not in SCHEDULED_TARGET_MODES:
                return prefix + ".target_mode 必须是 groups、forward_group 或 all"
            for key in ("target_groups", "forward_groups"):
                values = group.get(key, [])
                if not isinstance(values, list):
                    return prefix + ".%s 必须是列表" % key
                if any(not isinstance(item, str) or not item.strip() for item in values):
                    return prefix + ".%s 的每一项必须是非空字符串" % key
            disabled_targets = group.get("disabled_target_groups", [])
            if not isinstance(disabled_targets, list) or any(not isinstance(item, str) or not item.strip() for item in disabled_targets):
                return prefix + ".disabled_target_groups 必须是非空字符串列表"
            if target_mode == SCHEDULED_TARGET_FORWARD_GROUP and not group.get("forward_groups"):
                return prefix + ".forward_groups 在转发组模式下不能为空"
            children = group.get("messages", [])
            if not isinstance(children, list):
                return prefix + ".messages 必须是列表"
            for child in children:
                if not isinstance(child, dict):
                    return prefix + ".messages 的每一项必须是对象"
                grouped_messages.append(dict(child, target_mode=target_mode,
                    target_groups=group.get("target_groups", []),
                    forward_groups=group.get("forward_groups", [])))
        if message_groups:
            messages = grouped_messages
    total_attachment_bytes = 0
    total_image_bytes = 0
    for index, message in enumerate(messages, start=1):
        prefix = "scheduled_message.messages[%d]" % index
        if not isinstance(message, dict):
            return prefix + " 必须是对象"
        if "id" in message and (
            not isinstance(message["id"], str) or not message["id"].strip()
        ):
            return prefix + ".id 必须是非空字符串"
        if "enabled" in message and not isinstance(message["enabled"], bool):
            return prefix + ".enabled 必须是布尔值"
        content = message.get("content")
        if not isinstance(content, str):
            return prefix + ".content 必须是字符串"
        if len(content) > 20000:
            return prefix + ".content 不能超过 20000 个字符"
        title = message.get("title", "")
        if not isinstance(title, str):
            return prefix + ".title 必须是字符串"
        if "\n" in title or "\r" in title:
            return prefix + ".title 不能包含换行符"
        if len(title) > 200:
            return prefix + ".title 不能超过 200 个字符"
        image_data = message.get("image_data", "")
        if not isinstance(image_data, str):
            return prefix + ".image_data 必须是字符串"
        image_name = message.get("image_name", "")
        if not isinstance(image_name, str) or len(image_name) > 255:
            return prefix + ".image_name 必须是 255 个字符以内的字符串"
        attachment_id = message.get("attachment_id", "")
        attachment_type = message.get("attachment_type", "")
        attachment_mime = message.get("attachment_mime", "")
        attachment_name = message.get("attachment_name", "")
        attachment_size = message.get("attachment_size", 0)
        if not isinstance(attachment_id, str):
            return prefix + ".attachment_id 必须是字符串"
        if attachment_id:
            if image_data:
                return prefix + "不能同时包含旧图片数据和媒体附件"
            if attachment_type not in ("image", "video", "audio"):
                return prefix + ".attachment_type 必须是 image、video 或 audio"
            if not isinstance(attachment_mime, str) or not isinstance(attachment_name, str) or len(attachment_name) > 255:
                return prefix + ".attachment_mime 或 attachment_name 无效"
            try:
                validate_attachment_metadata(attachment_id, attachment_type, attachment_mime)
            except ValueError as exc:
                return prefix + ".attachment_id " + str(exc)
            if type(attachment_size) is not int or not 0 < attachment_size <= SCHEDULED_ATTACHMENT_MAX_BYTES:
                return prefix + ".attachment_size 必须大于 0 且不超过 30 MiB"
            total_attachment_bytes += attachment_size
            if total_attachment_bytes > SCHEDULED_ATTACHMENTS_TOTAL_MAX_BYTES:
                return "所有定时消息附件总大小不能超过 30 MiB"
        elif attachment_type or attachment_mime or attachment_name or attachment_size not in (0, None):
            return prefix + "不能在没有附件时填写附件信息"
        if image_data:
            try:
                image_bytes, _mime_type = decode_scheduled_image_data(image_data)
            except ValueError as exc:
                return prefix + ".image_data " + str(exc)
            total_image_bytes += len(image_bytes)
            if total_image_bytes > SCHEDULED_IMAGES_TOTAL_MAX_BYTES:
                return "定时消息图片总大小不能超过 3 MiB"
            total_attachment_bytes += len(image_bytes)
            if total_attachment_bytes > SCHEDULED_ATTACHMENTS_TOTAL_MAX_BYTES:
                return "所有定时消息附件总大小不能超过 30 MiB"
        elif image_name:
            return prefix + ".image_name 不能在没有图片时填写"
        if not content.strip() and not image_data and not attachment_id:
            return prefix + ".content 不能为空（仅附件消息除外）"
        target_mode = message.get("target_mode", SCHEDULED_TARGET_GROUP)
        if target_mode not in SCHEDULED_TARGET_MODES:
            return prefix + ".target_mode 必须是 groups、forward_group 或 all"
        for key in ("target_groups", "forward_groups"):
            values = message.get(key, [])
            if not isinstance(values, list):
                return prefix + "." + key + " 必须是列表"
            for value in values:
                if not isinstance(value, str) or not value.strip():
                    return prefix + "." + key + " 的每一项必须是非空字符串"
        if target_mode == SCHEDULED_TARGET_FORWARD_GROUP and not message.get("forward_groups"):
            return prefix + ".forward_groups 在转发组模式下不能为空"
        # 指定群模式允许空列表：表示沿用顶层 scheduled_message.target_groups 默认目标，
        # 是「未单独设置目标」的合法状态，不能在保存时判为配置损坏。
        schedule_type = message.get("schedule_type")
        if schedule_type not in ("interval", "calendar", "once"):
            return prefix + ".schedule_type 必须是 interval、calendar 或 once"
        if schedule_type == "interval":
            error = _validate_interval_schedule(message, prefix)
        elif schedule_type == "calendar":
            error = _validate_calendar_schedule(message, prefix)
        else:
            once_at = message.get("once_at")
            if not isinstance(once_at, str):
                return prefix + ".once_at 必须是日期时间字符串"
            try:
                datetime.strptime(once_at, "%Y-%m-%dT%H:%M")
            except ValueError:
                return prefix + ".once_at 必须是 YYYY-MM-DDTHH:MM 格式"
            completed_at = message.get("completed_at", "")
            if not isinstance(completed_at, str):
                return prefix + ".completed_at 必须是字符串"
            execution_status = message.get("execution_status", "")
            if execution_status not in ("", "sent", "missed"):
                return prefix + ".execution_status 必须是 sent 或 missed"
            if completed_at and message.get("execution_status") not in ("sent", "missed"):
                return prefix + ".execution_status 必须是 sent 或 missed"
        if error:
            return error


def _validate_translation_settings(data):
    for name in ("translation", "x_translation"):
        translation = data.get(name)
        if not isinstance(translation, dict):
            return "%s 必须是对象" % name
        if not isinstance(translation.get("enabled"), bool):
            return "%s.enabled 必须是布尔值" % name
        if translation.get("provider") not in ("tencent_tmt", "ai"):
            return "%s.provider 不支持" % name
        if translation.get("fallback_provider") not in ("", "tencent_tmt", "ai"):
            return "%s.fallback_provider 不支持" % name
        if not isinstance(translation.get("target_language"), str):
            return "%s.target_language 必须是字符串" % name
        for key in ("append_original", "only_non_chinese"):
            if not isinstance(translation.get(key), bool):
                return "%s.%s 必须是布尔值" % (name, key)


def _validate_ai_settings(data):
    ai = data.get("ai")
    if not isinstance(ai, dict):
        return "ai 必须是对象"
    for key in ("base_url", "model", "api_key_env"):
        if not isinstance(ai.get(key), str):
            return "ai.%s 必须是字符串" % key
    ai_numeric_limits = (
        ("timeout_seconds", AI_TIMEOUT_SECONDS_MAX),
        ("max_output_tokens", AI_OUTPUT_TOKENS_MAX),
    )
    for key, maximum in ai_numeric_limits:
        value = ai.get(key)
        if not isinstance(value, int) or isinstance(value, bool) or not 1 <= value <= maximum:
            return "ai.%s 必须是 1 到 %d 之间的整数" % (key, maximum)

    ai_profiles = data.get("ai_profiles", [])
    if not isinstance(ai_profiles, list):
        return "ai_profiles 必须是列表"
    if len(ai_profiles) > 20:
        return "ai_profiles 最多保留 20 个配置"
    profile_ids = set()
    for index, profile in enumerate(ai_profiles):
        prefix = "ai_profiles[%d]" % index
        if not isinstance(profile, dict):
            return "%s 必须是对象" % prefix
        for key in ("id", "name", "base_url", "model", "api_key_env"):
            if not isinstance(profile.get(key), str):
                return "%s.%s 必须是字符串" % (prefix, key)
        profile_id = profile.get("id", "").strip()
        if not profile_id:
            return "%s.id 不能为空" % prefix
        if profile_id in profile_ids:
            return "%s.id 不能重复" % prefix
        profile_ids.add(profile_id)
        if not profile.get("name", "").strip():
            return "%s.name 不能为空" % prefix
        for key, maximum in ai_numeric_limits:
            value = profile.get(key)
            if not isinstance(value, int) or isinstance(value, bool) or not 1 <= value <= maximum:
                return "%s.%s 必须是 1 到 %d 之间的整数" % (prefix, key, maximum)
    ai_active_profile = data.get("ai_active_profile", "")
    if not isinstance(ai_active_profile, str):
        return "ai_active_profile 必须是字符串"
    if ai_active_profile and ai_active_profile not in profile_ids:
        return "ai_active_profile 不存在"
    ai_profile_priority = data.get("ai_profile_priority", [])
    if not isinstance(ai_profile_priority, list):
        return "ai_profile_priority 必须是列表"
    priority_ids = set()
    for index, profile_id in enumerate(ai_profile_priority):
        if not isinstance(profile_id, str) or not profile_id.strip():
            return "ai_profile_priority[%d] 必须是非空字符串" % index
        if profile_id in priority_ids:
            return "ai_profile_priority 不能包含重复配置"
        if profile_id not in profile_ids:
            return "ai_profile_priority[%d] 指向不存在的配置" % index
        priority_ids.add(profile_id)
    if ai_profile_priority and priority_ids != profile_ids:
        return "ai_profile_priority 必须包含全部 AI 配置"
    if ai_profile_priority and ai_active_profile and ai_active_profile != ai_profile_priority[0]:
        return "ai_active_profile 必须与首选 AI 配置一致"

    tmt = data.get("tencent_tmt")
    if not isinstance(tmt, dict):
        return "tencent_tmt 必须是对象"
    for key in ("secret_id_env", "secret_key_env", "region"):
        if not isinstance(tmt.get(key), str):
            return "tencent_tmt.%s 必须是字符串" % key
    if not isinstance(tmt.get("project_id"), int) or isinstance(tmt.get("project_id"), bool):
        return "tencent_tmt.project_id 必须是整数"


def _validate_forwarding_groups(
    data,
    max_forwarding_groups,
    require_nonempty_forwarding_groups,
    validate_forwarding_groups,
):
    for key, fields in (
        ("forwarding_groups", ("channels", "groups")),
        ("x_forwarding_groups", ("sources", "groups")),
        ("bilibili_forwarding_groups", ("sources", "groups")),
        ("youtube_forwarding_groups", ("sources", "groups")),
        ("steam_forwarding_groups", ("sources", "groups")),
        ("qq_forwarding_groups", ("groups",)),
    ):
        if not validate_forwarding_groups:
            continue
        if key not in data:
            continue
        groups = data[key]
        if not isinstance(groups, list):
            return "%s 必须是列表" % key
        if key == "forwarding_groups" and not groups and require_nonempty_forwarding_groups:
            return "%s 至少保留 1 个转发组" % key
        if len(groups) > max_forwarding_groups:
            return "%s 最多 %d 个" % (key, max_forwarding_groups)
        ids = set()
        for group in groups:
            if not isinstance(group, dict):
                return "%s 的每一项必须是对象" % key
            group_id = str(group.get("id") or "").strip()
            if not group_id:
                return "%s 的每一项必须有非空 id" % key
            if group_id in ids:
                return "%s 存在重复 id: %s" % (key, group_id)
            ids.add(group_id)
            if not isinstance(group.get("name"), str):
                return "%s 的每一项 name 必须是字符串" % key
            if "enabled" in group and not isinstance(group["enabled"], bool):
                return "%s 的 enabled 必须是布尔值" % key
            for field in fields:
                if not isinstance(group.get(field), list):
                    return "%s 的每一项 %s 必须是列表" % (key, field)
            disabled = group.get("disabled_groups", [])
            if not isinstance(disabled, list) or any(not isinstance(item, str) or not item.strip() for item in disabled):
                return "%s 的每一项 disabled_groups 必须是非空字符串列表" % key



def validate_settings(
    data,
    max_forwarding_groups=30,
    require_nonempty_forwarding_groups=False,
    validate_forwarding_groups=False,
):
    """返回错误文本；返回 None 表示结构通过。"""
    if not isinstance(data, dict):
        return "配置必须是 JSON 对象"

    validators = (
        _validate_image_card,
        _validate_account_entries,
        _validate_x_sources,
        _validate_bilibili_sources_and_protection,
        _validate_youtube_sources_and_protection,
        _validate_steam,
        _validate_qq_c2c_filters,
        _validate_backfill_and_failure_notifications,
        _validate_scheduled_messages,
        _validate_translation_settings,
        _validate_ai_settings,
    )
    for validator in validators:
        error = validator(data)
        if error:
            return error

    return _validate_forwarding_groups(
        data,
        max_forwarding_groups,
        require_nonempty_forwarding_groups,
        validate_forwarding_groups,
    )
