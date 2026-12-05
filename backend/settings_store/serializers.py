from rest_framework import serializers

from .models import Setting


class SettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = Setting
        fields = ["key", "value", "description", "updated_by", "updated_at"]
        read_only_fields = fields

    # What the setting does, in plain words (audit R3).
    description = serializers.SerializerMethodField()

    def get_description(self, setting) -> str:
        from .descriptions import DESCRIPTIONS

        return DESCRIPTIONS.get(setting.key, "")


class SettingUpdateSerializer(serializers.Serializer):
    value = serializers.JSONField()
