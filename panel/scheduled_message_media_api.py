"""Scheduled-message media upload and preview endpoints."""

import json
from urllib.parse import unquote

from fastapi import Request
from fastapi.responses import JSONResponse, Response

from plugins.json_io import run_in_thread_to_completion
from plugins.scheduled_message_media import (
    SCHEDULED_ATTACHMENT_MAX_BYTES,
    decode_scheduled_image_data,
    prune_unreferenced_attachments,
    read_scheduled_attachment,
    save_scheduled_attachment,
)


def register_routes(app):
    @app.post("/api/scheduled-message-media")
    async def upload_scheduled_message_media(request: Request):
        declared = request.headers.get("content-length")
        if declared:
            try:
                if int(declared) > SCHEDULED_ATTACHMENT_MAX_BYTES:
                    return JSONResponse({"ok": False, "msg": "单个媒体文件不能超过 30 MiB"}, status_code=413)
            except ValueError:
                return JSONResponse({"ok": False, "msg": "上传长度无效"}, status_code=400)
        filename = unquote(request.headers.get("x-file-name", ""))
        if not filename:
            return JSONResponse({"ok": False, "msg": "缺少文件名"}, status_code=400)
        chunks = bytearray()
        async for chunk in request.stream():
            if len(chunks) + len(chunk) > SCHEDULED_ATTACHMENT_MAX_BYTES:
                return JSONResponse({"ok": False, "msg": "单个媒体文件不能超过 30 MiB"}, status_code=413)
            chunks.extend(chunk)
        try:
            descriptor = await run_in_thread_to_completion(
                save_scheduled_attachment,
                bytes(chunks),
                filename,
                request.headers.get("content-type", ""),
            )
        except (OSError, ValueError) as exc:
            return JSONResponse({"ok": False, "msg": str(exc)}, status_code=400)
        try:
            from plugins.config import load_settings
            current = await run_in_thread_to_completion(load_settings)
            await run_in_thread_to_completion(
                prune_unreferenced_attachments,
                current.get("scheduled_message") if isinstance(current, dict) else None,
                7 * 24 * 60 * 60,
            )
        except Exception:
            # Upload should still succeed if best-effort orphan cleanup cannot read configuration.
            pass
        return {"ok": True, "attachment": descriptor}

    @app.get("/api/scheduled-message-media/{attachment_id}")
    async def get_scheduled_message_media(attachment_id: str):
        try:
            data, _kind, mime_type = await run_in_thread_to_completion(
                read_scheduled_attachment,
                attachment_id,
            )
        except (OSError, ValueError) as exc:
            return JSONResponse({"ok": False, "msg": str(exc)}, status_code=404)
        return Response(
            content=data,
            media_type=mime_type,
            headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"},
        )

    @app.post("/api/scheduled-message-preview")
    async def preview_scheduled_message(request: Request):
        try:
            raw = await request.body()
            if len(raw) > 4 * 1024 * 1024:
                return JSONResponse({"ok": False, "code": "preview_too_large"}, status_code=413)
            payload = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return JSONResponse({"ok": False, "code": "invalid_preview_request"}, status_code=400)
        if not isinstance(payload, dict) or not isinstance(payload.get("message"), dict):
            return JSONResponse({"ok": False, "code": "invalid_preview_request"}, status_code=400)

        message = payload["message"]
        title = message.get("title", "")
        content = message.get("content", "")
        if not isinstance(title, str) or len(title) > 200 or "\n" in title or "\r" in title:
            return JSONResponse({"ok": False, "code": "invalid_preview_request"}, status_code=400)
        if not isinstance(content, str) or len(content) > 20000:
            return JSONResponse({"ok": False, "code": "invalid_preview_request"}, status_code=400)

        try:
            from nonebot.adapters.qq import MessageSegment
            from plugins.config import get_image_card_options
            from plugins.message_card import CardSource, render_configured_card

            options = await run_in_thread_to_completion(get_image_card_options)
            options["image_card_show_link_qr"] = options.get("scheduled_image_card_show_link_qr", options.get("image_card_show_link_qr", True))
            if not options.get("image_card_enabled", True):
                return JSONResponse({"ok": False, "code": "image_cards_disabled"}, status_code=409)

            text_parts = []
            if title.strip():
                text_parts.append(MessageSegment.text(title.strip() + "\n"))
            if content:
                text_parts.append(MessageSegment.text(content))

            media_items = []
            if message.get("attachment_id") and message.get("attachment_type") == "image":
                image_data, _attachment_type, mime_type = await run_in_thread_to_completion(
                    read_scheduled_attachment,
                    message["attachment_id"],
                    "image",
                    message.get("attachment_mime") or None,
                    message.get("attachment_size") or None,
                )
                extension = {"image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp"}[mime_type]
                media_items.append({
                    "kind": "定时图片",
                    "url": "",
                    "segment": MessageSegment.file_image(
                        image_data,
                        message.get("attachment_name") or "scheduled-message" + extension,
                    ),
                })
            elif message.get("image_data"):
                image_data, mime_type = decode_scheduled_image_data(message["image_data"])
                extension = {"image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif", "image/webp": ".webp"}[mime_type]
                media_items.append({
                    "kind": "定时图片",
                    "url": "",
                    "segment": MessageSegment.file_image(
                        image_data,
                        message.get("image_name") or "scheduled-message" + extension,
                    ),
                })

            _text_parts, rendered_media = await render_configured_card(
                CardSource("WRelay", title.strip() or "定时消息", subtitle_only=not bool(title.strip()), header_metadata="定时消息"),
                options,
                text_parts,
                text_parts,
                media_items,
                header_parts=1 if title.strip() else 0,
            )
            pages = []
            for item in rendered_media:
                if not isinstance(item, dict):
                    continue
                segment = item.get("segment")
                image = (getattr(segment, "data", None) or {}).get("content")
                if item.get("kind") == "转发卡片" and getattr(segment, "type", "") == "file_image" and isinstance(image, bytes):
                    pages.append(image)
            if not pages:
                return JSONResponse({"ok": False, "code": "no_image_card"}, status_code=422)
            return Response(
                content=pages[0],
                media_type="image/gif" if pages[0].startswith((b"GIF87a", b"GIF89a")) else "image/png",
                headers={
                    "X-WRelay-Preview-Pages": str(len(pages)),
                    "X-Content-Type-Options": "nosniff",
                    "Cache-Control": "no-store",
                },
            )
        except (OSError, ValueError, KeyError):
            return JSONResponse({"ok": False, "code": "invalid_preview_media"}, status_code=400)

