from rest_framework import serializers

from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    who_label = serializers.SerializerMethodField()
    who_phone = serializers.SerializerMethodField()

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
