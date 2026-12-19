"""The local SMS stand-in prints texts instead of calling Semaphore."""

from __future__ import annotations

import logging
import os
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[2]


def setup_module() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.test_settings")

    import django

    django.setup()


def test_console_backend_logs_and_never_calls_semaphore(caplog) -> None:
    from django.test import override_settings

    from sms.semaphore import send_message

    with (
        override_settings(SMS_CONSOLE=True, SEMAPHORE_API_KEY=""),
        caplog.at_level(logging.WARNING, logger="sms.semaphore"),
    ):
        result = send_message(to="+639171234567", message="Code 123456", priority=True)

    assert result == {"message_id": "console", "status": "sent"}
    assert "Code 123456" in caplog.text
