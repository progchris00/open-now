"""Chat background jobs (L1)."""

from celery import shared_task


@shared_task
def text_unread_chats() -> int:
    """Every minute: nudge by SMS about messages still unread."""
    from .services import text_unread

    return text_unread()


@shared_task
def delete_old_chats() -> int:
    """Daily: messages older than chat_keep_days go (not with open complaints)."""
    from .services import delete_old

    return delete_old()
