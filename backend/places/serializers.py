from rest_framework import serializers


class PlaceSerializer(serializers.Serializer):
    code = serializers.CharField()
    name = serializers.CharField()


class CitySerializer(PlaceSerializer):
    kind = serializers.CharField()


class PlaceHitSerializer(serializers.Serializer):
    code = serializers.CharField(help_text="The barangay's PSGC code.")
    barangay = serializers.CharField()
    city = serializers.CharField()
    city_code = serializers.CharField()
    province = serializers.CharField()
    province_code = serializers.CharField()
    label = serializers.CharField(help_text="“Andagao, Kalibo, Aklan”.")
