# -*- coding: utf-8 -*-
"""Desktop management functions and in-process API routes."""

import os
import sys
import json
import hashlib
import shutil
import time
import asyncio
import re
import threading
import subprocess
import secrets
import uuid
from datetime import datetime

# ---------------- 路径 ----------------
BASE_DIR = os.path.dirname(os.path.abspath(__file__))      # .../panel
PROJECT_ROOT = os.path.dirname(BASE_DIR)                    # 项目根目录
sys.path.insert(0, PROJECT_ROOT)

from plugins.paths import DATA_DIR as SHARED_DATA_DIR, data_path, COMPILED, EDITION, PROJECT_ROOT as SHARED_ROOT

if COMPILED:
    PROJECT_ROOT = os.fspath(SHARED_ROOT)
    BASE_DIR = os.path.join(PROJECT_ROOT, "panel")

DATA_DIR = os.fspath(SHARED_DATA_DIR)
LOG_DIR = os.path.join(DATA_DIR, "logs")
SETTINGS_FILE = data_path("settings.json")
SETTINGS_BAK = SETTINGS_FILE + ".bak"
BOT_LOG = data_path(os.path.join("logs", "bot.log"))
PANEL_LOG = data_path(os.path.join("logs", "panel.log"))
PID_FILE = data_path("bot.pid")
RUNTIME_LEVEL_FILE = data_path("runtime_log_level.json")
STATS_FILE = data_path("stats.json")
PANEL_AUTH_FILE = data_path("panel_auth.json")
DISCORD_LAST_FILE = data_path("discord_last.json")
RETRY_PENDING_FILE = data_path("retry_pending.json")
DELIVERY_DEDUP_DB_FILE = data_path("delivery_dedup.sqlite3")
RESTORE_BACKUP_DIR = data_path("restore_backups")
PANEL_LOG_MAX_BYTES = 5 * 1024 * 1024
PANEL_LOG_BACKUPS = 3

# 正式安装包使用 {项目根}\python\python.exe（standalone Python，无 .venv）；
# 开发环境若存在 .venv 则优先使用，否则回退到项目根的 python。
VENV_PYTHON = os.path.join(PROJECT_ROOT, ".venv", "Scripts", "python.exe")
if not os.path.exists(VENV_PYTHON):
    VENV_PYTHON = os.path.join(PROJECT_ROOT, "python", "python.exe")
BOT_ENTRY = os.path.join(PROJECT_ROOT, "bot.py")
if COMPILED:
    VENV_PYTHON = os.path.join(PROJECT_ROOT, "WRelay.Bot.exe")
    BOT_ENTRY = None

BOT_PORT = 18082

# ---------------- 转发组 ----------------
# 与 plugins/config.py（bot 侧）保持一致：
#   默认组 id=default / name=转发组1；成员 = 当前全局 enabled 的频道/群。
# Discord 转发组只表达“频道→群”路由关系；QQ→QQ 使用独立的 qq_forwarding_groups。
# 磁盘迁移在 main() 启动时一次性执行，不能放 load_settings()：
# 测试用临时 settings 文件做"其他字段逐字节不变"断言，load 路径写盘会破坏它。
FORWARDING_GROUP_DEFAULT_ID = "default"
FORWARDING_GROUP_MAX = 30

# ---------------- 开机自启 ----------------
# Windows Run 注册项的值名是任务管理器显示名称，图标从目标程序读取。
AUTOSTART_RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
AUTOSTART_VALUE_NAME = "WRelay"
AUTOSTART_LEGACY_VBS_NAME = "WRelayAutostart.vbs"
AUTOSTART_LEGACY_LINK_NAME = "WRelay.lnk"
if EDITION == "test":
    AUTOSTART_VALUE_NAME = "WRelay Test"
    AUTOSTART_LEGACY_VBS_NAME = "WRelayTestAutostart.vbs"
    AUTOSTART_LEGACY_LINK_NAME = "WRelay Test.lnk"
AUTOSTART_FLAG = "--autostart"
RESTART_FLAG = "--restart"
DESKTOP_FLAG = "--desktop"
DESKTOP_RESTART_CALLBACK = None

os.makedirs(LOG_DIR, exist_ok=True)

# pythonw 下没有控制台窗口。面板输出写入可轮转日志，避免 panel.log
# 随运行时间无限增长；单个文件最多 5MB，保留最近 3 份历史文件。
class _RotatingPanelLog:
    def __init__(self, path):
        self.path = path
        self._lock = threading.RLock()
        self._file = None
        self._open()

    @property
    def encoding(self):
        return "utf-8"

    def isatty(self):
        return False

    def _open(self):
        self._file = open(self.path, "a", encoding="utf-8", buffering=1)

    def _rotate(self):
        if self._file is not None:
            self._file.close()
        for index in range(PANEL_LOG_BACKUPS - 1, 0, -1):
            source = "%s.%d" % (self.path, index)
            target = "%s.%d" % (self.path, index + 1)
            if os.path.exists(source):
                os.replace(source, target)
        if os.path.exists(self.path):
            os.replace(self.path, self.path + ".1")
        self._open()

    def write(self, text):
        if not text:
            return 0
        value = str(text)
        with self._lock:
            try:
                current_size = os.path.getsize(self.path)
                if current_size and current_size + len(value.encode("utf-8")) > PANEL_LOG_MAX_BYTES:
                    self._rotate()
            except OSError:
                # 日志轮转失败时继续写当前文件，不能影响面板功能。
                pass
            self._file.write(value)
        return len(value)

    def flush(self):
        with self._lock:
            self._file.flush()


try:
    _panel_log = _RotatingPanelLog(PANEL_LOG)
    sys.stdout = _panel_log
    sys.stderr = _panel_log
except Exception:
    pass

# 面板与 bot 共用的 JSON 原子写（唯一 tmp + os.replace 重试）
from plugins.json_io import (
    atomic_write_json,
    load_json,
    file_revision,
    json_file_lock,
    update_json,
    _atomic_write_json_unlocked,
    ConcurrentWriteError,
    run_in_thread_to_completion,
)
from plugins.settings_model import SettingsModel, validate_settings
from plugins.ai_protocol import (
    clean_ollama_content,
    ollama_native_chat_endpoint,
)
from plugins.user_errors import localize_user_error
from plugins.startup_config import discord_ready
from panel.backup_restore import (
    BACKUP_MANIFEST_NAME,
    BACKUP_MAX_BYTES,
    BACKUP_MAX_MB,
    BACKUP_RUNTIME_NAMES,
    BACKUP_SETTINGS_NAME,
    RESTORE_BACKUP_RETENTION,
    BackupRestoreService,
    RestoreRollbackError,
)
from panel.process_manager import BotProcessManager
from panel.maintenance import MaintenanceService
from panel.desktop_guardian import remember_running, running_intent

# X 转发组：复用 bot 侧的归一化结果（GET 注入默认组）与 source key 派生
# （保存时清理悬空引用）。导入失败时用最小回退（等价于不做注入/清理）。
try:
    from plugins.config import (
        get_bilibili_forwarding_groups,
        _bilibili_source_id,
        get_x_forwarding_groups,
        _x_source_key,
        get_youtube_forwarding_groups,
        _youtube_source_id,
    )
except Exception:
    def get_bilibili_forwarding_groups():
        return []

    def _bilibili_source_id(kind, value):
        return "%s:%s" % (kind, value)

    def get_x_forwarding_groups():
        return []

    def _x_source_key(raw):
        return str(raw or "").lstrip("@")

    def get_youtube_forwarding_groups():
        return []

    def _youtube_source_id(value):
        return "channel:%s" % str(value or "").strip()


