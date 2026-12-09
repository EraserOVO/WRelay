"""Render filtered forward content into WRelay PNG cards off the event loop."""

import asyncio
from collections import OrderedDict
from dataclasses import dataclass
from decimal import Decimal
from functools import lru_cache
from io import BytesIO
import math
import os
from pathlib import Path
import re
from threading import BoundedSemaphore, get_ident
from time import monotonic
from urllib.parse import urlsplit

from loguru import logger

from plugins.json_io import run_in_thread_to_completion
from plugins.paths import PROJECT_ROOT


WIDTH, PAD, RADIUS = 760, 33, 18
CONTENT = WIDTH - 2 * PAD
MAX_PAGE_HEIGHT = 2560
MAX_PAGES = 6
MAX_PNG_BYTES = 6 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000
# Animation is deliberately bounded: a complex input falls back to original media.
MAX_ANIMATIONS = 4
MAX_ANIMATION_BYTES = 6 * 1024 * 1024
MAX_ANIMATION_PIXELS = 8_000_000
MAX_ANIMATION_DURATION = 3000
MAX_ANIMATION_FRAMES = 20
MAX_ANIMATION_RENDER_PIXELS = 20_000_000
MAX_ANIMATION_SECONDS = 12
AVATAR_GAP = 13
AVATAR_HOSTS = {
    "Discord": ("cdn.discordapp.com", "media.discordapp.net"),
    "X": ("pbs.twimg.com",),
    "Bilibili": ("hdslb.com",),
    "YouTube": ("ytimg.com", "ggpht.com", "googleusercontent.com"),
    "QQ": ("qlogo.cn",),
    "Steam": ("steamstatic.com",),
}
_avatar_cache = OrderedDict()
_render_slots = BoundedSemaphore(2)


def _run_limited(func, *args, **kwargs):
    with _render_slots:
        return func(*args, **kwargs)


@dataclass(frozen=True)
class CardSource:
    platform: str
    author: str
    detail: str = ""
    url: str = ""
    avatar_url: str = ""
    box_numbered_lines: bool = False
    box_first_line: bool = False
    small_body: bool = False
    result_targets: tuple = ()
    message_title: str = ""
    body_font_size: int = 0
    show_header: bool = True
    subtitle_only: bool = False
    header_metadata: str | None = None


@dataclass(frozen=True)
class Palette:
    surface: str
    panel: str
    border: str
    ink: str
    muted: str
    accent: str
    dot: str
    qr_bg: tuple
    qr_ink: tuple


PALETTES = {
    "dark": Palette("#1b2535", "#222e41", "#364359", "#f0f2fc", "#b3bed0", "#a1afff", "#556d9c", (41, 59, 83), (204, 219, 241)),
    "light": Palette("#ffffff", "#f4f6fb", "#dae0ee", "#273555", "#5b687d", "#5367b6", "#c7d2ed", (240, 244, 251), (46, 63, 100)),
}


def valid_source_url(value):
    if not isinstance(value, str) or len(value.encode("utf-8")) > 1024:
        return ""
    value = value.strip()
    if any(ord(char) <= 32 for char in value):
        return ""
    try:
        url = urlsplit(value)
        if url.scheme in ("http", "https") and url.hostname and not url.username and not url.password:
            return value
    except ValueError:
        pass
    return ""


def part_text(part):
    return (getattr(part, "data", None) or {}).get("text") or ""


def card_time(parts):
    return part_text(parts[0]).partition("\n时间：")[2] if parts else ""


def source_header_count(parts, platform):
    return int(bool(parts) and part_text(parts[0]).startswith("【" + platform))


def source_link(parts):
    """Read a standalone address already included by the source formatter."""
    return next((url for part in reversed(parts) for line in reversed(part_text(part).splitlines())
                 if (url := valid_source_url(line))), "")


def _image_bytes(part):
    data = (getattr(part, "data", None) or {}).get("content")
    return data if getattr(part, "type", "") == "file_image" and isinstance(data, bytes) else None


