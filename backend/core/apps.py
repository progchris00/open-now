from django.apps import AppConfig


class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "core"

    def ready(self) -> None:
        # UI20-3: live hints for the admins' pages.
        from .live_signals import connect

        connect()