def _log(msg):
    """面板运行日志（panel.log），带时间戳"""
    try:
        _panel_log.write("%s %s\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), msg))
    except Exception:
        pass


def _load_panel_token():
    data = load_json(PANEL_AUTH_FILE, default=None)
    token = data.get("token") if isinstance(data, dict) else ""
    if isinstance(token, str) and len(token) >= 32:
        return token
    token = secrets.token_urlsafe(32)
    atomic_write_json(PANEL_AUTH_FILE, {"token": token}, indent=2)
    return token


PANEL_TOKEN = _load_panel_token()


# ---------------- 配置读写 ----------------
def load_settings():
    from plugins import bot_profiles
    raw = bot_profiles.read(SETTINGS_FILE) if bot_profiles.ids(SETTINGS_FILE) else load_json(SETTINGS_FILE, default=None)
    model = SettingsModel.from_data(
        raw,
        _default_discord_channels(),
        _default_qq_group_openids(),
    )
    # 旧测试属性 / 模式选择的磁盘迁移统一在 main() 启动时执行；
    # load 路径只补齐共享模型字段，不写盘。
    return model.to_dict()


def _settings_revision():
    """返回 settings.json 当前版本，用于阻止旧页面覆盖新配置。"""
    from plugins.bot_profiles import revision
    return revision(SETTINGS_FILE)


def _load_settings_snapshot():
    """读取配置及其写入前必须匹配的版本。

    先取版本、再读配置：若中间被其他进程修改，后续保存会因版本不匹配
    被拒绝，绝不把旧快照写回新文件。
    """
    revision = _settings_revision()
    return load_settings(), revision


def _default_discord_channels():
    try:
        from plugins.config import DISCORD_CHANNELS
        return DISCORD_CHANNELS
    except Exception:
        return {}


def _default_qq_group_openids():
    try:
        from plugins.config import QQ_GROUP_OPENIDS
        return QQ_GROUP_OPENIDS
    except Exception:
        return []


def get_default_settings():
    return SettingsModel.default(
        _default_discord_channels(),
        _default_qq_group_openids(),
    ).to_dict()


def _validate_settings(data):
    """保存前结构校验；规则与 Bot 侧共用。"""
    return validate_settings(
        data,
        max_forwarding_groups=FORWARDING_GROUP_MAX,
        require_nonempty_forwarding_groups=not bool(data.get("bot_profile_ids")),
        validate_forwarding_groups=True,
    )


# ---------------- 安全备份与恢复 ----------------
def _backup_service():
    return BackupRestoreService(
        settings_file=SETTINGS_FILE,
        discord_last_file=DISCORD_LAST_FILE,
        retry_pending_file=RETRY_PENDING_FILE,
        delivery_dedup_file=DELIVERY_DEDUP_DB_FILE,
        restore_backup_dir=RESTORE_BACKUP_DIR,
        file_lock=json_file_lock,
        atomic_write_json_unlocked=_atomic_write_json_unlocked,
        default_settings_factory=get_default_settings,
        settings_validator=_validate_settings,
        logger=_log,
    )


def _backup_targets():
    return _backup_service().backup_targets()


def _lock_backup_targets(names):
    return _backup_service().lock_backup_targets(names)


def _backup_manifest(names, include_runtime_state):
    return BackupRestoreService.backup_manifest(names, include_runtime_state)


def create_backup_archive(include_runtime_state=False):
    return _backup_service().create_backup_archive(include_runtime_state)


def _read_restore_archive(payload):
    return _backup_service().read_restore_archive(payload)


def _save_restore_rollback(names):
    return _backup_service().save_restore_rollback(names)


def _prune_restore_rollbacks(current_path):
    return _backup_service().prune_restore_rollbacks(current_path)


def restore_backup_archive(
    payload,
    include_runtime_state=False,
    confirmed_runtime_state=False,
):
    return _backup_service().restore_backup_archive(
        payload,
        include_runtime_state,
        confirmed_runtime_state,
        targets_provider=_backup_targets,
        lock_targets=_lock_backup_targets,
        save_rollback=_save_restore_rollback,
        read_archive=_read_restore_archive,
    )


def _sync_legacy_scheduled_message(scheduled, body):
    """把旧版 timer 字段同步到新版 messages 的第一条消息。"""
    if "message_groups" in body:
        return
    legacy_keys = {
        "content", "schedule_mode", "every_days", "every_weeks",
        "every_months", "weekdays", "send_time", "anchor_date",
    }
    if not any(key in body for key in legacy_keys):
        return
    if "content" in body and not str(body.get("content") or "").strip():
        scheduled["messages"] = []
        return
    messages = scheduled.get("messages")
    if not isinstance(messages, list):
        messages = []
    if messages and isinstance(messages[0], dict):
        first = dict(messages[0])
    else:
        first = {
            "id": "manual-1",
            "content": "",
            "schedule_type": "interval",
            "interval_days": 1,
            "interval_hours": 0,
            "interval_minutes": 0,
            "anchor_at": "",
            "calendar_type": "weekly",
            "weekdays": [0],
            "day_of_month": 1,
            "month": 1,
            "day": 1,
            "send_time": "09:00",
        }
    def _body_int(key, default=1):
        try:
            return int(body.get(key) or default)
        except (TypeError, ValueError):
            return default
    if "content" in body:
        first["content"] = body["content"]
    mode = body.get("schedule_mode")
    if mode == "days":
        first["schedule_type"] = "interval"
        first["interval_days"] = _body_int("every_days")
        first["interval_hours"] = 0
        first["interval_minutes"] = 0
    elif mode == "weekly":
        first["schedule_type"] = "interval"
        first["interval_days"] = _body_int("every_weeks") * 7
        first["interval_hours"] = 0
        first["interval_minutes"] = 0
    elif mode == "monthly":
        first["schedule_type"] = "calendar"
        first["calendar_type"] = "monthly"
        first["day_of_month"] = 1
        anchor_date = body.get("anchor_date")
        if isinstance(anchor_date, str) and len(anchor_date) >= 10:
            try:
                first["day_of_month"] = int(anchor_date[8:10])
            except ValueError:
                pass
    if "send_time" in body:
        first["send_time"] = body["send_time"]
    if "anchor_date" in body and first.get("schedule_type") == "interval":
        anchor_date = body.get("anchor_date") or ""
        send_time = first.get("send_time") or "09:00"
        first["anchor_at"] = (anchor_date + "T" + send_time) if anchor_date else ""
    if "weekdays" in body and mode == "weekly":
        first["weekdays"] = body["weekdays"]
    scheduled["messages"] = [first] + [item for item in messages[1:] if isinstance(item, dict)]


def _normalize_forwarding_groups(data):
    """写盘前归一化转发组（fg 缺失时仅清理 is_test，兼容旧载荷/测试）。

    - 移除群/频道条目上的旧 is_test 属性（测试组概念已取消，不并入任何测试组）
    - 每项规整为 {id, name, channels[], groups[]}，id/name 取 str
    - channels/groups 去重并剔除已被删除的频道/群（不留悬空引用）
    - 不自动创建或强制保留任何特殊「测试组」；已存在的组（含普通 id 组）
      原样保留，不再赋予其特殊意义
    - 不按 enabled 裁剪：转发组保留路由关系，全局启用切换不丢勾选"""
    # 旧测试属性一律清理（写盘后不再出现该字段）
    for key in ("discord_channels", "qq_group_openids"):
        for item in data.get(key, []):
            if isinstance(item, dict):
                item.pop("is_test", None)

    fgs = data.get("forwarding_groups")
    if not isinstance(fgs, list) or not fgs:
        return
    known_channels = {
        str(c.get("id"))
        for c in data.get("discord_channels", [])
        if isinstance(c, dict) and c.get("id")
    }
    known_groups = {
        str(g.get("openid"))
        for g in data.get("qq_group_openids", [])
        if isinstance(g, dict) and g.get("openid")
    }
    clean = []
    for fg in fgs:
        if not isinstance(fg, dict):
            continue
        gid = str(fg.get("id") or "").strip()
        if not gid:
            continue
        clean.append({
            "id": gid,
            "name": str(fg.get("name") or "").strip() or gid,
            "enabled": fg.get("enabled", True) is not False,
            "channels": sorted({
                str(c) for c in fg.get("channels") or []
                if str(c) and str(c) in known_channels
            }),
            "groups": sorted({
                str(g) for g in fg.get("groups") or []
                if str(g) and str(g) in known_groups
            }),
        })
    data["forwarding_groups"] = clean


def _normalize_x_forwarding_groups(data):
    """写盘前归一化 X 转发组（x_forwarding_groups 缺失时不动，兼容旧载荷）。

    - 每项规整为 {id, name, sources[], groups[]}，id/name 取 str
    - sources/groups 去重并剔除悬空引用：
      source 不在 x_rss_sources（按 bot 侧 _x_source_key 派生 key）、
      群 openid 不在 qq_group_openids
    - 不按 enabled 裁剪：enabled 只影响运行，成员关系独立保存
    - 无固定测试组；空列表原样保留（bot 侧内存回退默认组）"""
    xfgs = data.get("x_forwarding_groups")
    if not isinstance(xfgs, list):
        return
    known_sources = {
        _x_source_key(str(s.get("source") or ""))
        for s in data.get("x_rss_sources", [])
        if isinstance(s, dict) and str(s.get("source") or "").strip()
    }
    known_sources.discard("")
    known_groups = {
        str(g.get("openid"))
        for g in data.get("qq_group_openids", [])
        if isinstance(g, dict) and g.get("openid")
    }
    clean = []
    seen_ids = set()
    for xfg in xfgs:
        if not isinstance(xfg, dict):
            continue
        xid = str(xfg.get("id") or "").strip()
        if not xid or xid in seen_ids:
            continue
        seen_ids.add(xid)
        clean.append({
            "id": xid,
            "name": str(xfg.get("name") or "").strip() or xid,
            "enabled": xfg.get("enabled", True) is not False,
            "sources": [
                k for k in dict.fromkeys(str(s) for s in xfg.get("sources") or [])
                if k and k in known_sources
            ],
            "groups": [
                o for o in dict.fromkeys(str(g) for g in xfg.get("groups") or [])
                if o and o in known_groups
            ],
        })
    data["x_forwarding_groups"] = clean


def _normalize_bilibili_forwarding_groups(data):
    """写盘前归一化 Bilibili 转发组，清理已删除来源/群的引用。"""
    groups = data.get("bilibili_forwarding_groups")
    if not isinstance(groups, list):
        return
    known_sources = set()
    for source in data.get("bilibili_sources", []):
        if not isinstance(source, dict):
            continue
        kind = str(source.get("kind") or "up").strip().lower()
        value = str(source.get("value") or source.get("uid") or "").strip()
        source_id = str(source.get("id") or _bilibili_source_id(kind, value)).strip()
        if source_id:
            known_sources.add(source_id)
    known_groups = {
        str(group.get("openid"))
        for group in data.get("qq_group_openids", [])
        if isinstance(group, dict) and group.get("openid")
    }
    clean = []
    seen_ids = set()
    for group in groups:
        if not isinstance(group, dict):
            continue
        group_id = str(group.get("id") or "").strip()
        if not group_id or group_id in seen_ids:
            continue
        seen_ids.add(group_id)
        clean.append({
            "id": group_id,
            "name": str(group.get("name") or "").strip() or group_id,
            "enabled": group.get("enabled", True) is not False,
            "sources": [
                value for value in dict.fromkeys(str(item) for item in group.get("sources") or [])
                if value and value in known_sources
            ],
            "groups": [
                value for value in dict.fromkeys(str(item) for item in group.get("groups") or [])
                if value and value in known_groups
            ],
        })
    data["bilibili_forwarding_groups"] = clean


def _normalize_youtube_forwarding_groups(data):
    """写盘前归一化 YouTube 转发组，清理已删除来源/群的引用。"""
    groups = data.get("youtube_forwarding_groups")
    if not isinstance(groups, list):
        return
    known_sources = set()
    for source in data.get("youtube_sources", []):
        if not isinstance(source, dict):
            continue
        value = str(source.get("value") or source.get("channel") or "").strip()
        source_id = str(source.get("id") or _youtube_source_id(value)).strip()
        if source_id:
            known_sources.add(source_id)
    known_groups = {
        str(group.get("openid"))
        for group in data.get("qq_group_openids", [])
        if isinstance(group, dict) and group.get("openid")
    }
    clean = []
    seen_ids = set()
    for group in groups:
        if not isinstance(group, dict):
            continue
        group_id = str(group.get("id") or "").strip()
        if not group_id or group_id in seen_ids:
            continue
        seen_ids.add(group_id)
        clean.append({
            "id": group_id,
            "name": str(group.get("name") or "").strip() or group_id,
            "enabled": group.get("enabled", True) is not False,
            "sources": [
                value for value in dict.fromkeys(str(item) for item in group.get("sources") or [])
                if value and value in known_sources
            ],
            "groups": [
                value for value in dict.fromkeys(str(item) for item in group.get("groups") or [])
                if value and value in known_groups
            ],
        })
    data["youtube_forwarding_groups"] = clean


def _normalize_qq_forwarding_groups(data):
    """写盘前归一化 QQ→QQ 独立转发组，剔除已删除的 QQ 群。"""
    qfgs = data.get("qq_forwarding_groups")
    known_groups = {
        str(g.get("openid"))
        for g in data.get("qq_group_openids", [])
        if isinstance(g, dict) and g.get("openid")
    }
    # 空列表表示用户明确删除全部 QQ→QQ 转发组，允许保存为空。
    if isinstance(qfgs, list) and not qfgs:
        data["qq_forwarding_groups"] = []
        return
    if not isinstance(qfgs, list):
        qfgs = [{
            "id": "qq_default",
            "name": "转发组1",
            "enabled": True,
            "groups": [
                str(g.get("openid"))
                for g in data.get("qq_group_openids", [])
                if isinstance(g, dict) and g.get("openid") and g.get("enabled")
            ],
        }]
    clean = []
    seen_ids = set()
    for qfg in qfgs:
        if not isinstance(qfg, dict):
            continue
        qid = str(qfg.get("id") or "").strip()
        if not qid or qid in seen_ids:
            continue
        seen_ids.add(qid)
        clean.append({
            "id": qid,
            "name": str(qfg.get("name") or "").strip() or qid,
            "enabled": qfg.get("enabled", True) is not False,
            "groups": [
                value for value in dict.fromkeys(str(g) for g in qfg.get("groups") or [])
                if value and value in known_groups
            ],
        })
    data["qq_forwarding_groups"] = clean


def save_settings(data, expected_revision=None):
    from plugins import bot_profiles
    if bot_profiles.ids(SETTINGS_FILE):
        return bot_profiles.save(SETTINGS_FILE, data, expected_revision)
    # 备份上一版配置（任何误写/损坏都可从 settings.json.bak 恢复），
    # 再走统一原子写（唯一 tmp + os.replace，见 plugins/json_io.py）
    _normalize_forwarding_groups(data)
    _normalize_x_forwarding_groups(data)
    _normalize_bilibili_forwarding_groups(data)
    _normalize_youtube_forwarding_groups(data)
    _normalize_qq_forwarding_groups(data)
    with json_file_lock(SETTINGS_FILE):
        if (
            expected_revision is not None
            and file_revision(SETTINGS_FILE) != expected_revision
        ):
            raise ConcurrentWriteError("settings.json 已被其他进程修改")
        try:
            if os.path.exists(SETTINGS_FILE):
                shutil.copyfile(SETTINGS_FILE, SETTINGS_BAK)
        except Exception as exc:
            _log("备份 settings.json.bak 失败: %s" % exc)
        _atomic_write_json_unlocked(SETTINGS_FILE, data, indent=2)
        return file_revision(SETTINGS_FILE)


def migrate_forwarding_groups():
    """磁盘一次性迁移（幂等）：清理旧测试属性，不再创建/保留「测试组」。

    1. 旧 test_group_openid / test_channel_id / is_test 标记 → 仅清理，
       不再并入任何"测试组"（测试组概念已取消）。
    2. 移除群/频道条目的 is_test 属性与顶层 mode 字段（旧模式选择废弃）。
    3. 已存在 forwarding_groups → 原样保留（含普通 id 组，不合并、不重建）。
    4. 旧配置完全无 forwarding_groups → 生成单个默认转发组（全部启用频道/群），
       与旧的"全局启用即全量转发"行为一致。

    必须在 main() 启动时执行而非 load_settings()：迁移写盘会破坏
    test_backfill_toggle 临时文件的"其他字段逐字节不变"断言。重复执行结果不变（幂等）。"""
    data, revision = _load_settings_snapshot()
    before = json.dumps(data, sort_keys=True, ensure_ascii=False)

    # 旧顶层测试键（更早版本：单测试群/单测试频道）→ is_test 标记，随后统一清理
    legacy_g = str(data.get("test_group_openid") or "").strip()
    legacy_c = str(data.get("test_channel_id") or "").strip()
    if legacy_g or legacy_c:
        for g in data.get("qq_group_openids", []):
            if isinstance(g, dict) and str(g.get("openid")) == legacy_g:
                g["is_test"] = True
        for c in data.get("discord_channels", []):
            if isinstance(c, dict) and str(c.get("id")) == legacy_c:
                c["is_test"] = True
        data.pop("test_group_openid", None)
        data.pop("test_channel_id", None)

    # 清理旧 is_test 属性（不再使用频道/群自身测试属性）
    for key in ("qq_group_openids", "discord_channels"):
        for item in data.get(key, []):
            if isinstance(item, dict):
                item.pop("is_test", None)
    data.pop("mode", None)  # 旧模式选择（test/forward/custom）废弃

    fgs = data.get("forwarding_groups")
    if not (isinstance(fgs, list) and fgs):
        # 旧配置无转发组：默认转发组 = 全部启用频道/群（原"全局启用即全量转发"）
        data["forwarding_groups"] = [{
            "id": FORWARDING_GROUP_DEFAULT_ID,
            "name": "转发组1",
            "channels": [
                str(c["id"]) for c in data.get("discord_channels", [])
                if isinstance(c, dict) and c.get("enabled") and c.get("id")
            ],
            "groups": [
                str(g["openid"]) for g in data.get("qq_group_openids", [])
                if isinstance(g, dict) and g.get("enabled") and g.get("openid")
            ],
        }]

    if json.dumps(data, sort_keys=True, ensure_ascii=False) == before:
        return  # 已迁移过，无需写盘（幂等）

    try:
        save_settings(data, expected_revision=revision)
    except ConcurrentWriteError:
        _log("转发组迁移跳过：settings.json 已被其他进程修改")
        return
    fg0 = data["forwarding_groups"][0]
    _log("转发组迁移：默认「%s」（%d 频道 / %d 群）" % (
        fg0.get("name"), len(fg0.get("channels", [])), len(fg0.get("groups", []))))


def get_qq_appid():
    """返回 QQ 开放平台 AppID（settings.json 的 qq_appid）；未配置返回 "" """
    data = load_settings()
    return str(data.get("qq_appid") or "").strip()


# ---------------- 机器人进程管理 ----------------
_bot = {"proc": None}
# API 与看门狗可并发触发启停；重启/看门狗会重入包装函数，因此使用 RLock。
_BOT_CONTROL_LOCK = threading.RLock()

# 看门狗：_want_running 为 True 表示"面板期望机器人保持运行"（点过启动/重启/开机自启），
# 机器人崩溃或被杀后由后台线程自动拉起；手动停止（stop_bot）会置 False，不再自动重启。
_want_running = False
_last_auto_start = 0.0
WATCHDOG_INTERVAL = 10.0   # 每 10 秒检查一次机器人存活
MIN_AUTO_RESTART_GAP = 30.0  # 两次自动重启至少间隔 30 秒，连续崩溃时不刷屏
DISCORD_UNAVAILABLE_GRACE = 120.0  # Discord 连续不可用 2 分钟后重启机器人
DISCORD_RESTART_BASE_GAP = 300.0  # Discord 自动恢复重启从 5 分钟冷却开始
DISCORD_RESTART_MAX_GAP = 3600.0  # 持续故障时逐步延长冷却，最多每小时一次
QQ_UNAVAILABLE_GRACE = 120.0  # QQ 连续不可用 2 分钟后重启机器人
QQ_RESTART_BASE_GAP = 300.0  # QQ 自动恢复重启从 5 分钟冷却开始
QQ_RESTART_MAX_GAP = 3600.0  # 持续故障时逐步延长冷却，最多每小时一次
_discord_unavailable_since = None
_last_discord_restart_attempt = 0.0
_discord_restart_count = 0
_qq_unavailable_since = None
_last_qq_restart_attempt = 0.0
_qq_restart_count = 0


def port_open(port):
    return _process_manager().port_open(port)


def _proc_exists(pid):
    """判断 pid 是否仍在运行。
    用 WaitForSingleObject 检测进程是否已 signaled（终止）：
    即使其它进程（如面板持有的 Popen 句柄）仍持有该进程的对象句柄，
    进程终止后 WaitForSingleObject 也会返回 signaled，
    避免"进程已退出却被误判为运行中"导致看门狗不重启。"""
    return _process_manager().proc_exists(pid)


def read_pid():
    return _process_manager().read_pid()


def write_pid(pid):
    _process_manager().write_pid(pid)


def clear_pid():
    _process_manager().clear_pid()


def bot_status():
    return _process_manager().bot_status()


def _kill_tree(pid):
    _process_manager().kill_tree(pid)


def _process_manager():
    return BotProcessManager(
        project_root=PROJECT_ROOT,
        python_path=VENV_PYTHON,
        bot_entry=BOT_ENTRY,
        pid_file=PID_FILE,
        process_state=_bot,
        logger=_log,
        localize_error=localize_user_error,
    )


def _save_running_intent():
    try:
        remember_running(_want_running)
    except Exception as exc:
        _log("保存机器人运行意图失败: %s" % exc)


def start_bot():
    global _want_running
    with _BOT_CONTROL_LOCK:
        result = _process_manager().start_bot()
        if result.get("ok"):
            _want_running = True
            _save_running_intent()
        return result


def stop_bot():
    global _want_running
    with _BOT_CONTROL_LOCK:
        result = _process_manager().stop_bot()
        if result.get("ok"):
            _want_running = False
            _save_running_intent()
        return result


def restart_bot():
    """重启机器人并保留面板的运行意图，供 API 与看门狗共用。"""
    global _want_running, _discord_unavailable_since, _qq_unavailable_since
    global _last_discord_restart_attempt, _last_qq_restart_attempt
    with _BOT_CONTROL_LOCK:
        _discord_unavailable_since = None
        _qq_unavailable_since = None
        # QQ/Discord 共用同一个 Bot 进程，重启任一连接都会打断另一个连接。
        # 同步冷却时间，避免双链路同时掉线时连续触发两次重启。
        restart_time = time.monotonic()
        _last_discord_restart_attempt = restart_time
        _last_qq_restart_attempt = restart_time
        stop_result = stop_bot()
        if not stop_result.get("ok"):
            _want_running = True
            return stop_result
        _want_running = True
        _save_running_intent()
        time.sleep(1.0)
        return start_bot()


def log_tail(path, n=400, max_bytes=262144):
    """从文件末尾读取最后 n 行（最多读 max_bytes 字节），
    避免整文件读入（bot.log 轮转后仍可能很大）"""
    if not os.path.exists(path):
        return ""
    try:
        size = os.path.getsize(path)
        with open(path, "rb") as f:
            if size > max_bytes:
                f.seek(size - max_bytes)
            data = f.read()
        text = data.decode("utf-8", errors="replace")
        lines = text.splitlines()
        return "\n".join(lines[-n:])
    except Exception:
        return ""


# ---------------- 同步机器人自动发现的新群 / 新用户 ----------------
class DiscoveredStoreError(RuntimeError):
    """自动发现文件存在但无法可靠读取或结构无效。"""


def _read_discovered_data(filename):
    path = os.path.join(DATA_DIR, filename)
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except FileNotFoundError:
        return {}
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise DiscoveredStoreError("自动发现文件读取失败: %s" % filename) from exc
    if not isinstance(data, dict):
        raise DiscoveredStoreError("自动发现文件顶层结构无效: %s" % filename)
    return data


def _read_discovered(filename, key):
    """读取自动发现文件中的 openid 列表；文件缺失代表没有记录。"""
    raw = _read_discovered_data(filename)
    openids = raw.get(key, [])
    if not isinstance(openids, list) or any(not isinstance(value, str) for value in openids):
        raise DiscoveredStoreError("自动发现文件 %s.%s 结构无效" % (filename, key))
    return [value for value in openids if value]


def _read_discovered_group_bot_ids():
    """读取自动发现群与 QQ Bot 的归属映射；缺失的旧字段兼容为空映射。"""
    raw = _read_discovered_data("qq_group_openids.json")
    bindings = raw.get("group_bot_ids", {})
    if not isinstance(bindings, dict):
        raise DiscoveredStoreError("自动发现文件 group_bot_ids 结构无效")
    result = {}
    for openid, bot_id in bindings.items():
        if not isinstance(openid, str) or not isinstance(bot_id, str):
            raise DiscoveredStoreError("自动发现文件 group_bot_ids 项结构无效")
        openid = openid.strip()
        bot_id = bot_id.strip()
        if openid and bot_id:
            result[openid] = bot_id
    return result


def sync_discovered_groups(data, openids=None):
    """把发现的群加入 settings；openids 指定时只添加这些（供勾选确认使用）"""
    groups = data.setdefault("qq_group_openids", [])
    known = {str(g.get("openid", "")) for g in groups}
    bot_ids = _read_discovered_group_bot_ids()
    if openids is None:
        openids = _read_discovered("qq_group_openids.json", "group_openids")
    else:
        allowed = set(_read_discovered("qq_group_openids.json", "group_openids"))
        openids = [o for o in openids if str(o) in allowed]
    added = 0
    for openid in openids:
        openid = str(openid)
        if not openid or openid in known:
            continue
        groups.append(
            {
                "openid": openid,
                "enabled": False,
                "remark": "自动发现，点击启用",
                "bot_id": bot_ids.get(openid, ""),
            }
        )
        known.add(openid)
        added += 1
    return added


def sync_discovered_users(data, openids=None):
    """把发现的用户加入 settings；openids 指定时只添加这些（供勾选确认使用）"""
    users = data.setdefault("qq_user_openids", [])
    known = {str(u.get("openid", "")) for u in users}
    if openids is None:
        openids = _read_discovered("qq_user_openids.json", "user_openids")
    else:
        allowed = set(_read_discovered("qq_user_openids.json", "user_openids"))
        openids = [o for o in openids if str(o) in allowed]
    added = 0
    for openid in openids:
        openid = str(openid)
        if not openid or openid in known:
            continue
        users.append(
            {"openid": openid, "enabled": False, "remark": "自动发现，点击启用"}
        )
        known.add(openid)
        added += 1
    return added


# ---------------- 开机自启 ----------------
def startup_dir():
    return os.path.join(
        os.environ.get("APPDATA", ""),
        "Microsoft", "Windows", "Start Menu", "Programs", "Startup",
    )


def autostart_legacy_paths():
    return [
        os.path.join(startup_dir(), AUTOSTART_LEGACY_VBS_NAME),
        os.path.join(startup_dir(), AUTOSTART_LEGACY_LINK_NAME),
    ]


def get_autostart():
    import winreg

    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, AUTOSTART_RUN_KEY, 0, winreg.KEY_QUERY_VALUE) as key:
            value, _ = winreg.QueryValueEx(key, AUTOSTART_VALUE_NAME)
        if isinstance(value, str) and value.strip():
            return True
    except OSError:
        pass
    return any(os.path.exists(path) for path in autostart_legacy_paths())


def _remove_legacy_autostart_files():
    for path in autostart_legacy_paths():
        try:
            os.remove(path)
        except FileNotFoundError:
            pass


