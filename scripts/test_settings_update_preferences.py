"""检查当前应用更新界面和桌面端更新接入，不访问真实更新服务。"""
from html.parser import HTMLParser
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "panel" / "web"


class Ids(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids[attrs["id"]] = (tag, attrs)


html = (WEB / "index.html").read_text(encoding="utf-8")
app = (WEB / "app.js").read_text(encoding="utf-8")
startup = (WEB / "panel-startup.js").read_text(encoding="utf-8")
parser = Ids()
parser.feed(html)
for name in ("applicationModal", "applicationModalVersion", "updateLatestStatus", "updateStatus", "btnInstallUpdate", "btnOnboarding"):
    assert name in parser.ids, name
assert "hidden" in parser.ids["btnInstallUpdate"][1]
for name in ("btnAutoUpdateCheck", "btnCheckUpdates", "updateGroupContent", "updateDetail"):
    assert name not in parser.ids, name
assert "const UPDATE_POLL_INTERVAL_MS = 6 * 60 * 60 * 1000" in app
assert "void resumeUpdateProgressIfRunning().finally(function () { void checkForUpdates(); });" in startup
assert "setInterval(function () { void checkForUpdates(); }, UPDATE_POLL_INTERVAL_MS)" in startup
assert '[button => button.id === "btnInstallUpdate", () => runUpdateAction()]' in app
node = shutil.which("node")
if node:
    subprocess.run([node, str(ROOT / "scripts" / "test_app_update.js")], check=True, timeout=15)
else:
    print("SKIP - Node.js 未安装，跳过更新逻辑模拟测试")
print("PASS - 应用更新界面及桌面轮询接入")