def _animated_images(parts):
    """Identify animation from its bytes, independently of filename or URL."""
    from PIL import Image

    animated = set()
    for data in parts:
        if not data or data in animated:
            continue
        try:
            with Image.open(BytesIO(data)) as image:
                if getattr(image, "is_animated", False):
                    animated.add(data)
        except Exception:
            continue
    return animated


def _read_image(data, size):
    from PIL import Image, ImageOps

    with Image.open(BytesIO(data)) as original:
        if original.width * original.height > MAX_IMAGE_PIXELS:
            raise ValueError("图片像素超出卡片渲染上限")
        image = ImageOps.exif_transpose(original).convert("RGBA")
        image.thumbnail(size, Image.Resampling.LANCZOS)
        return image


async def _load_avatar(source):
    hosts = AVATAR_HOSTS.get(source.platform, ())
    if not hosts:
        return None
    url = source.avatar_url
    if isinstance(url, str) and url.startswith("//"):
        url = "https:" + url
    try:
        url = valid_source_url(url)
    except UnicodeError:
        return None
    if not url:
        return None
    parsed = urlsplit(url)
    host = parsed.hostname
    if not any(host == domain or host.endswith("." + domain) for domain in hosts):
        return None
    if parsed.netloc.lower() not in (host, host + ":443"):
        return None
    url = parsed._replace(scheme="https", fragment="").geturl()
    if url in _avatar_cache:
        expires, data = _avatar_cache[url]
        if expires > monotonic():
            _avatar_cache.move_to_end(url)
            return data
    from plugins.media import fetch_bytes

    try:
        data = await asyncio.wait_for(
            fetch_bytes(url, max_bytes=512 * 1024, follow_redirects=False), timeout=3,
        )
    except Exception:
        data = None
    _avatar_cache[url] = (monotonic() + (600 if data else 60), data)
    _avatar_cache.move_to_end(url)
    if len(_avatar_cache) > 64:
        _avatar_cache.popitem(last=False)
    return data


def _avatar_icon(data, diameter):
    from PIL import Image, ImageDraw, ImageOps

    size = (diameter, diameter)
    icon = Image.new("RGBA", size, "#8a929e")
    if data:
        try:
            with Image.open(BytesIO(data)) as original:
                if original.width * original.height <= MAX_IMAGE_PIXELS:
                    image = ImageOps.exif_transpose(original).convert("RGBA")
                    icon.alpha_composite(ImageOps.fit(image, size, Image.Resampling.LANCZOS))
        except Exception:
            pass  # A missing or unreadable avatar must not prevent card delivery.
    mask = Image.new("L", (diameter * 4, diameter * 4))
    ImageDraw.Draw(mask).ellipse((0, 0, mask.width - 1, mask.height - 1), fill=255)
    icon.putalpha(mask.resize(size, Image.Resampling.LANCZOS))
    return icon


@lru_cache(maxsize=64)
def _font_for_thread(thread_id, size, bold, emoji):
    from PIL import ImageFont

    name = "seguiemj.ttf" if emoji else "msyhbd.ttc" if bold else "msyh.ttc"
    fonts = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
    try:
        return ImageFont.truetype(str(fonts / name), size)
    except OSError:
        if emoji:
            return _font_for_thread(thread_id, size, bold, False)
        raise


def _font(size, bold=False, emoji=False):
    return _font_for_thread(get_ident(), size, bold, emoji)


# Keep emoji variation selectors, skin tones and joined emoji on the same line.
_WORD = re.compile(r"\n|[^\S\n]+|[!-~]+(?:\ufe0f\u20e3)?|.(?:[\ufe0e\ufe0f\U0001f3fb-\U0001f3ff]|\u200d.)*")
_STEAM_PRICE = re.compile(r"^原价：([^\n]{1,32})\n现价：([^\n]{1,32}?)（-(\d{1,3})%）$", re.MULTILINE)
_BODY_URL = re.compile(r"https?://[^\s<>\"'，。；！？、]+", re.I)


