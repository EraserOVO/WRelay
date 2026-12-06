"""GitHub release lookup and installer selection for the desktop updater."""

import json
import re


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
