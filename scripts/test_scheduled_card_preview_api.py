"""Exercise scheduled previews across the desktop bridge's event loops."""
import asyncio
import sys
import time
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from card_font_support import builtin_card_fonts

from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from panel.scheduled_message_media_api import register_routes
from plugins import message_card


app = FastAPI()
register_routes(app)
original_render = message_card._render


def slow_render(*args, **kwargs):
    time.sleep(0.1)
    return original_render(*args, **kwargs)


async def previews():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        responses = await asyncio.gather(*(
            client.post("/api/scheduled-message-preview", json={"message": {"content": "定时正文"}})
            for _ in range(3)
        ))
    for response in responses:
        assert response.status_code == 200, response.text
        assert response.content.startswith(b"\x89PNG\r\n\x1a\n")


async def qr_preview(forward_qr, scheduled_qr):
    options = {"image_card_enabled": True, "image_card_show_link_qr": forward_qr,
               "scheduled_image_card_show_link_qr": scheduled_qr}
    with patch("plugins.config.get_image_card_options", return_value=options), \
         patch.object(message_card, "_link_qr", wraps=message_card._link_qr) as render_qr:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.post("/api/scheduled-message-preview", json={"message": {"content": "查看 https://example.com/page"}})
        assert response.status_code == 200
        assert render_qr.call_count == int(scheduled_qr)


with builtin_card_fonts():
    with patch.object(message_card, "_render", slow_render), patch(
        "plugins.config.get_image_card_options", return_value={"image_card_enabled": True}
    ):
        asyncio.run(previews())
        asyncio.run(previews())
    asyncio.run(qr_preview(True, False))
    asyncio.run(qr_preview(False, True))
print("PASS - scheduled previews across event loops and independent QR settings")