def _body_links(parts):
    links = []
    for part in parts:
        if not isinstance(part, str):
            continue
        for match in _BODY_URL.finditer(part):
            url = match.group().rstrip(".,;!?，。；！？、）】》」』")
            for opening, closing in (("(", ")"), ("[", "]"), ("{", "}")):
                while url.endswith(closing) and url.count(closing) > url.count(opening):
                    url = url[:-1]
            if valid_source_url(url) and url not in links:
                links.append(url)
    return links


def _unicode_emoji(value):
    return "\ufe0f" in value or "\u200d" in value or any(0x1F000 <= ord(c) <= 0x1FAFF or 0x2600 <= ord(c) <= 0x27BF for c in value)


def _wrap(parts, width, size, bold=False):
    """Measure text and image runs together. Discord stickers never get separated from their run."""
    lines, row, used = [], [], 0

    def add(value, font=None, color_emoji=False):
        nonlocal used, row
        length = math.ceil(font.getlength(value)) if font else value.width + 4
        if used and used + length > width:
            lines.append(row)
            row, used = [], 0
        if not used and length > width and font and len(value) > 1 and not color_emoji:
            for char in value:
                add(char, font)
            return
        if not used and isinstance(value, str) and not value.strip():
            return
        row.append((value, font, color_emoji, length))
        used += length

    for part in parts:
        if isinstance(part, bytes):
            add(_read_image(part, (size + 5, size + 5)))
            continue
        for chunk in _WORD.findall(part.replace("\r\n", "\n").replace("\r", "\n").replace("\t", "    ")):
            if chunk == "\n":
                lines.append(row)
                row, used = [], 0
                continue
            color_emoji = _unicode_emoji(chunk)
            add(chunk, _font(size, bold, color_emoji), color_emoji)
    if row:
        lines.append(row)
    while lines and not lines[0]:
        del lines[0]
    while lines and not lines[-1]:
        lines.pop()
    return lines


def _draw_runs(canvas, draw, runs, x, center_y, ink):
    for value, font, colored, length in runs:
        if font:
            ascent, descent = font.getmetrics()
            draw.text((x, center_y - (ascent + descent) // 2), value,
                      fill=ink, font=font, embedded_color=colored)
        else:
            canvas.alpha_composite(value, (x + 2, center_y - value.height // 2))
        x += length


def _link_qr(url, colors):
    if not url:
        return None, []
    import qrcode
    from qrcode.image.styledpil import StyledPilImage
    from qrcode.image.styles.colormasks import SolidFillColorMask
    from qrcode.image.styles.moduledrawers.pil import RoundedModuleDrawer, VerticalBarsDrawer

    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=12, border=4)
    qr.add_data(url)
    qr.make(fit=True)
    # Expand denser codes rather than compressing their modules below two pixels.
    side = qr.modules_count + 8
    size = max(120, side * 2)
    code = qr.make_image(image_factory=StyledPilImage,
        module_drawer=VerticalBarsDrawer(horizontal_shrink=Decimal("0.9")),
        eye_drawer=RoundedModuleDrawer(),
        color_mask=SolidFillColorMask(back_color=colors.qr_bg, front_color=colors.qr_ink)).get_image()
    from PIL import Image, ImageDraw
    code = code.convert("RGBA").resize((size, size), Image.Resampling.LANCZOS)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), 8, fill=255)
    code.putalpha(mask)
    parsed = urlsplit(url)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    display = origin if len(url) > 210 else origin + "\n" + url[len(origin):]
    return code, _wrap([display], CONTENT - size - 24, 16)


