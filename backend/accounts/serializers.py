from rest_framework import serializers

from .models import Account


class CodeRequestSerializer(serializers.Serializer):
    mobile = serializers.CharField(max_length=32)


class CodeSentSerializer(serializers.Serializer):
    expires_in_seconds = serializers.IntegerField()
    resend_in_seconds = serializers.IntegerField()


class VerifySerializer(serializers.Serializer):
    mobile = serializers.CharField(max_length=32)
    code = serializers.RegexField(r"^\d{6}$")


class AccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = Account
        fields = ["role", "mobile", "name", "status"]


class SignInErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()
