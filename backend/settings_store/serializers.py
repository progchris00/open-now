from rest_framework import serializers

from .models import Setting


class SettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = Setting
        fields = [
            "key",
            "value",
            "description",
            "updated_by",
            "updated_at",
            "label",
            "group",
            "subgroup",
            "kind",
            "prefix",
            "suffix",
            "min",
            "max",
            "step",
            "danger",
            "locked",
        ]
        read_only_fields = fields

    # UI14-1: how the page shows it, from settings_store.registry.
    label = serializers.SerializerMethodField()
    group = serializers.SerializerMethodField()
    subgroup = serializers.SerializerMethodField()
    kind = serializers.SerializerMethodField()
    prefix = serializers.SerializerMethodField()
    suffix = serializers.SerializerMethodField()
    min = serializers.SerializerMethodField()
    max = serializers.SerializerMethodField()
    step = serializers.SerializerMethodField()
    danger = serializers.SerializerMethodField()
    locked = serializers.SerializerMethodField()

    def _meta(self, setting) -> dict:
        from .registry import meta

        return meta(setting.key)

    def get_label(self, setting) -> str:
        return self._meta(setting)["label"]

    def get_group(self, setting) -> str:
        return self._meta(setting)["group"]

    def get_subgroup(self, setting) -> str:
        return self._meta(setting)["subgroup"]

    def get_kind(self, setting) -> str:
        return self._meta(setting)["kind"]

    def get_prefix(self, setting) -> str:
        return self._meta(setting)["prefix"]

    def get_suffix(self, setting) -> str:
        return self._meta(setting)["suffix"]

    def get_min(self, setting) -> float | None:
        return self._meta(setting)["min"]

    def get_max(self, setting) -> float | None:
        return self._meta(setting)["max"]

    def get_step(self, setting) -> float | None:
        return self._meta(setting)["step"]

    def get_danger(self, setting) -> bool:
        return self._meta(setting)["danger"]

    def get_locked(self, setting) -> str:
        return self._meta(setting)["locked"]

    # What the setting does, in plain words (audit R3).
    description = serializers.SerializerMethodField()

    def get_description(self, setting) -> str:
        from .descriptions import DESCRIPTIONS

        return DESCRIPTIONS.get(setting.key, "")


class SettingUpdateSerializer(serializers.Serializer):
    value = serializers.JSONField()


class SettingGroupSerializer(serializers.Serializer):
    id = serializers.CharField()
    label = serializers.CharField()
    summary = serializers.CharField()
    icon = serializers.CharField()
