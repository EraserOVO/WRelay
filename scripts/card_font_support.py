"""Provide a platform-independent font for tests that exercise card rendering."""
from unittest import mock

from PIL import ImageFont

from plugins import message_card


def builtin_card_fonts():
    """Use Pillow's bundled font so renderer tests do not require Windows fonts."""
    return mock.patch.object(
        message_card,
        "_font",
        side_effect=lambda *_args, **_kwargs: ImageFont.load_default(),
    )
