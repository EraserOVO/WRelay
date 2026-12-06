"""Isolated checks for desktop release lookup and installer selection."""
import json
import importlib.util
from importlib.machinery import SourceFileLoader
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from panel import update_release


class Response:
    def __init__(self, body=b"", url="https://github.com/EraserOVO/WRelay/releases/tag/v1.2.3"):
        self.body, self.url = body, url

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def read(self):
        return self.body

    def geturl(self):
        return self.url


class UpdateReleaseTests(unittest.TestCase):
    def test_versions_and_installer_selection(self):
        self.assertEqual(update_release._version_key("v1.2.0"), (1, 2))
        self.assertIsNone(update_release._version_key("invalid"))
        release = {"assets": [
            {"name": "WRelay-Test-Setup.exe", "browser_download_url": "https://example.invalid/test", "size": 10},
            {"name": "WRelay-Setup.exe", "browser_download_url": "https://example.invalid/release", "size": 20},
        ]}
        self.assertEqual(update_release._pick_installer_asset(release), ("WRelay-Setup.exe", "https://example.invalid/release", 20))

    def test_api_and_rate_limit_fallback(self):
        release = {"tag_name": "v1.2.3", "assets": []}
        with mock.patch("urllib.request.urlopen", return_value=Response(json.dumps(release).encode())):
            self.assertEqual(update_release._fetch_latest_release("1.0"), release)
        assets = b'<a href="/EraserOVO/WRelay/releases/download/v1.2.3/WRelay-Setup.exe">setup</a>'
        rate_limit = HTTPError("https://api.github.com", 403, "limited", {}, None)
        with mock.patch("urllib.request.urlopen", side_effect=[rate_limit, Response(), Response(assets)]):
            result = update_release._fetch_latest_release("1.0", include_assets=True)
        self.assertEqual(result["tag_name"], "v1.2.3")
        self.assertEqual(update_release._pick_installer_asset(result)[0], "WRelay-Setup.exe")

    def test_reject_foreign_release_redirect(self):
        with mock.patch("urllib.request.urlopen", return_value=Response(url="https://example.invalid/releases/tag/v1")):
            with self.assertRaises(ValueError):
                update_release._latest_release_from_page("1.0")

    def test_panel_update_check_uses_extracted_helpers(self):
        import plugins.paths as paths
        panel_path = Path(__file__).resolve().parents[1] / "panel" / "管理面板.pyw"
        spec = importlib.util.spec_from_file_location("update_test_panel", panel_path,
            loader=SourceFileLoader("update_test_panel", str(panel_path)))
        panel = importlib.util.module_from_spec(spec)
        old_stdout, old_stderr = sys.stdout, sys.stderr
        with tempfile.TemporaryDirectory(prefix="wrelay_update_test_") as directory, \
                mock.patch.object(paths, "DATA_DIR", Path(directory)):
            try:
                spec.loader.exec_module(panel)
            finally:
                sys.stdout, sys.stderr = old_stdout, old_stderr
            try:
                release = {"tag_name": "v2.0", "html_url": "https://github.com/EraserOVO/WRelay/releases/tag/v2.0",
                           "assets": [{"name": "WRelay-Setup.exe", "browser_download_url": "https://example.invalid/setup", "size": 12}]}
                with mock.patch.object(panel, "_application_version", return_value="1.0"), \
                        mock.patch.object(panel, "_fetch_latest_release", return_value=release):
                    result = panel.api_app_update_check()
                self.assertTrue(result["ok"] and result["update_available"] and result["downloadable"])
                self.assertEqual(result["latest_version"], "2.0")
            finally:
                panel._panel_log._file.close()


if __name__ == "__main__":
    unittest.main()
