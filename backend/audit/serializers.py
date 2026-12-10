from rest_framework import serializers

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    who_label = serializers.SerializerMethodField()
    who_phone = serializers.SerializerMethodField()
    target_label = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "who",
            "who_label",
            "who_phone",
            "what",
            "target_type",
            "target_id",
            "target_label",
            "before",
            "after",
            "when",
        ]
        read_only_fields = fields

    def get_who_label(self, obj: AuditLog) -> str:
        return "System" if obj.who is None else str(obj.who)

    def get_who_phone(self, obj: AuditLog) -> str | None:
        """The actor's mobile (+639...), or None for the system or no account."""
        account = getattr(obj.who, "account", None) if obj.who_id else None
        return account.mobile if account else None

    def get_target_label(self, obj: AuditLog) -> str | None:
        """A friendly name for the target (shop or area name, Order #12), if known."""
        labels = self.context.get("labels") or {}
        return labels.get((obj.target_type, obj.target_id))
