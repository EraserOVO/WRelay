"""Immutable identity of the bot code visible when a process starts."""
import hashlib

from plugins.paths import COMPILED, PROJECT_ROOT


def code_identity():
    digest = hashlib.sha256()
    try:
        if COMPILED:
            paths = [PROJECT_ROOT / "build-info.json"]
        else:
            paths = [PROJECT_ROOT / "bot.py"] + sorted((PROJECT_ROOT / "plugins").glob("*.py"))
        for path in paths:
            digest.update(path.name.encode("utf-8") + b"\0")
            digest.update(path.read_bytes())
        return digest.hexdigest()
    except OSError:
        return ""


STARTUP_CODE_IDENTITY = code_identity()
