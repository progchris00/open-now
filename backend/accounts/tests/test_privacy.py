"""Z2: privacy checklist (RA 10173).

- Every retention job is scheduled: proof photos, Senior/PWD IDs, chat,
  notifications.
- GET /api/privacy: the notice covers IDs, chat and payment references,
  with the retention days taken from the settings.
"""

from __future__ import annotations


def test_every_retention_job_is_scheduled(migrated_database) -> None:
    from django.conf import settings

    tasks = {entry["task"] for entry in settings.CELERY_BEAT_SCHEDULE.values()}
    assert {
        "riders.tasks.delete_old_proof_photos",
        "accounts.tasks.delete_old_discount_ids",
        "chat.tasks.delete_old_chats",
        "notifications.tasks.delete_old_notifications",
    } <= tasks


def test_privacy_notice(api, set_settings) -> None:
    set_settings(chat_keep_days=180, discount_id_keep_days=30, proof_photo_keep_days=90)
    reply = api().get("/api/privacy")
    assert reply.status_code == 200
    text = " ".join(f"{s['title']} {s['body']}" for s in reply.json()["sections"])
    for words in ("Senior/PWD ID", "chat", "payment reference", "180 days", "30 days"):
        assert words in text, words