def set_autostart(enabled):
    """开启/关闭当前用户的 WRelay Run 项，并清理旧启动文件。"""
    import winreg

    if enabled:
        try:
            if COMPILED:
                command = [os.path.join(PROJECT_ROOT, "WRelay.exe"), AUTOSTART_FLAG]
            else:
                command = [
                    os.path.join(os.path.dirname(VENV_PYTHON), "pythonw.exe"),
                    os.path.join(BASE_DIR, "autostart.pyw"),
                ]
            with winreg.CreateKey(winreg.HKEY_CURRENT_USER, AUTOSTART_RUN_KEY) as key:
                winreg.SetValueEx(key, AUTOSTART_VALUE_NAME, 0, winreg.REG_SZ,
                                  subprocess.list2cmdline(command))
            _remove_legacy_autostart_files()
        except Exception as exc:
            _log("写入开机自启注册项失败: %s" % exc)
            return False
    else:
        try:
            try:
                with winreg.OpenKey(winreg.HKEY_CURRENT_USER, AUTOSTART_RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
                    winreg.DeleteValue(key, AUTOSTART_VALUE_NAME)
            except FileNotFoundError:
                pass
            _remove_legacy_autostart_files()
        except Exception as exc:
            _log("删除开机自启注册项失败: %s" % exc)
            return False
    ok = get_autostart() if enabled else not get_autostart()
    _log("开机自启 -> %s" % ("开启" if enabled else "关闭"))
    return ok


def _ensure_bot_running():
    st = bot_status()
    if st["running"]:
        _log("机器人已在运行 pid=%s" % st["pid"])
        return
    result = start_bot()
    _log("自动启动机器人结果: %s" % result)


def _watchdog_loop():
    """保持机器人进程与 QQ/Discord 网关连接；手动停止后不自动拉起。"""
    global _last_auto_start, _discord_unavailable_since, _qq_unavailable_since
    global _last_discord_restart_attempt, _discord_restart_count
    global _last_qq_restart_attempt, _qq_restart_count
    while True:
        time.sleep(WATCHDOG_INTERVAL)
        with _BOT_CONTROL_LOCK:
            if not _want_running:
                _discord_unavailable_since = None
                continue
            status = bot_status()
            if not status["running"]:
                _discord_unavailable_since = None
                _qq_unavailable_since = None
                if time.monotonic() - _last_auto_start < MIN_AUTO_RESTART_GAP:
                    continue
                _log("看门狗：检测到机器人已停止，自动重启")
                result = start_bot()
                if result.get("ok"):
                    _last_auto_start = time.monotonic()
                    _log("看门狗自动重启成功 pid=%s" % result.get("pid"))
                else:
                    _log("看门狗自动重启失败: %s" % result.get("msg"))
                continue

            health = _bot_health_cached()
            if not isinstance(health, dict):
                _qq_unavailable_since = None
                _discord_unavailable_since = None
                continue

            qq_connected = health.get("qq")
            if qq_connected is True:
                _qq_unavailable_since = None
                _qq_restart_count = 0
                _last_qq_restart_attempt = 0.0
            elif qq_connected is False:
                now = time.monotonic()
                if _qq_unavailable_since is None:
                    _qq_unavailable_since = now
                elif now - _qq_unavailable_since >= QQ_UNAVAILABLE_GRACE:
                    cooldown = min(
                        QQ_RESTART_BASE_GAP * (2 ** min(_qq_restart_count, 4)),
                        QQ_RESTART_MAX_GAP,
                    )
                    if now - _last_qq_restart_attempt >= cooldown:
                        _log(
                            "看门狗：QQ 连续不可用超过 %d 秒，重启机器人以恢复连接"
                            % QQ_UNAVAILABLE_GRACE
                        )
                        result = restart_bot()
                        _last_qq_restart_attempt = time.monotonic()
                        _qq_unavailable_since = None
                        if result.get("ok"):
                            _qq_restart_count = min(_qq_restart_count + 1, 4)
                            _log("看门狗：QQ 自动恢复重启已启动 pid=%s" % result.get("pid"))
                        else:
                            _log("看门狗：QQ 自动恢复重启失败: %s" % result.get("msg"))
                        continue
            else:
                _qq_unavailable_since = None

            discord_config = _read_discord_bots()
            if discord_config is None or not any(isinstance(bot, dict) and bot.get("enabled", True) and discord_ready(bot) for bot in discord_config[0]):
                _discord_unavailable_since = None
                continue
            discord_connected = health.get("discord") if isinstance(health, dict) else None
            if discord_connected is not True and discord_connected is not False:
                # 健康接口暂不可用或状态未知时不据此重启。
                _discord_unavailable_since = None
                continue
            if discord_connected:
                _discord_unavailable_since = None
                _discord_restart_count = 0
                _last_discord_restart_attempt = 0.0
                continue

            now = time.monotonic()
            if _discord_unavailable_since is None:
                _discord_unavailable_since = now
                continue
            if now - _discord_unavailable_since < DISCORD_UNAVAILABLE_GRACE:
                continue

            cooldown = min(
                DISCORD_RESTART_BASE_GAP * (2 ** min(_discord_restart_count, 4)),
                DISCORD_RESTART_MAX_GAP,
            )
            if now - _last_discord_restart_attempt < cooldown:
                continue

            _log(
                "看门狗：Discord 连续不可用超过 %d 秒，重启机器人以恢复连接"
                % DISCORD_UNAVAILABLE_GRACE
            )
            result = restart_bot()
            _last_discord_restart_attempt = time.monotonic()
            _discord_unavailable_since = None
            if result.get("ok"):
                _discord_restart_count = min(_discord_restart_count + 1, 4)
                _log("看门狗：Discord 自动恢复重启已启动 pid=%s" % result.get("pid"))
            else:
                _log("看门狗：Discord 自动恢复重启失败: %s" % result.get("msg"))
            continue


# ---------------- 转发统计 / 日志级别（机器人侧写入，面板只读） ----------------
def read_stats(bot_id=None):
    try:
        with open(STATS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict):
            from plugins.bot_profiles import CURRENT
            owner = CURRENT.get() if bot_id is None else str(bot_id or "")
            return data.get("bot_stats", {}).get(owner, {}) if owner else data
    except Exception:
        pass
    return {}


def current_log_level():
    try:
        with open(RUNTIME_LEVEL_FILE, "r", encoding="utf-8") as f:
            return json.load(f).get("level", "")
    except Exception:
        return ""


# ---------------- bot HTTP 转发（面板 -> bot 18082） ----------------
# bot 的 NoneBot FastAPI 运行在 127.0.0.1:18082，补发相关查询/操作
# （待补发数量、手动补发、清除待补发）由 bot 进程完成，面板只做转发。
BOT_API_BASE = "http://127.0.0.1:%d" % BOT_PORT


def bot_api_get(path, timeout=10.0, bot_id=None):
    """GET bot HTTP 端点，返回 dict；bot 不可用时返回 None"""
    import urllib.request
    from plugins.bot_profiles import CURRENT
    owner = CURRENT.get() if bot_id is None else str(bot_id or "")
    if owner and "bot_id=" not in path:
        from urllib.parse import quote
        path += ("&" if "?" in path else "?") + "bot_id=" + quote(owner, safe="")
    try:
        req = urllib.request.Request(
            BOT_API_BASE + path,
            headers={"X-WRelay-Token": PANEL_TOKEN},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def bot_api_post(path, timeout=30.0, bot_id=None):
    from plugins.bot_profiles import CURRENT
    owner = CURRENT.get() if bot_id is None else str(bot_id or "")
    if owner and "bot_id=" not in path:
        from urllib.parse import quote
        path += ("&" if "?" in path else "?") + "bot_id=" + quote(owner, safe="")
    """POST bot HTTP 端点（无请求体），返回 dict；bot 不可用时返回 None"""
    import urllib.request
    try:
        req = urllib.request.Request(
            BOT_API_BASE + path,
            data=b"",
            method="POST",
            headers={"X-WRelay-Token": PANEL_TOKEN},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


# 健康检查缓存按账号隔离：待重试数量随当前工作区变化；多个页面并行轮询时，
# 每个账号 3 秒内最多请求一次 bot 的 /api/health，避免多个 WebView 放大请求。
_health_cache_lock = threading.Lock()
_health_cache = {}
HEALTH_CACHE_TTL = 3.0


def _bot_health_cached(bot_id=None):
    """按账号缓存健康状态，避免各账号共享待重试数量。"""
    from plugins.bot_profiles import CURRENT
    owner = CURRENT.get() if bot_id is None else str(bot_id or "")
    now = time.time()
    with _health_cache_lock:
        cached = _health_cache.get(owner)
        if cached and now - cached["ts"] < HEALTH_CACHE_TTL:
            return cached["value"]
        value = bot_api_get("/api/health", timeout=2.0, bot_id=owner)
        _health_cache[owner] = {"ts": now, "value": value}
        return value


# ---------------- 桌面进程内管理路由 ----------------
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response

app = FastAPI()


def _ensure_bot_profiles():
    from plugins import bot_profiles, personal_qq_config
    parsed = _read_qq_bots()
    official = [item["appid"] for item in _public_qq_bots(parsed[0])] if parsed else []
    owners = official + ["personal:" + item["uin"] for item in personal_qq_config.load_config()["connections"]]
    return bot_profiles.migrate(SETTINGS_FILE, owners)


@app.middleware("http")
async def bot_profile_context(request: Request, call_next):
    from plugins import bot_profiles
    owner = request.query_params.get("bot_id", "")
    if owner:
        try:
            bot_profiles.filename(owner)
        except ValueError as exc:
            return JSONResponse({"ok": False, "msg": str(exc)}, status_code=400)
    with bot_profiles.scope(owner):
        return await call_next(request)


@app.middleware("http")
async def origin_guard(request: Request, call_next):
    path = request.url.path
    if path == "/api/auth/bootstrap":
        # Only the desktop WebView can reach this in-process route.
        pass
    elif path.startswith("/api/"):
        if request.headers.get("x-wrelay-token") != PANEL_TOKEN:
            return JSONResponse({"ok": False, "msg": "未授权"}, status_code=401)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/api/auth/bootstrap")
def api_auth_bootstrap():
    return {"ok": True, "token": PANEL_TOKEN}


def _application_version():
    """从项目元数据读取版本，避免桌面设置页与安装包代码各维护一份。"""
    metadata_file = os.path.join(PROJECT_ROOT, "pyproject.toml")
    try:
        with open(metadata_file, "r", encoding="utf-8") as source:
            match = re.search(r'(?m)^version\s*=\s*["\']([^"\']+)["\']', source.read())
        return match.group(1) if match else "未知"
    except OSError:
        return "未知"


def _version_key(value):
    match = re.match(r"^[vV]?(\d+(?:\.\d+)*)(?:[-+][0-9A-Za-z.-]+)?$", str(value or "").strip())
    if not match:
        return None
    try:
        parts = [int(part) for part in match.group(1).split(".")]
        while len(parts) > 1 and parts[-1] == 0:
            parts.pop()
        return tuple(parts)
    except ValueError:
        return None


def _latest_release_from_page(current_version, include_assets=False):
    """REST API 被限流时，从 GitHub 最新稳定发行页读取版本和安装包链接。"""
    from html.parser import HTMLParser
    from urllib.parse import quote, unquote, urlparse
    import urllib.request

    repository = "EraserOVO/WRelay"
    request = urllib.request.Request(
        "https://github.com/%s/releases/latest" % repository,
        headers={
            "Accept": "text/html,application/xhtml+xml",
            "User-Agent": "WRelay-Desktop/" + str(current_version),
        },
    )
    with urllib.request.urlopen(request, timeout=12) as response:
        latest_url = urlparse(response.geturl())
    match = re.fullmatch(r"/EraserOVO/WRelay/releases/tag/([^/]+)", latest_url.path)
    if latest_url.scheme != "https" or latest_url.hostname != "github.com" or not match:
        raise ValueError("GitHub 未返回有效的最新稳定发行版地址")

    tag = unquote(match.group(1))
    release = {
        "tag_name": tag,
        "html_url": "https://github.com/%s/releases/tag/%s" % (repository, quote(tag, safe="")),
        "assets": [],
    }
    if not include_assets:
        return release

    class ReleaseAssetParser(HTMLParser):
        def __init__(self):
            super().__init__()
            self.assets = []
            self.seen = set()

        def handle_starttag(self, tag_name, attrs):
            if tag_name != "a":
                return
            href = dict(attrs).get("href", "")
            asset_url = urlparse(href)
            if asset_url.netloc and asset_url.netloc.lower() != "github.com":
                return
            path = unquote(asset_url.path)
            prefix = "/%s/releases/download/%s/" % (repository, tag)
            if not path.startswith(prefix):
                return
            name = path[len(prefix):]
            if not name or "/" in name or not name.lower().endswith(".exe") or name in self.seen:
                return
            self.seen.add(name)
            self.assets.append({
                "name": name,
                "browser_download_url": "https://github.com" + asset_url.path,
                "size": 0,
            })

    assets_request = urllib.request.Request(
        "https://github.com/%s/releases/expanded_assets/%s" % (repository, quote(tag, safe="")),
        headers={
            "Accept": "text/html,application/xhtml+xml",
            "User-Agent": "WRelay-Desktop/" + str(current_version),
        },
    )
    with urllib.request.urlopen(assets_request, timeout=12) as response:
        asset_page = response.read().decode("utf-8", "replace")
    parser = ReleaseAssetParser()
    parser.feed(asset_page)
    release["assets"] = parser.assets
    return release


def _fetch_latest_release(current_version, include_assets=False):
    """优先使用 GitHub API；命中未授权请求限流时改读 Release 页面。"""
    import urllib.error
    import urllib.request

    request = urllib.request.Request(
        "https://api.github.com/repos/EraserOVO/WRelay/releases/latest",
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "WRelay-Desktop/" + str(current_version),
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            release = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code not in (403, 429):
            raise
        return _latest_release_from_page(current_version, include_assets=include_assets)
    if not isinstance(release, dict) or not str(release.get("tag_name") or "").strip():
        raise ValueError("GitHub 返回的发布信息缺少版本号")
    return release


@app.get("/api/app/info")
def api_app_info():
    return {
        "name": "WRelay",
        "version": _application_version(),
        "release_url": "https://github.com/EraserOVO/WRelay/releases/latest",
    }


@app.get("/api/app/update-check")
def api_app_update_check():
    """只读查询 GitHub 最新稳定发行版；REST API 限流时读取发布页。"""
    import urllib.error

    current_version = _application_version()
    try:
        release = _fetch_latest_release(current_version, include_assets=True)
        latest_version = str(release.get("tag_name") or "").strip()
        current_key = _version_key(current_version)
        latest_key = _version_key(latest_version)
        if not latest_version or current_key is None or latest_key is None:
            return {"ok": False, "msg": "发布版本号格式无法识别，请前往项目发布页查看。"}
        update_available = latest_key > current_key
        if not update_available:
            _cleanup_installed_update_cache(current_key)
        downloadable = bool(_pick_installer_asset(release))
        release_url = str(release.get("html_url") or "")
        if not release_url.startswith("https://github.com/EraserOVO/WRelay/releases/"):
            release_url = "https://github.com/EraserOVO/WRelay/releases/latest"
        return {
            "ok": True,
            "current_version": current_version,
            "latest_version": latest_version.lstrip("vV"),
            "update_available": update_available,
            "downloadable": downloadable,
            "release_url": release_url,
            "published_at": release.get("published_at"),
        }
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            message = "项目还没有公开的稳定发行版。"
        else:
            message = "GitHub 返回 HTTP %d，请稍后重试。" % exc.code
        return {"ok": False, "msg": message}
    except (urllib.error.URLError, TimeoutError, OSError):
        return {"ok": False, "msg": "连接 GitHub 失败，请检查网络后重试。"}
    except (ValueError, TypeError):
        return {"ok": False, "msg": "无法读取 GitHub 发布信息，请稍后重试。"}


# ---------------- 更新下载与安装 ----------------
# 自动轮询只下载并校验安装包；安装仍由用户点击后启动安装向导。
UPDATE_STATE_LOCK = threading.Lock()
UPDATE_START_LOCK = threading.Lock()
UPDATE_DOWNLOAD_DIR = os.path.join(DATA_DIR, "updates")
UPDATE_STATE = {
    "running": False,
    "stage": "",
    "percent": 0,
    "error": "",
    "version": "",
    "installer": "",
    "installer_path": "",
}
UPDATE_ALLOWED_HOSTS = ("github.com", "objects.githubusercontent.com",
                        "release-assets.githubusercontent.com")
UPDATE_MAX_BYTES = 400 * 1024 * 1024


def _update_state_snapshot():
    with UPDATE_STATE_LOCK:
        return dict(UPDATE_STATE)


def _set_update_state(**changes):
    with UPDATE_STATE_LOCK:
        UPDATE_STATE.update(changes)


def _cached_installer_path(version):
    safe_version = re.sub(r"[^0-9A-Za-z.-]+", "-", str(version or "")).strip(".-")
    if not safe_version:
        return ""
    return os.path.join(UPDATE_DOWNLOAD_DIR, "WRelay-Setup-%s.exe" % safe_version)


def _cleanup_installed_update_cache(current_key):
    """新版本已安装后清除不再需要的旧安装包，避免缓存长期占用空间。"""
    try:
        filenames = os.listdir(UPDATE_DOWNLOAD_DIR)
    except OSError:
        return
    for filename in filenames:
        prefix = "WRelay-Setup-"
        if not filename.startswith(prefix) or not filename.lower().endswith(".exe"):
            continue
        version = filename[len(prefix):-4]
        cached_key = _version_key(version)
        if cached_key is not None and cached_key <= current_key:
            try:
                os.remove(os.path.join(UPDATE_DOWNLOAD_DIR, filename))
            except OSError:
                pass


def _pick_installer_asset(release):
    """从发行版资产中选出 Windows 安装包（优先 WRelay-Setup 正式包）。"""
    assets = release.get("assets")
    if not isinstance(assets, list):
        return None
    candidates = []
    for asset in assets:
        if not isinstance(asset, dict):
            continue
        name = str(asset.get("name") or "")
        url = str(asset.get("browser_download_url") or "")
        if not name.lower().endswith(".exe") or not url:
            continue
        if "setup" not in name.lower():
            continue
        candidates.append((name, url, int(asset.get("size") or 0)))
    if not candidates:
        return None
    # 测试版包名含 Test，正式包优先
    candidates.sort(key=lambda item: ("test" in item[0].lower(), item[0]))
    return candidates[0]


def _download_installer(url, destination):
    """下载安装包并回报进度；返回 (成功, 错误信息)。"""
    import urllib.request
    from urllib.parse import urlsplit

    parts = urlsplit(url)
    if parts.scheme != "https" or (parts.hostname or "").lower() not in UPDATE_ALLOWED_HOSTS:
        return False, "unsafe_url"

    request = urllib.request.Request(
        url, headers={"User-Agent": "WRelay-Desktop/" + _application_version()}
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            final_url = urlsplit(response.geturl())
            if final_url.scheme != "https" or (final_url.hostname or "").lower() not in UPDATE_ALLOWED_HOSTS:
                return False, "unsafe_url"
            total = int(response.headers.get("content-length") or 0)
            if total > UPDATE_MAX_BYTES:
                return False, "package_too_large"
            downloaded = 0
            with open(destination, "wb") as target:
                while True:
                    chunk = response.read(64 * 1024)
                    if not chunk:
                        break
                    target.write(chunk)
                    downloaded += len(chunk)
                    if downloaded > UPDATE_MAX_BYTES:
                        return False, "package_too_large"
                    if total > 0:
                        _set_update_state(percent=min(95, downloaded * 95 // total))
    except Exception as exc:
        _log("更新安装包下载失败: %s" % exc)
        return False, "download_failed"

    if downloaded <= 0:
        return False, "empty_package"
    return True, ""


def _verify_installer(path):
    """校验安装程序确实是 Windows 可执行文件（MZ 头）。"""
    try:
        with open(path, "rb") as source:
            return source.read(2) == b"MZ"
    except OSError:
        return False


def _run_update_download(version, url, name):
    """后台线程：将安装包下载到 data/updates 并校验，不启动安装程序。"""
    installer_path = _cached_installer_path(version)
    partial_path = installer_path + ".part" if installer_path else ""
    try:
        _set_update_state(stage="downloading", percent=0, error="")
        if not installer_path:
            raise ValueError("unknown_version")
        os.makedirs(UPDATE_DOWNLOAD_DIR, exist_ok=True)
        try:
            os.remove(partial_path)
        except FileNotFoundError:
            pass
        ok, error = _download_installer(url, partial_path)
        if not ok:
            _set_update_state(running=False, stage="failed", error=error, percent=0)
            return

        _set_update_state(stage="verifying", percent=97)
        if not _verify_installer(partial_path):
            _set_update_state(running=False, stage="failed", percent=0,
                              error="installer_verification_failed")
            return

        os.replace(partial_path, installer_path)
        # 只保留刚校验通过的版本，避免长期轮询积累多份大型安装包。
        for filename in os.listdir(UPDATE_DOWNLOAD_DIR):
            candidate = os.path.join(UPDATE_DOWNLOAD_DIR, filename)
            if candidate != installer_path and filename.startswith("WRelay-Setup-") and filename.lower().endswith(".exe"):
                try:
                    os.remove(candidate)
                except OSError:
                    pass
        _log("更新安装包已下载并校验: %s" % version)
        _set_update_state(running=False, stage="downloaded", percent=100,
                          error="", version=version, installer=name,
                          installer_path=installer_path)
    except Exception as exc:
        _log("保存更新安装包失败: %s" % exc)
        _set_update_state(running=False, stage="failed", percent=0, error="download_failed")
    finally:
        if partial_path and os.path.exists(partial_path):
            try:
                os.remove(partial_path)
            except OSError:
                pass


def _run_update_install(version, installer_path):
    """后台线程：启动已下载并校验过的安装程序。"""
    try:
        if not _verify_installer(installer_path):
            _set_update_state(running=False, stage="failed", percent=0,
                              error="installer_verification_failed")
            return
        _set_update_state(stage="launching", percent=99, error="")
        subprocess.Popen(
            [installer_path],
            close_fds=True,
            creationflags=getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0),
        )
        _log("更新安装程序已启动: %s" % version)
        _set_update_state(running=False, stage="done", percent=100, error="")
    except Exception as exc:
        _log("启动更新安装程序失败: %s" % exc)
        _set_update_state(running=False, stage="failed", percent=0, error="installer_launch_failed")


@app.post("/api/app/update-download")
def api_app_update_download():
    """下载并校验 GitHub 最新稳定版安装包，但不启动安装程序。"""
    with UPDATE_START_LOCK:
        state = _update_state_snapshot()
        if state["running"]:
            return {"ok": True, "running": True, "version": state.get("version", "")}

        current_version = _application_version()
        try:
            release = _fetch_latest_release(current_version, include_assets=True)
        except Exception:
            return {"ok": False, "code": "release_lookup_failed"}

        latest_tag = str(release.get("tag_name") or "").strip()
        latest = latest_tag.lstrip("vV")
        current_key = _version_key(current_version)
        latest_key = _version_key(latest_tag)
        if current_key is None or latest_key is None:
            return {"ok": False, "code": "unknown_version"}
        if latest_key <= current_key:
            return {"ok": True, "update_available": False,
                    "current_version": current_version, "version": latest}

        asset = _pick_installer_asset(release)
        if not asset:
            return {"ok": False, "code": "no_downloadable_package", "version": latest}
        name, url, _size = asset
        installer_path = _cached_installer_path(latest)
        if installer_path and _verify_installer(installer_path):
            _set_update_state(running=False, stage="downloaded", percent=100,
                              error="", version=latest, installer=name,
                              installer_path=installer_path)
            return {"ok": True, "update_available": True, "downloaded": True,
                    "version": latest, "installer": name}

        _set_update_state(running=True, stage="preparing", percent=0, error="",
                          version=latest, installer=name, installer_path=installer_path)
        threading.Thread(
            target=_run_update_download, args=(latest, url, name), daemon=True
        ).start()
        return {"ok": True, "update_available": True, "download_started": True,
                "version": latest, "installer": name}


@app.post("/api/app/update-install")
def api_app_update_install():
    """启动已下载并校验的安装程序；安装向导仍由用户确认。"""
    with UPDATE_START_LOCK:
        state = _update_state_snapshot()
        if state["running"]:
            return {"ok": False, "code": "update_in_progress"}
        version = str(state.get("version") or "")
        installer_path = _cached_installer_path(version)
        if not installer_path or not _verify_installer(installer_path):
            return {"ok": False, "code": "download_not_ready"}
        _set_update_state(running=True, stage="launching", percent=99, error="",
                          installer_path=installer_path)
        threading.Thread(
            target=_run_update_install, args=(version, installer_path), daemon=True
        ).start()
    return {"ok": True, "version": version}


@app.get("/api/app/update-progress")
def api_app_update_progress():
    state = _update_state_snapshot()
    version = str(state.get("version") or "")
    installer_path = _cached_installer_path(version)
    state["downloaded"] = bool(installer_path and _verify_installer(installer_path))
    state.pop("installer_path", None)
    state["ok"] = True
    return state


@app.get("/api/status")
def api_status(bot_id: str = ""):
    from plugins import bot_profiles
    owner = bot_id or bot_profiles.CURRENT.get()
    st = bot_status()
    health = None
    if st["running"]:
        # bot 进程活着不代表网关连上；询问 bot 自身连接状态（带 3 秒缓存，防多页面轮询放大）
        health = _bot_health_cached(owner)
    with bot_profiles.scope(owner):
        settings = load_settings()
    scheduled_config = settings.get("scheduled_message", {})

    def execution_statuses(messages):
        if not isinstance(messages, list):
            return []
        return [
            {
                "id": str(message.get("id") or "message-%d" % (index + 1)),
                "execution_status": message.get("execution_status")
                if message.get("execution_status") in ("sent", "missed") else "",
            }
            for index, message in enumerate(messages)
            if isinstance(message, dict) and message.get("schedule_type") == "once"
        ]

    if isinstance(scheduled_config, dict):
        groups = scheduled_config.get("message_groups")
        if isinstance(groups, list) and groups:
            scheduled_message_status = {
                "message_groups": [
                    {
                        "id": str(group.get("id") or "scheduled-group-%d" % (index + 1)),
                        "messages": execution_statuses(group.get("messages")),
                    }
                    for index, group in enumerate(groups)
                    if isinstance(group, dict)
                ],
            }
        else:
            scheduled_message_status = {"messages": execution_statuses(scheduled_config.get("messages"))}
    else:
        scheduled_message_status = {"messages": []}
    return {
        "running": st["running"],
        "pid": st["pid"],
        "managed": st["managed"],
        "health": health,
        "autostart": get_autostart(),
        "log": log_tail(BOT_LOG),
        "stats": read_stats(owner),
        "level": current_log_level(),
        # 补发相关：前端轮询发现 backfill_seq 变化时立即刷新待补发数量
        "backfill_seq": _backfill_seq,
        "backfill_enabled": settings.get("backfill_enabled", True),
        "backfill_limit": settings.get("backfill_limit", 10),
        # 仅轮询一次性消息的执行状态，不在状态响应中重复传递定时消息配置。
        "scheduled_message_status": scheduled_message_status,
    }


@app.get("/api/message-trace")
def api_message_trace(limit: int = 50, bot_id: str = ""):
    """代理 bot 的近期投递追踪接口；bot 不可用时返回可展示的空状态。"""
    try:
        limit = max(1, min(int(limit), 200))
    except (TypeError, ValueError):
        limit = 50
    data = bot_api_get("/api/message-trace?limit=%d" % limit, timeout=2.0, bot_id=bot_id)
    if not isinstance(data, dict):
        return {"ok": False, "msg": "机器人未运行", "entries": []}
    return data


def _settings_payload():
    """load_settings() + 注入 X 转发组归一化结果（复用 bot 侧默认组兼容
    逻辑，仅内存不写盘）：旧配置缺省时前端也能拿到默认 X 转发组用于渲染，
    避免前端另写一套默认逻辑。"""
    data, revision = _load_settings_snapshot()
    if data.get("_profile_bot"):
        data["_revision"] = revision
        return data
    try:
        data["x_forwarding_groups"] = get_x_forwarding_groups()
    except Exception:
        pass
    try:
        data["bilibili_forwarding_groups"] = get_bilibili_forwarding_groups()
    except Exception:
        pass
    try:
        data["youtube_forwarding_groups"] = get_youtube_forwarding_groups()
    except Exception:
        pass
    data["_revision"] = revision
    return data


@app.get("/api/settings")
def api_settings(bot_id: str = ""):
    from plugins import bot_profiles
    try:
        if bot_id:
            _ensure_bot_profiles()
        with bot_profiles.scope(bot_id):
            return _settings_payload()
    except (OSError, ValueError, TypeError) as exc:
        return JSONResponse({"ok": False, "msg": "该账号配置无法读取：" + str(exc)}, status_code=400)


@app.get("/api/settings/default")
def api_settings_default():
    return get_default_settings()


@app.get("/api/backup/export")
def api_backup_export(include_runtime_state: bool = False):
    try:
        payload = create_backup_archive(include_runtime_state)
    except ValueError as exc:
        return JSONResponse({"ok": False, "msg": str(exc)}, status_code=413)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    return Response(
        content=payload,
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="wrelay-backup-%s.zip"' % stamp},
    )


def _restore_backup_payload(payload, include_runtime_state, confirm_runtime_state):
    try:
        if include_runtime_state:
            with _BOT_CONTROL_LOCK:
                if bot_status()["running"]:
                    return JSONResponse(
                        {
                            "ok": False,
                            "msg": "请先停止机器人，再恢复游标和重试队列",
                        },
                        status_code=409,
                    )
                result = restore_backup_archive(
                    payload, include_runtime_state, confirm_runtime_state,
                )
        else:
            result = restore_backup_archive(
                payload, include_runtime_state, confirm_runtime_state,
            )
    except ValueError as exc:
        return JSONResponse({"ok": False, "msg": localize_user_error(exc)}, status_code=400)
    except RestoreRollbackError as exc:
        _log("恢复备份失败且自动回滚不完整: %s" % exc)
        return JSONResponse(
            {
                "ok": False,
                "msg": "恢复失败，自动回滚不完整。恢复前备份保存在：%s"
                % exc.rollback_path,
            },
            status_code=500,
        )
    except Exception as exc:
        _log("恢复备份失败: %s" % exc)
        return JSONResponse(
            {"ok": False, "msg": "恢复失败，当前文件已恢复到操作前状态"},
            status_code=500,
        )
    _log("已恢复备份：%s；回退备份：%s" % (", ".join(result["restored"]), result["rollback"]))
    return {"ok": True, "restored": result["restored"], "msg": "恢复完成，已自动创建恢复前备份"}


@app.post("/api/backup/restore")
async def api_backup_restore(request: Request, include_runtime_state: bool = False, confirm_runtime_state: bool = False):
    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            if int(content_length) > BACKUP_MAX_BYTES:
                return JSONResponse(
                    {"ok": False, "msg": f"备份文件为空或超过 {BACKUP_MAX_MB} MB 限制"},
                    status_code=413,
                )
        except ValueError:
            return JSONResponse(
                {"ok": False, "msg": "上传请求大小无效"}, status_code=400
            )

    payload = bytearray()
    try:
        async for chunk in request.stream():
            if len(payload) + len(chunk) > BACKUP_MAX_BYTES:
                return JSONResponse(
                    {"ok": False, "msg": f"备份文件为空或超过 {BACKUP_MAX_MB} MB 限制"},
                    status_code=413,
                )
            payload.extend(chunk)
    except Exception as exc:
        _log("读取备份上传失败: %s" % exc)
        return JSONResponse(
            {"ok": False, "msg": "读取备份上传失败"}, status_code=400
        )

    return await run_in_thread_to_completion(
        _restore_backup_payload,
        bytes(payload),
        include_runtime_state,
        confirm_runtime_state,
    )


def _save_settings_payload(data):
    expected_revision = data.pop("_revision", None)
    if not isinstance(expected_revision, str):
        return JSONResponse(
            {"ok": False, "msg": "缺少配置版本，请刷新页面后重试"},
            status_code=409,
        )
    if expected_revision != _settings_revision():
        return JSONResponse(
            {
                "ok": False,
                "conflict": True,
                "msg": "配置已被其他页面或操作修改，请刷新后重试",
                "settings": _settings_payload(),
            },
            status_code=409,
        )
    err = _validate_settings(data)
    if err:
        # 校验失败绝不落盘，磁盘上的现有配置原样保留
        return JSONResponse(
            {"ok": False, "msg": "配置校验失败: " + err}, status_code=400
        )
    try:
        from plugins.scheduled_message_media import (
            migrate_legacy_scheduled_attachments,
            prune_unreferenced_attachments,
            validate_attachment_descriptor,
        )
        scheduled = data.get("scheduled_message")
        migrate_legacy_scheduled_attachments(scheduled)
        err = _validate_settings(data)
        if err:
            return JSONResponse(
                {"ok": False, "msg": "配置校验失败: " + err}, status_code=400
            )
        if isinstance(scheduled, dict):
            groups = scheduled.get("message_groups")
            if isinstance(groups, list) and groups:
                media_messages = []
                for group in groups:
                    if isinstance(group, dict) and isinstance(group.get("messages"), list):
                        media_messages.extend(group["messages"])
            else:
                media_messages = list(scheduled.get("messages") or []) if isinstance(scheduled.get("messages"), list) else []
            for message in media_messages:
                if isinstance(message, dict) and message.get("attachment_id"):
                    validate_attachment_descriptor(message)
    except (OSError, ValueError) as exc:
        return JSONResponse(
            {"ok": False, "msg": "定时消息附件校验失败: " + str(exc)}, status_code=400
        )
    try:
        save_settings(data, expected_revision=expected_revision)
    except ConcurrentWriteError:
        return JSONResponse(
            {
                "ok": False,
                "conflict": True,
                "msg": "配置已被其他页面或进程修改，请刷新后重试",
                "settings": _settings_payload(),
            },
            status_code=409,
        )
    except ValueError as exc:
        return JSONResponse({"ok": False, "msg": str(exc)}, status_code=400)
    try:
        prune_unreferenced_attachments(data.get("scheduled_message"))
    except OSError as exc:
        _log("清理未引用的定时消息附件失败: %s" % exc)
    return {"ok": True, "settings": _settings_payload()}


@app.post("/api/settings/save")
async def api_settings_save(request: Request):
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if not isinstance(data, dict):
        return JSONResponse({"ok": False, "msg": "配置必须是对象"}, status_code=400)
    return await run_in_thread_to_completion(_save_settings_payload, data)


def _set_backfill_toggle(body):
    enabled = body.get("backfill_enabled") if isinstance(body, dict) else None
    if not isinstance(enabled, bool):
        return JSONResponse(
            {"ok": False, "msg": "backfill_enabled 必须是布尔值"}, status_code=400
        )
    data, revision = _load_settings_snapshot()
    if data.get("backfill_enabled") == enabled:
        return {
            "ok": True,
            "changed": False,
            "backfill_enabled": enabled,
        }
    data["backfill_enabled"] = enabled
    err = _validate_settings(data)
    if err:
        # 合并结果意外非法（如磁盘现有配置结构已坏）：拒绝落盘
        return JSONResponse(
            {"ok": False, "msg": "配置校验失败: " + err}, status_code=400
        )
    try:
        save_settings(data, expected_revision=revision)
    except ConcurrentWriteError:
        return JSONResponse(
            {"ok": False, "conflict": True, "msg": "配置已被其他进程修改，请刷新后重试"},
            status_code=409,
        )
    return {"ok": True, "changed": True, "backfill_enabled": enabled}


@app.post("/api/settings/backfill-toggle")
async def api_settings_backfill_toggle(request: Request):
    """通过线程池完成补发开关字段级事务，避免阻塞面板事件循环。"""
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    return await run_in_thread_to_completion(_set_backfill_toggle, body)


def _update_scheduled_message(body):
    if not isinstance(body, dict):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)

    allowed = {
        "enabled", "content", "interval", "target_groups",
        "schedule_mode", "every_days", "every_weeks", "every_months",
        "weekdays", "send_time", "anchor_date", "messages", "message_groups",
    }
    if not any(key in body for key in allowed):
        return JSONResponse(
            {"ok": False, "msg": "至少提供一个定时消息字段"},
            status_code=400,
        )

    if "enabled" in body and not isinstance(body["enabled"], bool):
        return JSONResponse({"ok": False, "msg": "enabled 必须是布尔值"}, status_code=400)
    data, revision = _load_settings_snapshot()
    scheduled = data.get("scheduled_message")
    if not isinstance(scheduled, dict):
        scheduled = {
            "enabled": False,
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
        }
    else:
        scheduled = dict(scheduled)
    expected_revision = body.get("_revision")
    if expected_revision is not None and expected_revision != revision:
        return JSONResponse(
            {"ok": False, "conflict": True, "msg": "配置已被其他进程修改，请刷新后重试"},
            status_code=409,
        )
    for key in allowed:
        if key in body:
            scheduled[key] = body[key]
    if "enabled" in body:
        scheduled["command_paused"] = not body["enabled"]
    _sync_legacy_scheduled_message(scheduled, body)
    data["scheduled_message"] = scheduled

    err = _validate_settings(data)
    if err:
        return JSONResponse(
            {"ok": False, "msg": "配置校验失败: " + err}, status_code=400
        )
    try:
        from plugins.scheduled_message_media import validate_attachment_descriptor
        groups = scheduled.get("message_groups")
        if isinstance(groups, list) and groups:
            media_messages = []
            for group in groups:
                if isinstance(group, dict) and isinstance(group.get("messages"), list):
                    media_messages.extend(group["messages"])
        else:
            media_messages = list(scheduled.get("messages") or []) if isinstance(scheduled.get("messages"), list) else []
        for message in media_messages:
            if isinstance(message, dict) and message.get("attachment_id"):
                validate_attachment_descriptor(message)
    except (OSError, ValueError) as exc:
        return JSONResponse(
            {"ok": False, "msg": "定时消息附件校验失败: " + str(exc)}, status_code=400
        )
    try:
        saved_revision = save_settings(data, expected_revision=revision)
    except ConcurrentWriteError:
        return JSONResponse(
            {"ok": False, "conflict": True, "msg": "配置已被其他进程修改，请刷新后重试"},
            status_code=409,
        )
    try:
        from plugins.scheduled_message_media import prune_unreferenced_attachments
        prune_unreferenced_attachments(scheduled)
    except OSError as exc:
        _log("清理未引用的定时消息附件失败: %s" % exc)
    return {"ok": True, "scheduled_message": scheduled, "_revision": saved_revision}


@app.post("/api/settings/scheduled-message")
async def api_settings_scheduled_message(request: Request):
    """在线程池完成定时消息字段级事务，避免阻塞面板事件循环。"""
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if not isinstance(body, dict):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    return await run_in_thread_to_completion(_update_scheduled_message, body)


def _sync_discovered_settings(body):
    kind = body.get("kind", "all") if isinstance(body, dict) else "all"
    openids = body.get("openids") if isinstance(body, dict) else None
    if kind not in ("all", "groups", "users"):
        return JSONResponse({"ok": False, "msg": "无效的同步类型"}, status_code=400)
    if openids is not None and (
        not isinstance(openids, list)
        or any(not isinstance(openid, str) for openid in openids)
    ):
        return JSONResponse({"ok": False, "msg": "openids 必须是字符串列表"}, status_code=400)

    data, revision = _load_settings_snapshot()
    added = 0
    if kind in ("all", "groups"):
        added += sync_discovered_groups(data, openids)
    if kind in ("all", "users"):
        added += sync_discovered_users(data, openids)
    if added:
        try:
            save_settings(data, expected_revision=revision)
        except ConcurrentWriteError:
            return JSONResponse(
                {"ok": False, "conflict": True, "msg": "配置已被其他进程修改，请刷新后重试"},
                status_code=409,
            )
    return {"ok": True, "added": added, "settings": load_settings()}


@app.post("/api/settings/sync")
async def api_settings_sync(request: Request):
    """在线程池完成自动发现同步事务，避免阻塞面板事件循环。"""
    try:
        raw_body = await request.body()
        body = {} if not raw_body else json.loads(raw_body)
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if not isinstance(body, dict):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    try:
        return await run_in_thread_to_completion(_sync_discovered_settings, body)
    except DiscoveredStoreError as exc:
        _log("自动发现同步读取失败: {}".format(exc))
        return JSONResponse(
            {"ok": False, "msg": "自动发现记录读取失败或格式无效，请修复后重试"},
            status_code=500,
        )


@app.post("/api/settings/sync/preview")
def api_settings_sync_preview():
    """返回待添加的新群/新用户列表（只读，不写入 settings.json）

    供前端弹窗确认后再调用 /api/settings/sync 执行。"""
    data = load_settings()
    known_groups = {str(g.get("openid", "")) for g in data.get("qq_group_openids", [])}
    known_users = {str(u.get("openid", "")) for u in data.get("qq_user_openids", [])}
    try:
        groups = [
            o for o in _read_discovered("qq_group_openids.json", "group_openids")
            if o and o not in known_groups
        ]
        _read_discovered_group_bot_ids()
        users = [
            o for o in _read_discovered("qq_user_openids.json", "user_openids")
            if o and o not in known_users
        ]
    except DiscoveredStoreError as exc:
        _log("自动发现预览读取失败: {}".format(exc))
        return JSONResponse(
            {"ok": False, "msg": "自动发现记录读取失败或格式无效，请修复后重试"},
            status_code=500,
        )
    return {"ok": True, "groups": groups, "users": users}


# ---------------- QQ OpenID 身份识别（辅助数据源） ----------------
# 身份资料库 data/qq_identities.json 由机器人自动写入（plugins/identities.py），
# 只作为「QQ 接收群」「私聊权限」卡片的辅助数据源：在 OpenID 旁展示已识别的
# 群名/昵称与管理员备注。与白名单/权限机制完全独立，不参与任何放行判断。
IDENTITIES_FILE = data_path("qq_identities.json")


class IdentityStoreError(RuntimeError):
    """身份资料文件存在但无法可靠读取或结构无效。"""


def _read_identities():
    """读取身份资料 dict；只有缺失文件才代表空资料。"""
    try:
        with open(IDENTITIES_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
    except FileNotFoundError:
        return {}
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise IdentityStoreError("QQ 身份资料文件读取失败") from exc
    if not isinstance(data, dict):
        raise IdentityStoreError("QQ 身份资料文件顶层结构无效")
    for kind in ("users", "groups"):
        if kind in data and not isinstance(data[kind], dict):
            raise IdentityStoreError("QQ 身份资料文件 %s 结构无效" % kind)
    return data


def _identity_items(kind, name_key, data=None):
    """把身份库扁平化为列表 [{openid, name, admin_remark}]"""
    if data is None:
        data = _read_identities()
    store = data.get(kind, {})
    if not isinstance(store, dict):
        store = {}
    items = []
    for openid, entry in store.items():
        if not isinstance(entry, dict):
            entry = {}
        scopes = entry.get("by_bot")
        # 没有归属信息的旧资料继续显示；多个 Bot 的同名 OpenID 不做猜测。
        if isinstance(scopes, dict) and scopes:
            values = [v for v in scopes.values() if isinstance(v, dict)]
            name = (values[0].get(name_key) or entry.get(name_key)) if len(scopes) == 1 and len(values) == 1 else ""
        else:
            name = entry.get(name_key)
        items.append({
            "openid": str(openid),
            "name": str(name or ""),
            "admin_remark": str(entry.get("admin_remark") or ""),
        })
    return items


@app.get("/api/identities")
def api_identities():
    """返回身份库，供「QQ 接收群」「私聊权限」卡片在 OpenID 旁显示名称/备注"""
    try:
        data = _read_identities()
        users = _identity_items("users", "nickname", data)
        groups = _identity_items("groups", "group_name", data)
    except IdentityStoreError as exc:
        _log("QQ 身份资料列表读取失败: {}".format(exc))
        return JSONResponse(
            {"ok": False, "msg": "QQ 身份资料文件读取失败或格式无效，请修复后重试"},
            status_code=500,
        )
    return {
        "ok": True,
        "users": users,
        "groups": groups,
    }


# ---------------- QQ 注册审核 ----------------
# 注册申请由机器人写入 data/qq_registrations.json（plugins/registration.py）。
# 自动发现的 openid 只记录、不进同步名单；主动注册后才进入审核列表。
# 通过 = 按现有同步流程（sync_discovered_*）加入 settings（默认禁用，
# 是否放行仍由管理员勾选）；拒绝 = 移除申请，重新注册会再次出现。
# 注册数据与白名单数据独立存储。
REGISTRATIONS_FILE = data_path("qq_registrations.json")


class RegistrationStoreError(RuntimeError):
    """注册申请文件存在但无法可靠读取或结构无效。"""


def _read_registrations():
    try:
        with open(REGISTRATIONS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
    except FileNotFoundError:
        return {}
    except (OSError, UnicodeError, json.JSONDecodeError) as exc:
        raise RegistrationStoreError("注册申请文件读取失败") from exc
    if not isinstance(data, dict):
        raise RegistrationStoreError("注册申请文件顶层结构无效")
    for kind in ("users", "groups"):
        if kind in data and not isinstance(data[kind], dict):
            raise RegistrationStoreError("注册申请文件 %s 结构无效" % kind)
    return data


def _write_registrations(data, expected_revision=None):
    atomic_write_json(
        REGISTRATIONS_FILE,
        data,
        indent=2,
        expected_revision=expected_revision,
    )


def _registration_items(kind, data=None):
    """把注册申请扁平化为列表 [{openid, qq_id, nickname/group_name, ...}]，
    按提交时间排序（旧在前）"""
    if data is None:
        data = _read_registrations()
    store = data.get(kind, {})
    if not isinstance(store, dict):
        store = {}
    items = []
    for openid, entry in store.items():
        if not isinstance(entry, dict):
            continue
        item = {"openid": str(openid)}
        for field in (
            "qq_id", "nickname", "group_name", "operator_openid", "bot_id",
            "application_code", "time",
        ):
            if field in entry:
                item[field] = entry[field]
        items.append(item)
    items.sort(key=lambda x: x.get("time") or 0)
    return items


@app.get("/api/registrations")
def api_registrations():
    """返回待审核的注册申请（用户/群），供两个 QQ 同步弹窗展示"""
    try:
        data = _read_registrations()
        users = _registration_items("users", data)
        groups = _registration_items("groups", data)
        from plugins.bot_profiles import CURRENT
        owner = CURRENT.get()
        if owner:
            users = [item for item in users if not item.get("bot_id") or item.get("bot_id") == owner]
            groups = [item for item in groups if not item.get("bot_id") or item.get("bot_id") == owner]
    except RegistrationStoreError as exc:
        _log("注册申请列表读取失败: {}".format(exc))
        return JSONResponse(
            {"ok": False, "msg": "注册申请文件读取失败或格式无效，请修复后重试"},
            status_code=500,
        )
    return {
        "ok": True,
        "users": users,
        "groups": groups,
    }


def _ensure_discovered(filename, key, openid, bot_id=""):
    """确保 openid 在自动发现记录中：注册必经真实消息事件（openid 已被
    自动发现过），若发现记录被清理则按注册申请补回，保证 sync_discovered_*
    能正常把该 openid 加入 settings。"""
    _read_discovered(filename, key)
    if filename == "qq_group_openids.json":
        _read_discovered_group_bot_ids()
    path = data_path(filename)
    def mutate(data):
        if not isinstance(data, dict):
            data = {}
        openids = data.setdefault(key, [])
        if not isinstance(openids, list):
            openids = []
            data[key] = openids
        if str(openid) in openids:
            changed = False
        else:
            openids.append(str(openid))
            changed = True
        if key == "group_openids" and str(bot_id).strip():
            bindings = data.setdefault("group_bot_ids", {})
            if not isinstance(bindings, dict):
                bindings = {}
                data["group_bot_ids"] = bindings
            if bindings.get(str(openid)) != str(bot_id).strip():
                bindings[str(openid)] = str(bot_id).strip()
                changed = True
        return changed

    update_json(path, mutate, default={}, indent=4, write_if=bool)


def _fill_registration_info(data, list_key, openid, reg_entry):
    """审核通过后把注册信息带入对应权限条目（可选字段 name=名称，
    qq_id=账号）：用户取昵称/QQ号，群取群名/群号。条目不在列表时
    忽略；旧条目/手动添加的条目没有注册信息时无此字段，面板显示
    为空，不影响旧配置。按钮申请不采集这些资料，空值不覆盖已有信息。
    remark 等原有字段一律保留不动。"""
    name = str(reg_entry.get("nickname") or reg_entry.get("group_name") or "")
    qq_id = str(reg_entry.get("qq_id") or "")
    for item in data.get(list_key, []):
        if isinstance(item, dict) and str(item.get("openid")) == str(openid):
            if name:
                item["name"] = name
            elif not str(item.get("name") or "").strip():
                item["name"] = str(reg_entry.get("application_code") or "").strip()
            if qq_id:
                item["qq_id"] = qq_id
            if list_key == "qq_group_openids" and str(reg_entry.get("bot_id") or "").strip():
                item["bot_id"] = str(reg_entry["bot_id"]).strip()
            return True
    return False


def _review_registration(kind, openid, action):
    registrations_revision = file_revision(REGISTRATIONS_FILE)
    regs = _read_registrations()
    store = regs.get(kind)
    entry = store.get(openid) if isinstance(store, dict) else None
    from plugins.bot_profiles import CURRENT
    if entry is not None and CURRENT.get() and entry.get("bot_id") and entry.get("bot_id") != CURRENT.get():
        return JSONResponse({"ok": False, "msg": "注册申请不属于当前账号"}, status_code=403)
    if entry is not None:
        store.pop(openid)
    if entry is None:
        return JSONResponse(
            {"ok": False, "msg": "注册申请不存在或已处理"}, status_code=404
        )

    added = 0
    if action == "approve":
        if kind == "users":
            _ensure_discovered("qq_user_openids.json", "user_openids", openid)
            data, settings_revision = _load_settings_snapshot()
            added = sync_discovered_users(data, [openid])
            _fill_registration_info(data, "qq_user_openids", openid, entry)
        else:
            _ensure_discovered(
                "qq_group_openids.json",
                "group_openids",
                openid,
                entry.get("bot_id"),
            )
            data, settings_revision = _load_settings_snapshot()
            added = sync_discovered_groups(data, [openid])
            _fill_registration_info(data, "qq_group_openids", openid, entry)
        try:
            save_settings(data, expected_revision=settings_revision)
        except ConcurrentWriteError:
            return JSONResponse(
                {"ok": False, "msg": "settings 已被其他进程修改，请刷新后重试"},
                status_code=409,
            )

    try:
        _write_registrations(regs, expected_revision=registrations_revision)
    except ConcurrentWriteError:
        return JSONResponse(
            {"ok": False, "msg": "注册申请已被其他进程修改，请刷新后重试"},
            status_code=409,
        )
    _log("注册审核 kind=%s action=%s openid=%s 加入settings=%s" % (kind, action, openid, added))
    return {"ok": True, "added": added, "settings": _settings_payload()}


@app.post("/api/registrations/review")
async def api_registrations_review(request: Request):
    """在线程池完成注册申请文件与 settings 事务，避免阻塞面板事件循环。"""
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if not isinstance(body, dict):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    kind = str(body.get("kind") or "")
    openid = str(body.get("openid") or "").strip()
    action = str(body.get("action") or "")
    if kind not in ("users", "groups"):
        return JSONResponse({"ok": False, "msg": "无效的注册类型"}, status_code=400)
    if not openid:
        return JSONResponse({"ok": False, "msg": "缺少 openid"}, status_code=400)
    if action not in ("approve", "reject"):
        return JSONResponse({"ok": False, "msg": "无效的审核操作"}, status_code=400)
    try:
        return await run_in_thread_to_completion(
            _review_registration, kind, openid, action
        )
    except RegistrationStoreError as exc:
        _log("注册申请审核读取失败: {}".format(exc))
        return JSONResponse(
            {"ok": False, "msg": "注册申请文件读取失败或格式无效，请修复后重试"},
            status_code=500,
        )
    except DiscoveredStoreError as exc:
        _log("自动发现记录审核读取失败: {}".format(exc))
        return JSONResponse(
            {"ok": False, "msg": "自动发现记录读取失败或格式无效，请修复后重试"},
            status_code=500,
        )



@app.get("/api/autostart")
def api_autostart():
    return {"ok": True, "enabled": get_autostart()}


def _set_autostart_state(enabled):
    ok = set_autostart(enabled)
    return {"ok": ok, "enabled": get_autostart()}


@app.post("/api/autostart/set")
async def api_autostart_set(request: Request):
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if not isinstance(body, dict):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    enabled = body.get("enabled")
    if not isinstance(enabled, bool):
        return JSONResponse(
            {"ok": False, "msg": "enabled 必须是布尔值"}, status_code=400
        )
    return await run_in_thread_to_completion(_set_autostart_state, enabled)


@app.post("/api/bot/start")
def api_bot_start():
    return start_bot()


@app.post("/api/bot/stop")
def api_bot_stop():
    return stop_bot()


@app.post("/api/bot/restart")
def api_bot_restart():
    return restart_bot()


# ---------------- Bot 凭据配置（.env.prod 的 QQ_BOTS / DISCORD_BOTS） ----------------
# 面板只负责把凭据安全写回 .env.prod，生效依赖受控重启
# （/api/bot/restart）：新 Bot 进程启动时由 nonebot.init() 重新读取 .env.prod，
# 适配器据此建连。本 API 绝不返回/打印 AppSecret 与 Discord Token 等敏感凭据。
ENV_PROD = os.path.join(PROJECT_ROOT, ".env.prod")
QQ_BOT_NAMES_FILE = data_path("qq_bot_names.json")
_ENV_WRITE_LOCK = threading.RLock()


def _dotenv_line_value(raw):
    """去掉 QQ_BOTS= 后字符串值的引号包裹，返回待 json 解析的原文；失败返回 None"""
    s = raw.strip()
    if not s:
        return None
    q = s[0]
    if q in ("'", '"') and s[-1] == q:
        s = s[1:-1]
    return s


def _brackets_balanced(s):
    """粗略判断字符串内 [ ] { } 是否配平（忽略字符串字面量内的括号）"""
    depth = 0
    in_str = False
    esc = False
    for ch in s:
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch in "[{":
            depth += 1
        elif ch in "]}":
            depth -= 1
    return depth <= 0


def _read_bots(key):
    """解析 .env.prod 的某 BOTS 键（QQ_BOTS / DISCORD_BOTS）；返回 (bots_list, line_idx, lines, end_idx)。

    该 BOTS 的 JSON 可能是多行 JSON（值横跨多个物理行）也可能是单行，
    这里从 key= 起把连续物理行收集到括号配平为止再解析。
    end_idx 是值占用的最后一个物理行下标，供写回时删除被折叠
    掉的多行续行。只改第一个 bot（当前适配器按此连接）。
    解析失败/缺文件返回 None。"""
    if not os.path.exists(ENV_PROD):
        return None
    with open(ENV_PROD, "r", encoding="utf-8") as f:
        lines = f.readlines()
    prefix = key + "="
    for i, line in enumerate(lines):
        if line.lstrip().startswith(prefix):
            raw_val = line.split("=", 1)[1] if "=" in line else ""
            buf = [raw_val]
            end = i
            while not _brackets_balanced("".join(buf)) and end + 1 < len(lines):
                end += 1
                buf.append(lines[end])
            txt = _dotenv_line_value("".join(buf))
            if txt is None:
                return None
            try:
                bots = json.loads(txt)
            except Exception:
                return None
            if not isinstance(bots, list):
                return None
            return bots, i, lines, end
    return None


def _write_bots(key, bots, lines, line_idx, end_idx):
    """把新的 BOTS 序列化回首行（保留该行原换行符），其余行原样写回。

    若原 BOTS 为多行 JSON，折叠成单行后需删除被占用的续行
    （line_idx+1 .. end_idx），避免残留孤儿行污染 .env.prod。
    用唯一 tmp + os.replace 原子替换，避免写坏 .env.prod。"""
    new_val = json.dumps(bots, ensure_ascii=False)
    orig = lines[line_idx]
    ending = "\r\n" if orig.endswith("\r\n") else ("\r" if orig.endswith("\r") else "\n")
    lines[line_idx] = key + "='" + new_val + "'" + ending
    if end_idx > line_idx:
        del lines[line_idx + 1:end_idx + 1]
    # 令牌和 AppSecret 属于敏感配置：使用随机临时文件名并串行化写入，
    # 避免并发保存 QQ/Discord 配置时共用固定 .tmp 文件。
    tmp = "%s.%s.%s.tmp" % (ENV_PROD, os.getpid(), uuid.uuid4().hex)
    with _ENV_WRITE_LOCK:
        try:
            with open(tmp, "w", encoding="utf-8", newline="") as f:
                f.writelines(lines)
            os.replace(tmp, ENV_PROD)
        finally:
            if os.path.exists(tmp):
                try:
                    os.remove(tmp)
                except OSError:
                    pass


def _read_qq_bots():
    """解析 .env.prod 的 QQ_BOTS；返回 (bots_list, line_idx, lines, end_idx)。"""
    return _read_bots("QQ_BOTS")


def _read_qq_bot_names():
    """读取 AppID 到界面显示名称的映射；该映射与适配器凭据分开保存。"""
    with json_file_lock(QQ_BOT_NAMES_FILE):
        try:
            with open(QQ_BOT_NAMES_FILE, "r", encoding="utf-8") as stream:
                names = json.load(stream)
        except FileNotFoundError:
            return {}
    if not isinstance(names, dict) or any(
        not isinstance(appid, str) or not isinstance(name, str)
        for appid, name in names.items()
    ):
        raise ValueError("QQ Bot 名称配置格式无效")
    return {appid: name.strip() for appid, name in names.items() if name.strip()}


def _write_qq_bot_names(names):
    def replace(data):
        data.clear()
        data.update(names)

    update_json(QQ_BOT_NAMES_FILE, replace, default={}, indent=2)


def _public_qq_bots(bots, names=None):
    """把 QQ Bot 凭据转换为可安全返回给浏览器的 AppID 与名称。"""
    names = _read_qq_bot_names() if names is None else names
    return [
        {
            "appid": str(bot.get("id") or bot.get("token") or "").strip(),
            "name": names.get(str(bot.get("id") or bot.get("token") or "").strip(), ""),
            "enabled": bot.get("enabled", True),
        }
        for bot in bots
        if isinstance(bot, dict) and str(bot.get("id") or bot.get("token") or "").strip() not in ("", "你的AppID")
    ]


def _prepare_qq_bots(payload, existing_bots):
    """校验并构造待写入 QQ_BOTS，绝不返回或记录 Secret。"""
    if not isinstance(payload, list):
        raise ValueError("至少保留一个 QQ Bot")
    if not payload:
        from plugins.personal_qq_config import enabled_connections
        if enabled_connections():
            return []
        raise ValueError("至少保留一个 QQ Bot，或先启用个人 QQ 连接")
    if len(payload) > 20:
        raise ValueError("QQ Bot 数量不能超过 20 个")
    existing = {
        str(bot.get("id") or bot.get("token") or "").strip(): dict(bot)
        for bot in existing_bots if isinstance(bot, dict)
    }
    result = []
    seen = set()
    for item in payload:
        if not isinstance(item, dict):
            raise ValueError("QQ Bot 配置格式不正确")
        appid = str(item.get("appid") or "").strip()
        secret = str(item.get("secret") or "").strip()
        if not appid:
            raise ValueError("AppID 不能为空")
        if appid in seen:
            raise ValueError("AppID 不能重复")
        seen.add(appid)
        bot = existing.get(appid)
        if bot is None:
            if not secret:
                raise ValueError("新增 QQ Bot 必须填写 AppSecret")
            bot = {"id": appid, "token": appid, "secret": secret}
        else:
            bot["id"] = appid
            bot["token"] = appid
            if secret:
                bot["secret"] = secret
        enabled = item.get("enabled", bot.get("enabled", True))
        if not isinstance(enabled, bool):
            raise ValueError("QQ Bot 启用状态无效")
        bot["enabled"] = enabled
        result.append(bot)
    if not any(bot.get("enabled", True) for bot in result):
        from plugins.personal_qq_config import enabled_connections
        if not enabled_connections():
            raise ValueError("请至少启用一个 QQ Bot 或个人 QQ 连接")
    return result


def _bound_qq_bot_ids():
    """读取当前群绑定，删除仍在使用的 Bot 前必须先解绑或改绑。"""
    return {
        str(item.get("bot_id") or "").strip()
        for item in load_settings().get("qq_group_openids", [])
        if isinstance(item, dict) and str(item.get("bot_id") or "").strip()
    }


def _write_qq_bots(bots, lines, line_idx, end_idx):
    """把新 QQ_BOTS 序列化回首行（保留该行原换行符），其余行原样写回。"""
    _write_bots("QQ_BOTS", bots, lines, line_idx, end_idx)


def _read_discord_bots():
    """解析 .env.prod 的 DISCORD_BOTS；返回 (bots_list, line_idx, lines, end_idx)。"""
    parsed = _read_bots("DISCORD_BOTS")
    if parsed is not None and not parsed[0]:
        return ([{"token": ""}], *parsed[1:])
    return parsed


def _write_discord_bots(bots, lines, line_idx, end_idx):
    """把新 DISCORD_BOTS 序列化回首行（保留该行原换行符），其余行原样写回。"""
    _write_bots("DISCORD_BOTS", bots, lines, line_idx, end_idx)


_TRANSLATION_ENV_KEYS = (
    "WRELAY_TENCENT_SECRET_ID",
    "WRELAY_TENCENT_SECRET_KEY",
)


def _env_value_present(raw):
    """判断 .env 标量值是否非空，不返回实际密钥内容。"""
    value = str(raw or "").strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
        value = value[1:-1].strip()
    return bool(value)


def _read_translation_env_state():
    """只返回腾讯密钥是否已配置，绝不把密钥返回给浏览器。"""
    state = {key: False for key in _TRANSLATION_ENV_KEYS}
    if not os.path.exists(ENV_PROD):
        return state
    with open(ENV_PROD, "r", encoding="utf-8") as f:
        for line in f:
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            key, value = stripped.split("=", 1)
            key = key.strip()
            if key in state:
                state[key] = _env_value_present(value)
    return state


_ENV_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def _valid_env_name(name):
    return bool(_ENV_NAME_RE.fullmatch(str(name or "").strip()))


def _read_env_secret(name):
    """只供本机检测请求读取密钥，绝不返回、记录或写入该值。"""
    key = str(name or "").strip()
    if not _valid_env_name(key):
        return ""
    value = os.environ.get(key, "").strip()
    if value:
        return value
    if not os.path.exists(ENV_PROD):
        return ""
    with open(ENV_PROD, "r", encoding="utf-8") as f:
        for line in f:
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            env_key, raw_value = stripped.split("=", 1)
            if env_key.strip() == key:
                return str(_dotenv_line_value(raw_value) or "").strip()
    return ""


def _ai_chat_endpoint(base_url):
    base = str(base_url or "").strip().rstrip("/")
    if not base:
        raise ValueError("AI API 地址不能为空")
    return base if base.endswith("/chat/completions") else base + "/chat/completions"


def _ai_models_endpoint(base_url):
    base = str(base_url or "").strip().rstrip("/")
    if not base:
        raise ValueError("AI API 地址不能为空")
    suffix = "/chat/completions"
    if base.endswith(suffix):
        base = base[:-len(suffix)].rstrip("/")
    return base + "/models"


def _fetch_ai_models(base_url, api_key, timeout):
    """读取当前兼容接口的模型目录；只返回无凭据的模型 ID。"""
    import urllib.request

    request = urllib.request.Request(
        _ai_models_endpoint(base_url),
        headers={"Authorization": "Bearer " + api_key},
        method="GET",
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        data = json.loads(response.read().decode("utf-8"))
    if not isinstance(data, dict) or not isinstance(data.get("data"), list):
        return []
    model_ids = []
    for item in data["data"]:
        if not isinstance(item, dict):
            continue
        model_id = str(item.get("id") or "").strip()
        if model_id and model_id not in model_ids:
            model_ids.append(model_id)
    return model_ids[:20]


class AiProbeError(RuntimeError):
    """可安全展示给面板的 AI 检测错误。"""

    def __init__(self, message, category="unknown", detail="", http_status=None):
        super().__init__(message)
        self.category = str(category or "unknown")
        self.detail = str(detail or "").strip()
        self.http_status = http_status


def _ai_probe_diagnostic(category, detail=""):
    """构造可持久化的检测诊断，不包含 API 密钥。"""
    detail = localize_user_error(detail, "未提供更详细的服务端说明")
    return {
        "category": str(category or "unknown")[:40],
        "detail": str(detail or "")[:500],
    }


def _probe_ai_api(config):
    """用最小请求验证 AI 配置；不返回模型回复或密钥。"""
    import urllib.error
    import urllib.request

    if not isinstance(config, dict):
        raise ValueError("检测配置格式错误")
    model = str(config.get("model") or "").strip()
    api_key_env = str(config.get("api_key_env") or "").strip()
    if not model:
        raise ValueError("AI 模型不能为空")
    if not api_key_env:
        raise ValueError("API 密钥环境变量名不能为空")
    api_key = str(config.get("api_key") or "").strip() or _read_env_secret(api_key_env)
    if not api_key:
        raise ValueError("AI API 密钥未配置")
    try:
        timeout = int(config.get("timeout_seconds") or 25)
    except (TypeError, ValueError):
        timeout = 25
    ollama_endpoint = ollama_native_chat_endpoint(config.get("base_url"))
    if ollama_endpoint:
        timeout = min(120, max(90, timeout))
        payload_data = {
            "model": model,
            "messages": [{"role": "user", "content": "Reply with exactly OK."}],
            "stream": False,
            "think": False,
            "options": {"temperature": 0, "num_predict": 8},
        }
        endpoint = ollama_endpoint
    else:
        timeout = min(30, max(1, timeout))
        payload_data = {
            "model": model,
            "messages": [{"role": "user", "content": "Reply with exactly OK."}],
            "temperature": 0,
            "max_tokens": 8,
        }
        endpoint = _ai_chat_endpoint(config.get("base_url"))
    payload = json.dumps(payload_data).encode("utf-8")
    request = urllib.request.Request(
        endpoint,
        data=payload,
        headers={
            "Authorization": "Bearer " + api_key,
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            data = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = ""
        try:
            error_data = json.loads(exc.read().decode("utf-8"))
            if isinstance(error_data, dict):
                error_value = error_data.get("error")
                if isinstance(error_value, dict):
                    detail = error_value.get("message") or error_value.get("detail") or ""
                elif isinstance(error_value, str):
                    detail = error_value
                if not detail:
                    detail = error_data.get("message") or error_data.get("detail") or ""
        except (OSError, UnicodeDecodeError, json.JSONDecodeError):
            pass
        detail = str(detail or "").replace("\r", " ").replace("\n", " ").strip()
        if api_key and api_key in detail:
            detail = detail.replace(api_key, "[已隐藏]")
        detail = detail[:240]
        message = "AI API 返回 HTTP %s" % exc.code
        if detail:
            message += "：" + detail
        detail_lower = detail.lower()
        if "model" in detail_lower and (
            "unsupported" in detail_lower or "not supported" in detail_lower
        ):
            try:
                available_models = _fetch_ai_models(
                    config.get("base_url"), api_key, timeout
                )
            except Exception:
                available_models = []
            if available_models:
                message += "；当前可用模型：" + ", ".join(available_models)
        raise AiProbeError(
            message,
            category="http",
            detail=detail or "服务商未提供具体说明",
            http_status=exc.code,
        ) from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        reason = str(getattr(exc, "reason", "") or exc).lower()
        if "timed out" in reason or "timeout" in reason:
            detail = "连接超时"
        elif "name or service not known" in reason or "getaddrinfo failed" in reason:
            detail = "无法解析服务器地址"
        elif "certificate" in reason or "ssl" in reason:
            detail = "TLS/证书验证失败"
        elif "refused" in reason:
            detail = "连接被服务器拒绝"
        elif "reset" in reason:
            detail = "连接被服务器重置"
        else:
            detail = "网络连接错误"
        raise AiProbeError("无法连接 AI API", category="network", detail=detail) from exc
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise AiProbeError(
            "AI API 返回了无效响应",
            category="invalid_json",
            detail="响应内容不是有效 JSON",
        ) from exc
    content_field = "message.content" if ollama_endpoint else "choices[0].message.content"
    try:
        if ollama_endpoint:
            content = clean_ollama_content(data["message"]["content"])
        else:
            content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise AiProbeError(
            "AI API 响应格式不兼容",
            category="response_format",
            detail="缺少 %s 字段" % content_field,
        ) from exc
    if not str(content or "").strip():
        raise AiProbeError(
            "AI API 未返回检测结果",
            category="empty_content",
            detail="%s 为空" % content_field,
        )
    return model


def _repair_translation_env_file():
    """修复密钥被追加到上一行的旧配置，仅处理腾讯翻译变量。"""
    if not os.path.exists(ENV_PROD):
        raise RuntimeError(".env.prod 不存在")
    markers = tuple("%s=" % key for key in _TRANSLATION_ENV_KEYS)
    with _ENV_WRITE_LOCK:
        with open(ENV_PROD, "r", encoding="utf-8", newline="") as f:
            original_lines = f.readlines()
        ending = "\r\n"
        for line in original_lines:
            if line.endswith("\r\n"):
                break
            if line.endswith("\n"):
                ending = "\n"
                break

        lines = []
        changed = False
        for line in original_lines:
            positions = [line.find(marker) for marker in markers]
            position = min((item for item in positions if item > 0), default=-1)
            prefix = line[:position] if position > 0 else ""
            if position <= 0 or prefix.lstrip().startswith("#") or "=" not in prefix:
                lines.append(line)
                continue
            if not prefix.endswith(("\r\n", "\n", "\r")):
                prefix += ending
            lines.extend((prefix, line[position:]))
            changed = True

        if not changed:
            return False
        tmp = "%s.%s.%s.tmp" % (ENV_PROD, os.getpid(), uuid.uuid4().hex)
        try:
            with open(tmp, "w", encoding="utf-8", newline="") as f:
                f.writelines(lines)
            os.replace(tmp, ENV_PROD)
        finally:
            if os.path.exists(tmp):
                try:
                    os.remove(tmp)
                except OSError:
                    pass
    return True


def _write_translation_env(values):
    """原子写回腾讯密钥；空值表示保持原值，不创建密钥备份。"""
    if not os.path.exists(ENV_PROD):
        raise RuntimeError(".env.prod 不存在")
    updates = {
        key: str(values.get(key) or "").strip()
        for key in _TRANSLATION_ENV_KEYS
        if str(values.get(key) or "").strip()
    }
    if not updates:
        return
    if any("\r" in value or "\n" in value for value in updates.values()):
        raise ValueError("密钥不能包含换行")

    with _ENV_WRITE_LOCK:
        with open(ENV_PROD, "r", encoding="utf-8", newline="") as f:
            lines = f.readlines()
        ending = "\r\n"
        for line in lines:
            if line.endswith("\r\n"):
                ending = "\r\n"
                break
            if line.endswith("\n"):
                ending = "\n"
                break
        seen = set()
        for index, line in enumerate(lines):
            raw = line.lstrip()
            if raw.startswith("#") or "=" not in raw:
                continue
            key = raw.split("=", 1)[0].strip()
            if key not in updates:
                continue
            line_ending = "\r\n" if line.endswith("\r\n") else ("\n" if line.endswith("\n") else "")
            lines[index] = "%s=%s%s" % (key, json.dumps(updates[key], ensure_ascii=False), line_ending)
            seen.add(key)
        for key, value in updates.items():
            if key not in seen:
                if lines and not lines[-1].endswith(("\r\n", "\n", "\r")):
                    lines[-1] += ending
                lines.append("%s=%s%s" % (key, json.dumps(value, ensure_ascii=False), ending))

        tmp = "%s.%s.%s.tmp" % (ENV_PROD, os.getpid(), uuid.uuid4().hex)
        try:
            with open(tmp, "w", encoding="utf-8", newline="") as f:
                f.writelines(lines)
            os.replace(tmp, ENV_PROD)
        finally:
            if os.path.exists(tmp):
                try:
                    os.remove(tmp)
                except OSError:
                    pass


def _write_ai_env(env_name, api_key):
    """原子保存 AI 密钥；空值表示保留现有值，密钥不进入 settings.json。"""
    key = str(env_name or "").strip()
    value = str(api_key or "").strip()
    if not _valid_env_name(key):
        raise ValueError("API 密钥环境变量名格式不正确")
    if not value:
        return
    if "\r" in value or "\n" in value:
        raise ValueError("API 密钥不能包含换行")
    if not os.path.exists(ENV_PROD):
        raise RuntimeError(".env.prod 不存在")

    with _ENV_WRITE_LOCK:
        with open(ENV_PROD, "r", encoding="utf-8", newline="") as f:
            lines = f.readlines()
        ending = "\r\n"
        for line in lines:
            if line.endswith("\r\n"):
                ending = "\r\n"
                break
            if line.endswith("\n"):
                ending = "\n"
                break
        seen = False
        for index, line in enumerate(lines):
            raw = line.lstrip()
            if raw.startswith("#") or "=" not in raw:
                continue
            line_key = raw.split("=", 1)[0].strip()
            if line_key != key:
                continue
            line_ending = "\r\n" if line.endswith("\r\n") else ("\n" if line.endswith("\n") else "")
            lines[index] = "%s=%s%s" % (key, json.dumps(value, ensure_ascii=False), line_ending)
            seen = True
            break
        if not seen:
            if lines and not lines[-1].endswith(("\r\n", "\n", "\r")):
                lines[-1] += ending
            lines.append("%s=%s%s" % (key, json.dumps(value, ensure_ascii=False), ending))

        tmp = "%s.%s.%s.tmp" % (ENV_PROD, os.getpid(), uuid.uuid4().hex)
        try:
            with open(tmp, "w", encoding="utf-8", newline="") as f:
                f.writelines(lines)
            os.replace(tmp, ENV_PROD)
        finally:
            if os.path.exists(tmp):
                try:
                    os.remove(tmp)
                except OSError:
                    pass


@app.get("/api/translation/env")
def api_translation_env():
    """返回腾讯密钥配置状态，不返回密钥内容。"""
    return {"ok": True, "configured": _read_translation_env_state()}


@app.post("/api/translation/env/repair")
def api_translation_env_repair():
    """修复旧版本密钥保存造成的末行拼接，不返回密钥。"""
    try:
        repaired = _repair_translation_env_file()
    except Exception:
        _log("修复腾讯翻译密钥配置失败")
        return JSONResponse({"ok": False, "msg": "修复翻译密钥配置失败"}, status_code=500)
    if repaired:
        _log("已修复腾讯翻译密钥配置的换行")
    return {"ok": True, "repaired": repaired, "configured": _read_translation_env_state()}


def _save_translation_env_values(values):
    try:
        _write_translation_env(values)
    except ValueError as exc:
        return JSONResponse({"ok": False, "msg": localize_user_error(exc)}, status_code=400)
    except Exception:
        _log("写入腾讯翻译密钥失败")
        return JSONResponse({"ok": False, "msg": "保存腾讯 TMT 密钥失败"}, status_code=500)
    _log("腾讯 TMT 密钥配置已更新")
    return {"ok": True, "configured": _read_translation_env_state()}


@app.post("/api/translation/env")
async def api_translation_env_save(request: Request):
    """保存腾讯 SecretId/SecretKey 到 .env.prod，成功后由前端重启 Bot。"""
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if not isinstance(data, dict):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    values = {
        "WRELAY_TENCENT_SECRET_ID": data.get("secret_id"),
        "WRELAY_TENCENT_SECRET_KEY": data.get("secret_key"),
    }
    return await run_in_thread_to_completion(_save_translation_env_values, values)


@app.post("/api/translation/ai-test")
async def api_translation_ai_test(request: Request):
    """检测 AI API 当前编辑中的地址、模型与密钥，不写入配置。"""
    try:
        config = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "检测配置格式错误"}, status_code=400)
    if not isinstance(config, dict):
        return JSONResponse({"ok": False, "msg": "检测配置格式错误"}, status_code=400)
    try:
        model = await asyncio.to_thread(_probe_ai_api, config)
    except ValueError as exc:
        return JSONResponse(
            {
                "ok": False,
                "model": str(config.get("model") or "").strip(),
                "msg": localize_user_error(exc),
                "diagnostic": _ai_probe_diagnostic("config", str(exc)),
            },
            status_code=400,
        )
    except AiProbeError as exc:
        return JSONResponse(
            {
                "ok": False,
                "model": str(config.get("model") or "").strip(),
                "msg": localize_user_error(exc, "AI API 检测失败"),
                "diagnostic": _ai_probe_diagnostic(exc.category, exc.detail or str(exc)),
            },
            status_code=502,
        )
    except RuntimeError as exc:
        _log("AI API 检测失败: %s" % type(exc).__name__)
        return JSONResponse(
            {
                "ok": False,
                "model": str(config.get("model") or "").strip(),
                "msg": localize_user_error(exc, "AI API 检测失败"),
                "diagnostic": _ai_probe_diagnostic("unknown", type(exc).__name__),
            },
            status_code=502,
        )
    except Exception:
        _log("AI API 检测异常")
        return JSONResponse(
            {
                "ok": False,
                "model": str(config.get("model") or "").strip(),
                "msg": "AI API 检测失败",
                "diagnostic": _ai_probe_diagnostic("unknown", "检测过程发生未分类异常"),
            },
            status_code=502,
        )
    return {
        "ok": True,
        "model": model,
        "msg": "AI API 检测成功（%s）" % model,
        "diagnostic": _ai_probe_diagnostic("success", "接口返回了有效内容"),
    }


def _save_ai_test_record(profile_id, safe_record):
    data, revision = _load_settings_snapshot()
    profiles = data.get("ai_profiles")
    if not isinstance(profiles, list):
        profiles = []
        data["ai_profiles"] = profiles
    profile = next(
        (item for item in profiles if isinstance(item, dict) and str(item.get("id") or "") == profile_id),
        None,
    )
    if profile is None and profile_id == "default" and not profiles:
        legacy_ai = data.get("ai") if isinstance(data.get("ai"), dict) else {}
        profile = {
            "id": "default",
            "name": "默认 AI",
            "base_url": str(legacy_ai.get("base_url") or ""),
            "model": str(legacy_ai.get("model") or ""),
            "api_key_env": str(legacy_ai.get("api_key_env") or "WRELAY_AI_API_KEY"),
            "timeout_seconds": int(legacy_ai.get("timeout_seconds") or 25),
            "max_output_tokens": int(legacy_ai.get("max_output_tokens") or 800),
        }
        profiles.append(profile)
        data["ai_active_profile"] = "default"
    if profile is None:
        return JSONResponse({"ok": False, "msg": "该 AI 配置尚未保存，请先保存配置"}, status_code=409)

    profile["last_test"] = safe_record
    if safe_record["ok"]:
        profile["last_tested_model"] = safe_record["model"]
    err = _validate_settings(data)
    if err:
        return JSONResponse({"ok": False, "msg": "检测记录保存失败: " + err}, status_code=400)
    try:
        save_settings(data, expected_revision=revision)
    except ConcurrentWriteError:
        return JSONResponse({"ok": False, "conflict": True, "msg": "配置已被其他操作修改，请稍后重试"}, status_code=409)
    return {"ok": True}


@app.post("/api/translation/ai-test-record")
async def api_translation_ai_test_record(request: Request):
    """只持久化 AI API 检测结果，不保存密钥或编辑中的其他字段。"""
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "检测记录格式错误"}, status_code=400)
    if not isinstance(body, dict):
        return JSONResponse({"ok": False, "msg": "检测记录格式错误"}, status_code=400)

    profile_id = str(body.get("profile_id") or "").strip()
    record = body.get("record")
    if not profile_id or not isinstance(record, dict):
        return JSONResponse({"ok": False, "msg": "检测记录格式错误"}, status_code=400)

    model = str(record.get("model") or "").strip()[:240]
    message = str(record.get("message") or "").strip()[:500]
    at = record.get("at")
    try:
        at = int(at)
    except (TypeError, ValueError):
        at = int(time.time() * 1000)
    safe_record = {
        "ok": record.get("ok") is True,
        "model": model,
        "message": message,
        "at": at,
    }
    diagnostic = record.get("diagnostic")
    if isinstance(diagnostic, dict):
        safe_record["diagnostic"] = {
            "category": str(diagnostic.get("category") or "unknown")[:40],
            "detail": str(diagnostic.get("detail") or "").strip()[:500],
        }
    return await run_in_thread_to_completion(
        _save_ai_test_record, profile_id, safe_record
    )


def _save_ai_env_value(env_name, api_key):
    try:
        _write_ai_env(env_name, api_key)
    except ValueError as exc:
        return JSONResponse({"ok": False, "msg": localize_user_error(exc)}, status_code=400)
    except Exception:
        _log("保存 AI API 密钥失败")
        return JSONResponse({"ok": False, "msg": "保存 AI API 密钥失败"}, status_code=500)
    return {"ok": True, "configured": bool(_read_env_secret(env_name))}


@app.post("/api/translation/ai-env")
async def api_translation_ai_env_save(request: Request):
    """保存 AI 密钥到指定环境变量；密钥本身绝不回传。"""
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if not isinstance(data, dict):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    env_name = str(data.get("env_name") or "").strip()
    api_key = str(data.get("api_key") or "").strip()
    if not _valid_env_name(env_name):
        return JSONResponse({"ok": False, "msg": "API 密钥环境变量名格式不正确"}, status_code=400)
    return await run_in_thread_to_completion(_save_ai_env_value, env_name, api_key)


@app.get("/api/youtube/api-key")
def api_youtube_api_key_status():
    """Return only whether a YouTube Data API Key is configured."""
    from plugins.credential_entries import parse_youtube_keys
    try:
        entries = parse_youtube_keys(_read_env_secret("YOUTUBE_DATA_API_KEYS"), _read_env_secret("YOUTUBE_DATA_API_KEY"))
        revision = hashlib.sha256(json.dumps(entries, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
        return {"ok": True, "configured": any(item.get("enabled", True) and item["key"] for item in entries),
                "entries": [{"id": str(i), "enabled": item.get("enabled", True)} for i, item in enumerate(entries)], "revision": revision}
    except (ValueError, OSError):
        return {"ok": False, "msg": "YouTube 密钥列表读取失败"}


def _save_youtube_api_keys(data):
    from plugins.credential_entries import parse_youtube_keys
    with _ENV_WRITE_LOCK:
        try:
            old = parse_youtube_keys(_read_env_secret("YOUTUBE_DATA_API_KEYS"), _read_env_secret("YOUTUBE_DATA_API_KEY"))
            revision = hashlib.sha256(json.dumps(old, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
            if data.get("revision") != revision:
                return JSONResponse({"ok": False, "msg": "配置已变化，请重新打开窗口"}, status_code=409)
            entries = data.get("entries")
            if not isinstance(entries, list) or len(entries) > 20:
                raise ValueError("YouTube 密钥列表无效")
            prepared, seen = [], set()
            for entry in entries:
                if not isinstance(entry, dict) or not isinstance(entry.get("key"), str) or not isinstance(entry.get("enabled"), bool):
                    raise ValueError("YouTube 密钥格式无效")
                ident, key = entry.get("id", ""), entry["key"].strip()
                if not isinstance(ident, str) or (ident and (not ident.isdigit() or int(ident) >= len(old) or ident in seen)):
                    raise ValueError("YouTube 密钥标识无效")
                if ident: seen.add(ident)
                key = key or (old[int(ident)]["key"] if ident else "")
                if not key or len(key) > 512 or "\n" in key or "\r" in key:
                    raise ValueError("请填写有效的 YouTube API Key")
                prepared.append({"key": key, "enabled": entry["enabled"]})
            if len({item["key"] for item in prepared}) != len(prepared):
                raise ValueError("YouTube API Key 不能重复")
            import base64
            value = "base64:" + base64.b64encode(json.dumps(prepared, ensure_ascii=False).encode("utf-8")).decode("ascii")
            _write_ai_env("YOUTUBE_DATA_API_KEYS", value)
            os.environ["YOUTUBE_DATA_API_KEYS"] = value
            return {"ok": True, "restart_required": True}
        except (OSError, ValueError, RuntimeError) as exc:
            return JSONResponse({"ok": False, "msg": str(exc) or "保存 YouTube 密钥失败"}, status_code=400)


def _save_youtube_api_key(api_key):
    value = str(api_key or "").strip()
    if not value:
        return JSONResponse({"ok": False, "msg": "请输入 YouTube Data API Key"}, status_code=400)
    if len(value) > 512:
        return JSONResponse({"ok": False, "msg": "YouTube Data API Key 长度无效"}, status_code=400)
    if _read_env_secret("YOUTUBE_DATA_API_KEYS"):
        from plugins.credential_entries import parse_youtube_keys
        try:
            old = parse_youtube_keys(_read_env_secret("YOUTUBE_DATA_API_KEYS"))
            revision = hashlib.sha256(json.dumps(old, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
            entries = [{"id": str(i), "key": "", "enabled": item.get("enabled", True)} for i, item in enumerate(old)]
            index = next((i for i, item in enumerate(entries) if item["enabled"]), None)
            if index is None: entries.append({"id": "", "key": value, "enabled": True})
            else: entries[index]["key"] = value
            return _save_youtube_api_keys({"entries": entries, "revision": revision})
        except ValueError:
            return JSONResponse({"ok": False, "msg": "YouTube 密钥列表格式无效"}, status_code=400)
    try:
        _write_ai_env("YOUTUBE_DATA_API_KEY", value)
    except ValueError as exc:
        return JSONResponse({"ok": False, "msg": localize_user_error(exc)}, status_code=400)
    except Exception:
        _log("保存 YouTube Data API Key 失败")
        return JSONResponse({"ok": False, "msg": "保存 YouTube Data API Key 失败"}, status_code=500)
    # The bot is restarted from this process, so make the new value authoritative
    # even when the desktop process inherited an older environment variable.
    os.environ["YOUTUBE_DATA_API_KEY"] = value
    _log("YouTube Data API Key 已保存")
    return {"ok": True, "configured": True, "restart_required": True}


@app.post("/api/youtube/api-key")
async def api_youtube_api_key_save(request: Request):
    """Save a YouTube Data API Key without returning it to the WebView."""
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if isinstance(data, dict) and "entries" in data:
        return await run_in_thread_to_completion(_save_youtube_api_keys, data)
    if not isinstance(data, dict) or not isinstance(data.get("api_key"), str):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    return await run_in_thread_to_completion(_save_youtube_api_key, data["api_key"])


from panel.personal_qq_api import register_routes as register_personal_qq_routes
register_personal_qq_routes(app, globals())
from panel.profile_api import register_routes as register_profile_routes
register_profile_routes(app, globals())
from panel.network_proxy_api import register_routes as register_network_proxy_routes
register_network_proxy_routes(app, globals())
from panel.scheduled_message_media_api import register_routes as register_scheduled_message_media_routes
register_scheduled_message_media_routes(app)


@app.get("/api/bot/qq-config")
def api_bot_qq_config():
    """返回 QQ Bot 的 AppID 列表，绝不返回 AppSecret。"""
    parsed = _read_qq_bots()
    if parsed is None:
        return {"ok": False, "msg": "无法读取 .env.prod 的 QQ_BOTS 配置"}
    bots, _line_idx, _lines, _end = parsed
    try:
        public_bots = _public_qq_bots(bots)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        _log("读取 QQ Bot 名称失败: %s" % exc)
        return {"ok": False, "msg": "无法读取 QQ Bot 名称配置"}
    return {
        "ok": True,
        "appid": public_bots[0]["appid"] if public_bots else "",
        "bot_ids": [item["appid"] for item in public_bots],
        "bots": public_bots,
    }


def _save_qq_bot_config(data):
    parsed = _read_qq_bots()
    if parsed is None:
        return JSONResponse({"ok": False, "msg": "无法读取 .env.prod 的 QQ_BOTS 配置"}, status_code=400)
    bots, line_idx, lines, end_idx = parsed
    # 兼容旧版单 Bot 请求体，避免旧页面或自动化调用升级后失效。
    payload_bots = data.get("bots")
    if payload_bots is None:
        payload_bots = [{"appid": data.get("appid"), "secret": data.get("secret")}]
    try:
        new_bots = _prepare_qq_bots(payload_bots, bots)
    except ValueError as exc:
        return JSONResponse({"ok": False, "msg": str(exc)}, status_code=400)
    try:
        old_names = _read_qq_bot_names()
        new_names = {}
        for item in payload_bots:
            appid = str(item.get("appid") or "").strip()
            name = item.get("name", old_names.get(appid, ""))
            if name is None:
                name = old_names.get(appid, "")
            if not isinstance(name, str) or len(name) > 80:
                raise ValueError("QQ Bot 名称最多 80 个字符")
            name = name.strip()
            if name:
                new_names[appid] = name
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        return JSONResponse({"ok": False, "msg": str(exc) or "读取 QQ Bot 名称失败"}, status_code=400)
    removed_ids = {
        str(bot.get("id") or bot.get("token") or "").strip()
        for bot in bots if isinstance(bot, dict)
    } - {
        str(bot.get("id") or bot.get("token") or "").strip()
        for bot in new_bots
    }
    still_bound = sorted(removed_ids & _bound_qq_bot_ids())
    if still_bound:
        return JSONResponse({"ok": False, "msg": "仍有 QQ 群绑定以下 Bot，请先改绑：" + "、".join(still_bound)}, status_code=400)
    old_credentials = [
        (str(bot.get("id") or bot.get("token") or "").strip(), str(bot.get("secret") or ""), bot.get("enabled", True))
        for bot in bots if isinstance(bot, dict)
    ]
    new_credentials = [
        (str(bot.get("id") or bot.get("token") or "").strip(), str(bot.get("secret") or ""), bot.get("enabled", True))
        for bot in new_bots if isinstance(bot, dict)
    ]
    restart_required = old_credentials != new_credentials
    names_changed = old_names != new_names
    if names_changed:
        try:
            _write_qq_bot_names(new_names)
        except Exception as exc:
            _log("保存 QQ Bot 名称失败: %s" % exc)
            return JSONResponse({"ok": False, "msg": "保存 QQ Bot 名称失败"}, status_code=500)
    # 仅凭据变化时才改写 .env.prod 并要求重启；界面别名单独保存。
    if restart_required:
        try:
            _write_qq_bots(new_bots, lines, line_idx, end_idx)
        except Exception as exc:
            _log("写入 .env.prod 失败: %s" % exc)
            if names_changed:
                try:
                    _write_qq_bot_names(old_names)
                except Exception as rollback_exc:
                    _log("回滚 QQ Bot 名称失败: %s" % rollback_exc)
            try:
                if os.path.exists(ENV_PROD + ".tmp"):
                    os.remove(ENV_PROD + ".tmp")
            except Exception:
                pass
            return JSONResponse({"ok": False, "msg": "保存 QQ Bot 配置失败"}, status_code=500)
    _log("QQ Bot 配置已更新（数量=%s）" % len(new_bots))
    public_bots = _public_qq_bots(new_bots, new_names)
    return {
        "ok": True,
        "appid": public_bots[0]["appid"] if public_bots else "",
        "bot_ids": [item["appid"] for item in public_bots],
        "bots": public_bots,
        "restart_required": restart_required,
    }


@app.post("/api/bot/qq-config")
async def api_bot_qq_config_save(request: Request):
    """保存 QQ Bot 列表到 .env.prod，绝不返回或记录 AppSecret。"""
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if not isinstance(data, dict):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    return await run_in_thread_to_completion(_save_qq_bot_config, data)


@app.get("/api/bot/discord-config")
def api_bot_discord_config():
    """返回当前 Discord Bot 是否已配置 Token。

    只返回 configured 布尔，绝不返回 Discord Token 内容。"""
    parsed = _read_discord_bots()
    if parsed is None:
        return {"ok": False, "msg": "无法读取 .env.prod 的 DISCORD_BOTS 配置"}
    bots, _line_idx, _lines, _end = parsed
    entries = [{"id": str(index), "configured": discord_ready(bot), "enabled": bot.get("enabled", True)}
               for index, bot in enumerate(bots) if isinstance(bot, dict) and discord_ready(bot)]
    revision = hashlib.sha256(json.dumps(bots, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    return {"ok": True, "configured": any(item["enabled"] for item in entries), "entries": entries, "revision": revision}


def _save_discord_bot_config(data):
    if "entries" in data:
        with _ENV_WRITE_LOCK:
            parsed = _read_discord_bots()
            if parsed is None:
                return JSONResponse({"ok": False, "msg": "无法读取 Discord Bot 配置"}, status_code=400)
            bots, line_idx, lines, end_idx = parsed
            revision = hashlib.sha256(json.dumps(bots, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
            if data.get("revision") != revision:
                return JSONResponse({"ok": False, "msg": "配置已变化，请重新打开窗口"}, status_code=409)
            entries = data["entries"]
            if not isinstance(entries, list) or len(entries) > 20:
                return JSONResponse({"ok": False, "msg": "Discord Bot 列表无效"}, status_code=400)
            prepared, seen = [], set()
            for entry in entries:
                if not isinstance(entry, dict) or not isinstance(entry.get("enabled"), bool) or not isinstance(entry.get("token"), str):
                    return JSONResponse({"ok": False, "msg": "Discord Bot 配置格式无效"}, status_code=400)
                ident, token = entry.get("id", ""), entry["token"].strip()
                if not isinstance(ident, str) or (ident and (not ident.isdigit() or int(ident) >= len(bots) or ident in seen)):
                    return JSONResponse({"ok": False, "msg": "Discord Bot 标识无效"}, status_code=400)
                if ident: seen.add(ident)
                bot = dict(bots[int(ident)]) if ident else {}
                if token: bot["token"] = token
                if not discord_ready(bot) or len(str(bot["token"])) > 4096 or any(c in str(bot["token"]) for c in "\r\n'"):
                    return JSONResponse({"ok": False, "msg": "请填写有效的 Discord Token"}, status_code=400)
                bot["enabled"] = entry["enabled"]
                prepared.append(bot)
            tokens = [bot["token"] for bot in prepared]
            if len(set(tokens)) != len(tokens):
                return JSONResponse({"ok": False, "msg": "Discord Token 不能重复"}, status_code=400)
            try:
                _write_discord_bots(prepared, lines, line_idx, end_idx)
            except Exception:
                return JSONResponse({"ok": False, "msg": "保存 Discord Bot 配置失败"}, status_code=500)
            return {"ok": True}
    new_token = str(data.get("token") or "").strip()
    parsed = _read_discord_bots()
    if parsed is None:
        return JSONResponse({"ok": False, "msg": "无法读取 .env.prod 的 DISCORD_BOTS 配置"}, status_code=400)
    bots, line_idx, lines, end_idx = parsed
    bot0 = bots[0]
    if new_token:
        bot0["token"] = new_token
    # 原子写回 .env.prod；绝不创建含 Token 的持久化备份。
    # 失败时清理 .tmp 并返回失败（不重启 Bot），磁盘上旧 .env.prod 保持不变。
    try:
        _write_discord_bots(bots, lines, line_idx, end_idx)
    except Exception as exc:
        _log("写入 .env.prod 失败: %s" % exc)
        try:
            if os.path.exists(ENV_PROD + ".tmp"):
                os.remove(ENV_PROD + ".tmp")
        except Exception:
            pass
        return JSONResponse({"ok": False, "msg": "保存 Discord Bot 配置失败"}, status_code=500)
    _log("Discord Bot 配置已更新")
    return {"ok": True}


@app.post("/api/bot/discord-config")
async def api_bot_discord_config_save(request: Request):
    """保存新的 Discord Bot Token 到 .env.prod；Token 不会回传。"""
    try:
        data = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if not isinstance(data, dict):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    return await run_in_thread_to_completion(_save_discord_bot_config, data)


@app.post("/api/panel/restart")
def api_panel_restart():
    """Restart the desktop process through a separate worker."""
    worker = os.path.join(BASE_DIR, "restart_worker.pyw")
    if COMPILED:
        worker = os.path.join(PROJECT_ROOT, "WRelay.Restart.exe")
    if not os.path.exists(worker):
        return {"ok": False, "msg": "缺少重启组件，请重新安装 WRelay"}
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    env = os.environ.copy()
    args = ([worker] if COMPILED else [sys.executable, worker]) + ["--show-window"]
    if AUTOSTART_FLAG in sys.argv:
        args.append(AUTOSTART_FLAG)
    try:
        if os.name == "nt":
            # Let the replacement request foreground while this user-initiated
            # desktop process still owns the foreground window.
            try:
                import ctypes
                ctypes.windll.user32.AllowSetForegroundWindow(0xFFFFFFFF)
            except (AttributeError, OSError):
                pass
        subprocess.Popen(
            args,
            cwd=PROJECT_ROOT,
            creationflags=flags,
            env=env,
        )
    except Exception as exc:
        _log("重启面板 worker 启动失败: %s" % exc)
        return {"ok": False, "msg": localize_user_error(f"启动重启进程失败: {exc}", "启动重启进程失败")}
    _log("面板重启：worker 已拉起，本进程 2 秒后退出")
    # Let the desktop bridge return before closing the current process.
    callback = DESKTOP_RESTART_CALLBACK or (lambda: os._exit(0))
    threading.Timer(2.0, callback).start()
    return {"ok": True, "msg": "面板正在重启，请稍候"}


@app.get("/api/bot/loglevel")
def api_bot_loglevel():
    return {"ok": True, "level": current_log_level()}


def _set_bot_loglevel(level):
    try:
        atomic_write_json(
            RUNTIME_LEVEL_FILE,
            {"level": level},
            indent=2,
        )
    except Exception as exc:
        _log("设置日志级别失败: %s" % exc)
        return {"ok": False, "msg": "写入失败"}
    _log("日志级别 -> %s" % level)
    return {"ok": True, "level": level}


@app.post("/api/bot/loglevel")
async def api_bot_loglevel_set(request: Request):
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    if not isinstance(body, dict):
        return JSONResponse({"ok": False, "msg": "数据格式错误"}, status_code=400)
    level = str(body.get("level", "")).upper()
    if level not in ("DEBUG", "INFO", "WARNING", "ERROR"):
        return JSONResponse({"ok": False, "msg": "无效的日志级别"}, status_code=400)
    return await run_in_thread_to_completion(_set_bot_loglevel, level)


@app.post("/api/bot/log/clear")
def api_bot_log_clear():
    try:
        with open(BOT_LOG, "w", encoding="utf-8"):
            pass
        _log("清空机器人日志")
        return {"ok": True}
    except Exception as exc:
        return {"ok": False, "msg": localize_user_error(exc)}


# ---------------- 离线补发（转发到 bot 18082） ----------------
# _backfill_seq：补发/清除成功一次递增一次，前端轮询 /api/status
# 发现变化后立即刷新待补发数量（否则最长 5 分钟才更新）。
_backfill_seq = 0


@app.get("/api/backfill/pending")
def api_backfill_pending(bot_id: str = ""):
    running = bot_status()["running"]
    if not running:
        return {"ok": False, "running": False, "msg": "机器人未运行"}
    data = bot_api_get("/api/backfill/pending", bot_id=bot_id)
    if data is None:
        return {"ok": False, "running": True, "msg": "bot 接口不可用"}
    data["running"] = True
    return data


@app.post("/api/backfill/run")
def api_backfill_run(bot_id: str = ""):
    global _backfill_seq
    if not bot_status()["running"]:
        return {"ok": False, "msg": "机器人未运行"}
    data = bot_api_post("/api/backfill/run", bot_id=bot_id)
    if data is None:
        return {"ok": False, "msg": "bot 接口不可用"}
    if data.get("ok"):
        _backfill_seq += 1
    return data


@app.post("/api/backfill/clear")
def api_backfill_clear(bot_id: str = ""):
    global _backfill_seq
    if not bot_status()["running"]:
        return {"ok": False, "msg": "机器人未运行"}
    data = bot_api_post("/api/backfill/clear", bot_id=bot_id)
    if data is None:
        return {"ok": False, "msg": "bot 接口不可用"}
    if data.get("ok"):
        _backfill_seq += 1
    return data


# ---------------- X RSS 运行状态（代理到 bot 18082） ----------------
@app.get("/api/xrss/status")
def api_xrss_status(bot_id: str = ""):
    """X → QQ 页状态卡片数据源：bot 未运行直接返回未运行，
    避免前端把「bot 停止」误判成 X RSS 的其他状态"""
    if not bot_status()["running"]:
        return {"ok": False, "bot_running": False}
    data = bot_api_get("/api/x-rss/status", bot_id=bot_id)
    if data is None:
        return {"ok": False, "bot_running": True, "msg": "bot 接口不可用"}
    data["bot_running"] = True
    return data


@app.get("/api/bilibili/status")
def api_bilibili_status(bot_id: str = ""):
    """代理 bot 的 Bilibili RSS 运行状态。"""
    if not bot_status()["running"]:
        return {"ok": False, "bot_running": False}
    data = bot_api_get("/api/bilibili/status", bot_id=bot_id)
    if data is None:
        return {"ok": False, "bot_running": True, "msg": "bot 接口不可用"}
    data["bot_running"] = True
    return data


@app.get("/api/youtube/status")
def api_youtube_status(bot_id: str = ""):
    """代理 bot 的 YouTube RSS 运行状态。"""
    if not bot_status()["running"]:
        return {"ok": False, "bot_running": False}
    data = bot_api_get("/api/youtube/status", bot_id=bot_id)
    if data is None:
        return {"ok": False, "bot_running": True, "msg": "bot 接口不可用"}
    data["bot_running"] = True
    return data


@app.get("/api/steam/status")
def api_steam_status(bot_id: str = ""):
    if not bot_status()["running"]:
        return {"ok": False, "bot_running": False}
    data = bot_api_get("/api/steam/status", bot_id=bot_id)
    if not isinstance(data, dict):
        return {"ok": False, "bot_running": True, "last_error": "机器人状态接口不可用"}
    data["bot_running"] = True
    return data


@app.post("/api/steam/clear-paused")
def api_steam_clear_paused(bot_id: str = ""):
    if not bot_status()["running"]:
        return {"ok": False, "msg": "请先启动机器人"}
    return bot_api_post("/api/steam/clear-paused", bot_id=bot_id) or {"ok": False, "msg": "机器人接口不可用"}


@app.get("/api/channel-names")
def api_channel_names(bot_id: str = ""):
    """代理 bot 的频道真实名称接口（bot 离线时返回空映射）"""
    if not bot_status()["running"]:
        return {"ok": False, "running": False, "names": {}}
    data = bot_api_get("/api/channel-names", bot_id=bot_id)
    if data is None:
        return {"ok": False, "running": True, "names": {}}
    data["running"] = True
    return data


@app.get("/api/channels/audit")
def api_channels_audit(bot_id: str = ""):
    """代理 bot 的频道权限快照接口（读取上次扫描结果）"""
    if not bot_status()["running"]:
        return {"ok": False, "running": False, "audit": {}}
    data = bot_api_get("/api/channels/audit", bot_id=bot_id)
    if data is None:
        return {"ok": False, "running": True, "audit": {}}
    data["running"] = True
    return data


@app.post("/api/channels/refresh")
def api_channels_refresh(bot_id: str = ""):
    """代理 bot 的频道权限刷新接口（重新扫描并更新记录，耗时较长）"""
    if not bot_status()["running"]:
        return {"ok": False, "msg": "机器人未运行"}
    data = bot_api_post("/api/channels/refresh", timeout=120, bot_id=bot_id)
    if data is None:
        return {"ok": False, "msg": "bot 接口不可用"}
    return data


def _notify_maintenance(alert_id, message, bot_ids=None):
    import urllib.request
    try:
        payload = {"id": alert_id, "message": message}
        if bot_ids is not None:
            payload["bot_ids"] = list(bot_ids)
        request = urllib.request.Request(BOT_API_BASE + "/api/maintenance/alert",
            data=json.dumps(payload).encode("utf-8"),
            headers={"X-WRelay-Token": PANEL_TOKEN, "Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(request, timeout=10) as response:
            return json.load(response)
    except Exception:
        return None


def _maintenance_profile_ids():
    from plugins.bot_profiles import ids
    return ids(SETTINGS_FILE)


_maintenance = MaintenanceService(
    _backup_service, DATA_DIR, bot_api_get, _notify_maintenance, _log,
    profile_ids=_maintenance_profile_ids,
)


@app.get("/api/maintenance/ping")
def api_maintenance_ping():
    return {"ok": True}


@app.get("/api/maintenance/status")
def api_maintenance_status():
    return _maintenance.status()


@app.get("/api/maintenance/backups")
def api_maintenance_backups():
    with _maintenance.lock:
        return {"ok": True, "backups": _maintenance.list_backups()}


@app.post("/api/maintenance/settings")
async def api_maintenance_settings(request: Request):
    data = await request.json()
    if not isinstance(data, dict) or type(data.get("enabled")) is not bool:
        return JSONResponse({"ok": False, "msg": "自动备份开关无效"}, status_code=400)
    await asyncio.to_thread(_maintenance.set_enabled, data["enabled"])
    return {"ok": True}


@app.post("/api/maintenance/backup")
def api_maintenance_backup():
    try:
        return {"ok": True, "name": _maintenance.backup_now()}
    except Exception:
        return JSONResponse({"ok": False, "msg": "备份校验失败，请检查数据文件或磁盘空间，原有备份已保留"}, status_code=400)


def _restore_automatic_backup(name):
    with _maintenance.lock, _BOT_CONTROL_LOCK:
        try:
            payload = _maintenance.read_backup(name)
        except Exception:
            return JSONResponse({"ok": False, "msg": "备份不存在或校验失败，未修改当前数据"}, status_code=400)
        was_running = bool(bot_status()["running"])
        if was_running:
            stopped = stop_bot()
            if not stopped.get("ok"):
                return {"ok": False, "msg": "机器人未能停止，未开始恢复"}
        try:
            result = _restore_backup_payload(payload, True, True)
        except Exception:
            if was_running:
                start_bot()
            raise
        if isinstance(result, dict) and result.get("ok"):
            if was_running:
                restarted = start_bot()
                if not restarted.get("ok"):
                    result["msg"] += "；机器人未能重新启动，请点击启动"
        elif was_running:
            # Rollback failure requires inspection; do not overwrite uncertain data.
            if getattr(result, "status_code", 500) < 500 or "当前文件已恢复到操作前状态".encode("utf-8") in getattr(result, "body", b""):
                start_bot()
        return result


@app.post("/api/maintenance/restore")
async def api_maintenance_restore(request: Request):
    data = await request.json()
    if not isinstance(data, dict) or data.get("confirmed") is not True or not isinstance(data.get("name"), str):
        return JSONResponse({"ok": False, "msg": "恢复需要选择备份并确认"}, status_code=400)
    return await run_in_thread_to_completion(_restore_automatic_backup, data["name"])


# ---------------- 静态页面 ----------------
from panel.onboarding_api import install_onboarding
install_onboarding(app, globals())

def main():
    global _want_running
    autostart = AUTOSTART_FLAG in sys.argv
    _log("桌面管理启动 autostart=%s" % autostart)

    # 转发组磁盘一次性迁移（旧配置生成默认组）；失败不阻断启动，
    # bot 侧 plugins/config.py 仍会内存归一化兜底路由
    try:
        migrate_forwarding_groups()
    except Exception as exc:
        _log("转发组迁移失败: %s" % exc)

    # 只清理可确认已退出或不是项目 Python 的 PID；权限不足时保留，避免误启第二个实例。
    pid = read_pid()
    if pid:
        identity_status = _process_manager().process_identity_status(pid)
        if identity_status is False:
            clear_pid()
            _log("清理过期 bot.pid: %s" % pid)
        elif identity_status is None:
            _log("无法验证机器人 PID %s，保留 PID 以避免重复启动；请使用相同 Windows 权限运行管理面板" % pid)

    # 面板接管时若机器人已在运行，视为期望运行：看门狗继续守护，崩溃后自动拉起
    if bot_status()["running"]:
        _want_running = True
        _save_running_intent()
    # 看门狗：面板期望机器人运行时，崩溃/被杀后自动拉起
    threading.Thread(target=_watchdog_loop, daemon=True).start()

    _maintenance.start()
    if "--recover-desktop" in sys.argv and running_intent():
        _want_running = True
        threading.Thread(target=_ensure_bot_running, daemon=True).start()
    elif autostart and RESTART_FLAG not in sys.argv:
        threading.Thread(target=_ensure_bot_running, daemon=True).start()


if __name__ == "__main__":
    import desktop_app
    desktop_app.main()
