"""Targeted version-skew checks; no real bot or user configuration is modified."""
import importlib.machinery
import importlib.util
import asyncio
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError, URLError
import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from plugins import runtime_identity

stdout, stderr = sys.stdout, sys.stderr
path = ROOT / "panel" / "管理面板.pyw"
spec = importlib.util.spec_from_file_location(
    "runtime_identity_panel", path,
    loader=importlib.machinery.SourceFileLoader("runtime_identity_panel", str(path)),
)
panel = importlib.util.module_from_spec(spec)
spec.loader.exec_module(panel)
sys.stdout, sys.stderr = stdout, stderr
panel._log = lambda *args: None


def expect_blocked():
    try:
        panel._ensure_bot_code_compatible()
    except panel.BotCodeCompatibilityError:
        return
    raise AssertionError("unsafe configuration write was allowed")


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    (root / "plugins").mkdir()
    (root / "bot.py").write_text("bot", encoding="utf-8")
    module = root / "plugins" / "a.py"
    module.write_text("old", encoding="utf-8")
    with patch.object(runtime_identity, "PROJECT_ROOT", root), patch.object(runtime_identity, "COMPILED", False):
        first = runtime_identity.code_identity()
        module.write_text("new", encoding="utf-8")
        assert first != runtime_identity.code_identity()
        module.unlink()
        (root / "bot.py").unlink()
        assert runtime_identity.code_identity() == ""

with patch.object(panel, "STARTUP_CODE_IDENTITY", "new"):
    with patch.object(panel, "bot_status", return_value={"running": False}), \
         patch.object(panel, "_read_bot_code_identity", side_effect=AssertionError("stopped bot probed")):
        panel._ensure_bot_code_compatible()
    with patch.object(panel, "bot_status", return_value={"running": True, "verified": False}):
        expect_blocked()
    with patch.object(panel, "bot_status", return_value={"running": True}), \
         patch.object(panel, "_read_bot_code_identity", return_value=None), \
         patch.object(panel, "restart_bot", side_effect=AssertionError("unknown bot restarted")):
        expect_blocked()
    with patch.object(panel, "bot_status", return_value={"running": True}), \
         patch.object(panel, "_read_bot_code_identity", return_value="new"), \
         patch.object(panel, "restart_bot", side_effect=AssertionError("current bot restarted")):
        panel._ensure_bot_code_compatible()
    for old in ("legacy", "old"):
        with patch.object(panel, "bot_status", return_value={"running": True}), \
             patch.object(panel, "_read_bot_code_identity", side_effect=[old, "new"]), \
             patch.object(panel, "restart_bot", return_value={"ok": True}) as restart:
            panel._ensure_bot_code_compatible()
            restart.assert_called_once()
    with patch.object(panel, "bot_status", return_value={"running": True}), \
         patch.object(panel, "_read_bot_code_identity", return_value="old"), \
         patch.object(panel, "restart_bot", return_value={"ok": False, "msg": "failed"}):
        expect_blocked()
    with patch.object(panel, "_ensure_bot_code_compatible", side_effect=panel.BotCodeCompatibilityError("blocked")), \
         patch.object(panel, "_save_settings_unchecked") as save:
        try:
            panel.save_settings({})
        except panel.BotCodeCompatibilityError:
            pass
        else:
            raise AssertionError("failed compatibility check did not block save")
        save.assert_not_called()

with patch("urllib.request.urlopen", side_effect=HTTPError("url", 404, "missing", {}, None)):
    assert panel._read_bot_code_identity() == "legacy"
with patch("urllib.request.urlopen", side_effect=URLError("offline")):
    assert panel._read_bot_code_identity() is None


async def check_error_response():
    transport = httpx.ASGITransport(app=panel.app)
    with patch.object(panel, "_load_settings_snapshot", return_value=({"backfill_enabled": False}, "rev")), \
         patch.object(panel, "_validate_settings", return_value=None), \
         patch.object(panel, "_ensure_bot_code_compatible", side_effect=panel.BotCodeCompatibilityError("版本不可用")), \
         patch.object(panel, "_save_settings_unchecked") as save:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            response = await client.post("/api/settings/backfill-toggle", json={"backfill_enabled": True},
                                         headers={"X-WRelay-Token": panel.PANEL_TOKEN})
        assert response.status_code == 503
        assert response.json() == {"ok": False, "msg": "版本不可用"}
        save.assert_not_called()


asyncio.run(check_error_response())

print("PASS - runtime identities, legacy restart and fail-closed configuration saves")