def _png_page(colors, header, rows, index, avatar):
    from PIL import Image, ImageColor, ImageDraw

    header_height = (48 + sum(height for _, height, _, _ in header)) if header else 25
    height = header_height + sum(row[1] for row in rows) + 22
    canvas = Image.new("RGBA", (WIDTH, height), colors.surface)
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((0, 0, WIDTH - 1, height - 1), RADIUS, outline=colors.border)
    base, dot = ImageColor.getrgb(colors.surface), ImageColor.getrgb(colors.dot)
    for x in range(WIDTH - 196, WIDTH, 11):
        for y in range(5, 113, 11):
            opacity = max(0, min(1, (x - WIDTH + 196) / 196 - y / 143))
            if opacity > 0.07:
                fill = tuple(round(a + (b - a) * opacity) for a, b in zip(base, dot))
                draw.ellipse((x, y, x + 2, y + 2), fill=fill)

    if header:
        try:
            with Image.open(PROJECT_ROOT / "panel" / "wrelay_panel.ico") as mark:
                icon = mark.convert("RGBA")
                icon.thumbnail((54, 48), Image.Resampling.LANCZOS)
                header_center = 25 + (header_height - 48) // 2
                canvas.alpha_composite(icon, (WIDTH - PAD - icon.width, header_center - icon.height // 2))
        except (OSError, ValueError):
            pass

    y = 25
    x = PAD
    text_offset = 0
    if avatar is not None:
        text_height = header_height - 48
        avatar_y = y + (text_height - avatar.height) // 2
        canvas.alpha_composite(avatar, (PAD, avatar_y))
        x += avatar.width + AVATAR_GAP
        last_line_height, last_line = header[-1][1:3]
        last_center = y + text_height - last_line_height + last_line_height // 2
        bottoms = []
        for value, font, _, _ in last_line:
            if font:
                ascent, descent = font.getmetrics()
                if value.strip():
                    bottoms.append(last_center - (ascent + descent) // 2 + font.getbbox(value)[3])
            else:
                bottoms.append(last_center - value.height // 2 + value.height)
        if bottoms:
            text_offset = avatar_y + avatar.height - max(bottoms)
    for _, line_height, line, color in header:
        _draw_runs(canvas, draw, line, x, y + line_height // 2 + text_offset, color)
        y += line_height
    y = header_height
    for kind, row_height, data, ink in rows:
        if kind == "image":
            canvas.alpha_composite(data, (PAD, y))
        elif kind == "qr":
            code, links = data
            canvas.alpha_composite(code, (WIDTH - PAD - code.width, y))
            link_y = y + max(0, (code.height - len(links) * 23) // 2)
            for line in links:
                _draw_runs(canvas, draw, line, PAD, link_y + 11, colors.accent)
                link_y += 23
        elif kind == "price":
            old, current, percent = data
            center = y + row_height // 2
            draw.rounded_rectangle((PAD, y, WIDTH - PAD, y + row_height), 12,
                                   fill=colors.panel, outline=colors.border)
            left = PAD + 18
            before_font, now_font, discount_font = _font(20), _font(30, True), _font(21, True)
            before_width = math.ceil(before_font.getlength(old))
            discount = f"−{percent}%"
            discount_x = WIDTH - PAD - 18 - math.ceil(discount_font.getlength(discount))
            draw.text((left, center), old, font=before_font, fill=colors.muted, anchor="lm")
            draw.line((left, center, left + before_width, center), fill=colors.muted)
            draw.text((left + before_width + 14, center), current, font=now_font, fill=colors.ink, anchor="lm")
            draw.text((discount_x, center), discount, font=discount_font, fill=colors.accent, anchor="lm")
        elif kind == "result":
            lines, delivered = data
            draw.rounded_rectangle((PAD, y, WIDTH - PAD, y + row_height - 1), 10, fill=colors.panel)
            for index, line in enumerate(lines):
                _draw_runs(canvas, draw, line, PAD + 18, y + 26 + index * 34, colors.ink)
            x = WIDTH - PAD - 32
            center = y + row_height // 2
            color = "#88bca5" if delivered else "#d99797"
            if delivered:
                draw.line((x - 9, center, x - 3, center + 6, x + 9, center - 7), fill=color, width=3, joint="curve")
            else:
                draw.line((x - 7, center - 7, x + 7, center + 7), fill=color, width=3)
                draw.line((x + 7, center - 7, x - 7, center + 7), fill=color, width=3)
        elif kind != "space":
            inset = 0
            if kind == "quote":
                draw.rectangle((PAD, y, WIDTH - PAD, y + row_height), fill=colors.panel)
                draw.rectangle((PAD, y, PAD + 2, y + row_height), fill=colors.accent)
                inset = 16
            elif kind == "group":
                draw.rounded_rectangle((PAD, y, WIDTH - PAD, y + row_height - 1), 10, fill=colors.panel)
                inset = 18
            _draw_runs(canvas, draw, data, PAD + inset, y + row_height // 2, ink)
        y += row_height
    # Only the four outer corners are transparent. The entire reading surface remains opaque.
    mask = Image.new("L", (WIDTH * 2, height * 2), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, WIDTH * 2 - 1, height * 2 - 1), RADIUS * 2, fill=255)
    canvas.putalpha(mask.resize(canvas.size, Image.Resampling.BOX))
    output = BytesIO()
    canvas.save(output, format="PNG", optimize=True)
    if output.tell() > MAX_PNG_BYTES:
        raise ValueError(f"卡片第 {index} 张超过图片大小上限")
    return output.getvalue()


def _card_header(source, colors):
    if not source.show_header:
        return [], 0
    if source.subtitle_only:
        return [("line", 25, row, colors.muted) for row in _wrap([source.author], CONTENT - 65, 16)], 0
    name = (source.author or "").strip() or source.platform
    metadata = source.header_metadata if source.header_metadata is not None else " · ".join(value for value in (source.platform, source.detail) if value)
    diameter = 55 if source.platform in AVATAR_HOSTS else 0
    while True:
        width = CONTENT - 65 - (diameter + AVATAR_GAP if diameter else 0)
        header = [("line", 35, row, colors.ink) for row in _wrap([name], width, 26, True)]
        header.extend(("line", 25, row, colors.muted) for row in _wrap([metadata], width, 16))
        if not diameter:
            return header, 0
        # Size the circle to wrapped text too, while reserving space for unusually long headers.
        target = min(sum(height for _, height, _, _ in header) * 11 // 12, CONTENT // 2)
        if target == diameter:
            return header, diameter
        diameter = target


def _render(source, theme, body, original, attachments, avatar_data=None, *, show_link_qr=True):
    from PIL import Image

    colors = PALETTES.get(theme, PALETTES["dark"])
    header, diameter = _card_header(source, colors)
    avatar = _avatar_icon(avatar_data, diameter) if diameter else None

    rows = []
    if source.result_targets:
        for name, delivered in source.result_targets:
            lines = _wrap([name], CONTENT - 90, 27, True)
            rows.append(("result", max(52, 18 + 34 * len(lines)), (lines, delivered), colors.ink))
            rows.append(("space", 8, None, ""))
    if source.message_title:
        for line in _wrap([source.message_title], CONTENT, 26, True):
            rows.append(("line", 35, line, colors.ink))
        rows.append(("space", 8, None, ""))
    for parts, label in ((body, ""), (original, "原文")):
        if not parts:
            continue
        if source.box_numbered_lines or source.box_first_line:
            parts = [line for part in parts
                     for line in (part.splitlines(keepends=True) if isinstance(part, str) else [part])]
        pending = []
        small_body = source.box_numbered_lines or source.box_first_line or source.small_body

        def add_text(parts, quote=False):
            size = 19 if quote else source.body_font_size or (20 if small_body else 27)
            line_height = 31 if quote else 25 if source.body_font_size else 30 if small_body else 38
            for line in _wrap(parts, CONTENT - (32 if quote else 0), size):
                rows.append(("quote" if quote else "line", line_height, line,
                             colors.muted if small_body and not quote else colors.ink))

        if label:
            rows.append(("space", 12, None, ""))
            add_text([label], quote=True)
        for part_index, part in enumerate(parts):
            text = part.lstrip() if isinstance(part, str) else ""
            price = _STEAM_PRICE.search(text) if source.platform == "Steam" and not label else None
            if price:
                old, current, percent = price.groups()
                if _font(20).getlength(old) + _font(30, True).getlength(current) <= CONTENT - 160:
                    pending.append(text[:price.start()])
                    add_text(pending)
                    pending.clear()
                    rows.extend((("space", 10, None, ""), ("price", 62, (old, current, percent), ""), ("space", 10, None, "")))
                    pending.append(text[price.end():])
                    continue
            if (source.box_numbered_lines and re.match(r"[0-9]+\. ", text)) or (source.box_first_line and part_index == 0):
                add_text(pending, quote=bool(label))
                pending.clear()
                if rows and rows[-1][0] != "space":
                    rows.append(("space", 8, None, ""))
                for line in _wrap([text.strip()], CONTENT - 36, 27, True):
                    rows.append(("group", 52, line, colors.ink))
                rows.append(("space", 8, None, ""))
            elif text.startswith(("┃ 引用 ", "↩︎ ", "↩ ")):
                add_text(pending, quote=bool(label))
                pending.clear()
                rows.append(("space", 9, None, ""))
                quote_text = re.sub(r"^↩︎? ", "引用 ", text.removeprefix("┃ "))
                add_text([quote_text], quote=True)
                rows.append(("space", 9, None, ""))
            else:
                pending.append(part)
        add_text(pending, quote=bool(label))

    for index in range(0, len(attachments), 2):
        pair = attachments[index:index + 2]
        if len(pair) == 1:
            image = _read_image(pair[0], (CONTENT, 780))
        else:
            column = (CONTENT - 12) // 2
            left, right = [_read_image(data, (column, 480)) for data in pair]
            image = Image.new("RGBA", (left.width + 12 + right.width, max(left.height, right.height)))
            image.alpha_composite(left, (0, 0))
            image.alpha_composite(right, (left.width + 12, 0))
        rows.append(("space", 12, None, ""))
        rows.append(("image", image.height, image, ""))

    if show_link_qr:
        for url in _body_links(body + original):
            code, links = _link_qr(url, colors)
            rows.append(("space", 18, None, ""))
            rows.append(("qr", max(code.height, len(links) * 23), (code, links), ""))
    if not rows:
        return []
    reserved = (70 + sum(row[1] for row in header)) if header else 47
    pages, page, used = [], [], reserved
    for row in rows:
        if used + row[1] > MAX_PAGE_HEIGHT and page:
            pages.append(page)
            page, used = [], reserved
        page.append(row)
        used += row[1]
    if page:
        pages.append(page)
    if len(pages) > MAX_PAGES or reserved >= MAX_PAGE_HEIGHT - 800:
        raise ValueError("卡片超过排版上限")
    return [_png_page(colors, header, page, i, avatar)
            for i, page in enumerate(pages, 1)]


def _render_animation(source, theme, body, original, pictures, animated, avatar_data,
                      *, show_link_qr=True):
    """Compose a bounded, single-page GIF; raise on any unsupported workload."""
    from bisect import bisect_right
    from PIL import Image

    started = monotonic()
    if len(animated) > MAX_ANIMATIONS or sum(map(len, animated)) > MAX_ANIMATION_BYTES:
        raise ValueError("动画数量或大小超限")
    decoded, period, pixels = {}, 1, 0
    for data in animated:
        frames, ends, elapsed = [], [], 0
        with Image.open(BytesIO(data)) as image:
            count = getattr(image, "n_frames", 1)
            pixels += image.width * image.height * count
            if count > MAX_ANIMATION_FRAMES or pixels > MAX_ANIMATION_PIXELS:
                raise ValueError("动画解码超限")
            for index in range(count):
                image.seek(index)
                duration = int(image.info.get("duration") or 100)
                if duration < 50 or duration > MAX_ANIMATION_DURATION or duration % 10:
                    raise ValueError("动画帧时长超限")
                elapsed += duration
                if elapsed > MAX_ANIMATION_DURATION or monotonic() - started > MAX_ANIMATION_SECONDS:
                    raise ValueError("动画解码时间超限")
                frame = BytesIO()
                image.convert("RGBA").save(frame, format="PNG")
                frames.append(frame.getvalue())
                ends.append(elapsed)
        if elapsed > MAX_ANIMATION_DURATION:
            raise ValueError("动画时长超限")
        period = math.lcm(period, elapsed)
        if period > MAX_ANIMATION_DURATION:
            raise ValueError("动画组合周期超限")
        decoded[data] = (frames, ends, elapsed)

    boundaries = {0, period}
    for _, ends, duration in decoded.values():
        for offset in range(0, period, duration):
            boundaries.update(offset + end for end in ends if offset + end <= period)
    times = sorted(boundaries)
    if len(times) - 1 > MAX_ANIMATION_FRAMES:
        raise ValueError("动画合成帧数超限")
    output_frames, durations = [], []
    for start, end in zip(times, times[1:]):
        if monotonic() - started > MAX_ANIMATION_SECONDS:
            raise ValueError("动画处理时间超限")
        replacements = {data: frames[bisect_right(ends, start % duration)]
                        for data, (frames, ends, duration) in decoded.items()}
        def replace(parts):
            return [replacements.get(part, part) if isinstance(part, bytes) else part for part in parts]
        pages = _render(source, theme, replace(body), replace(original), replace(pictures), avatar_data,
                        show_link_qr=show_link_qr)
        if len(pages) != 1:
            raise ValueError("动画卡片不支持分页")
        with Image.open(BytesIO(pages[0])) as page:
            if page.width * page.height * (len(times) - 1) > MAX_ANIMATION_RENDER_PIXELS:
                raise ValueError("动画卡片像素超限")
            background = Image.new("RGB", page.size, PALETTES.get(theme, PALETTES["dark"]).surface)
            background.paste(page, mask=page.getchannel("A"))
            output_frames.append(background)
        durations.append(end - start)
    output = BytesIO()
    output_frames[0].save(output, format="GIF", save_all=True, append_images=output_frames[1:],
                          duration=durations, loop=0, disposal=2, optimize=False)
    if output.tell() > MAX_ANIMATION_BYTES or monotonic() - started > MAX_ANIMATION_SECONDS:
        raise ValueError("动画输出超限")
    return output.getvalue()


async def render_configured_card(source, options, before_translation, text_parts, media_items,
                                 translation_config=None, *, header_parts=1):
    """Apply the shared settings to prepared content; all sending stays with the caller."""
    if options.get("image_card_enabled", True):
        return await render_forward_card(source, options.get("image_card_theme", "dark"),
                                         before_translation, text_parts, media_items,
                                         translation_config, header_parts=header_parts,
                                         show_link_qr=options.get("image_card_show_link_qr", True))
    return text_parts, media_items


async def render_forward_card(source, theme, before_translation, text_parts, media_items,
                              translation_config, *, header_parts=1, show_link_qr=True):
    """Return PNG pages and untouched non-image media, or the existing output on failure."""
    from nonebot.adapters.qq import MessageSegment

    unsupported_types = sorted({str(getattr(part, "type", "")) for part in (*before_translation, *text_parts)
                                if getattr(part, "type", "") not in ("text", "file_image")})
    if unsupported_types:
        logger.info("{} 图片化回退: 不支持的文本段类型={}", source.platform, unsupported_types)
        return text_parts, media_items

    candidates = [_image_bytes(part) for part in (*before_translation, *text_parts)]
    candidates.extend(_image_bytes(item.get("segment")) for item in media_items)
    animated = await run_in_thread_to_completion(_run_limited, _animated_images, candidates)

    def runs(parts):
        values = [part_text(part) or _image_bytes(part) for part in parts]
        return [value for value in values if value]

    body, original = runs(text_parts[header_parts:]), []
    if text_parts is not before_translation and (translation_config or {}).get("append_original", True):
        body, original = runs(text_parts[-1:]), runs(before_translation[header_parts:])
    if source.platform == "X":
        body = [part for part in body if not isinstance(part, str) or not part.startswith("\n↻ 转发 ")]
        original = [part for part in original if not isinstance(part, str) or not part.startswith("\n↻ 转发 ")]
    elif source.platform == "Steam":
        for parts in (body, original):
            if parts and isinstance(parts[0], str) and parts[0].startswith("【Steam · "):
                lines = parts[0].splitlines()[1:]
                if lines and lines[0].strip() == source.author:
                    lines.pop(0)
                parts[0] = "\n".join(lines)
    pictures, rest, fallback_animations = [], [], []
    for part in text_parts[header_parts:]:
        data = _image_bytes(part)
        if data in animated:
            fallback_animations.append({"kind": "动态表情", "segment": part})
    for item in media_items:
        data = _image_bytes(item.get("segment"))
        if data:
            pictures.append(data)
            if data in animated:
                fallback_animations.append(item)
        else:
            rest.append(item)
    if not body and not pictures and not animated and not source.result_targets:
        logger.info("{} 图片化回退: 没有可渲染的正文或图片", source.platform)
        return text_parts, media_items
    text_length = sum(len(part) for part in body + original if isinstance(part, str))
    if text_length > 40_000 or len(pictures) > 24:
        logger.info("{} 图片化回退: 超出限制（文字长度={}，图片数={}）", source.platform, text_length, len(pictures))
        return text_parts, media_items
    try:
        url = valid_source_url(source.url)
        if url:
            # Exclude standalone source metadata from the message body.
            for parts in (body, original):
                parts[:] = ["\n".join(line for line in part.split("\n") if line.strip() != url)
                            if isinstance(part, str) else part for part in parts]
        avatar_data = await _load_avatar(source)
        selected_animations = {part for part in body + original + pictures
                               if isinstance(part, bytes) and part in animated}
        pages = None
        if selected_animations:
            try:
                gif = await run_in_thread_to_completion(
                    _run_limited, _render_animation, source, theme, body, original, pictures,
                    selected_animations, avatar_data, show_link_qr=show_link_qr,
                )
                pages = [(gif, "gif")]
            except Exception as exc:
                logger.info("{} 动画卡片合成失败，保留独立动图: {}", source.platform, type(exc).__name__)
        if pages is None:
            def static(parts):
                return [part for part in parts if not (isinstance(part, bytes) and part in animated)]
            static_body, static_original, static_pictures = static(body), static(original), static(pictures)
            if selected_animations and not static_body and not static_original and not static_pictures:
                static_body = ["动态图片"]
            rendered = await run_in_thread_to_completion(
                _run_limited, _render, source, theme, static_body, static_original, static_pictures, avatar_data,
                show_link_qr=show_link_qr,
            )
            pages = [(data, "png") for data in rendered]
            rest = fallback_animations + rest
        if not pages:
            logger.info("{} 图片化回退: 渲染未生成页面", source.platform)
            return text_parts, media_items
        preview = " ".join(part_text(part) for part in text_parts)[:300]
        items = [dict(kind="转发卡片", segment=MessageSegment.file_image(data, f"wrelay-card-{i}.{ext}"),
                      card_part=f"page-{i}", card_preview=preview if i == 1 else "")
                 for i, (data, ext) in enumerate(pages, 1)]
        items.extend(dict(item, card_part=f"media-{i}") for i, item in enumerate(rest, 1))
        return [], items
    except Exception as exc:
        logger.warning("{} 图片化转发失效，按原格式转发: {}", source.platform, type(exc).__name__)
        return text_parts, media_items
