"""UI16-5: messages between Openow admins and one shop or one rider.

One thread per shop and one per rider. Every admin sees every thread and who
wrote each message; the shop's owner and active managers (or the rider) see
it as "Openow support". Separate from the customer-shop chat.
"""

from django.conf import settings
from django.db import models
from django.db.models import Q

from catalog.models import private_storage


class Thread(models.Model):
    shop = models.OneToOneField(
        "catalog.Shop",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="support_thread",
    )
    rider = models.OneToOneField(
        "riders.Rider",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="support_thread",
    )
    # UI57: a disabled customer writing from the locked screen.
    account = models.OneToOneField(
        "accounts.Account",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="support_thread",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    last_message_at = models.DateTimeField(null=True, blank=True, db_index=True)
    admin_read_at = models.DateTimeField(null=True, blank=True)
    party_read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-last_message_at", "-pk"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(shop__isnull=False)
                    & Q(rider__isnull=True)
                    & Q(account__isnull=True)
                )
                | (
                    Q(shop__isnull=True)
                    & Q(rider__isnull=False)
                    & Q(account__isnull=True)
                )
                | (
                    Q(shop__isnull=True)
                    & Q(rider__isnull=True)
                    & Q(account__isnull=False)
                ),
                name="inbox_thread_one_party",
            )
        ]


class Message(models.Model):
    class Side(models.TextChoices):
        ADMIN = "admin", "Openow"
        PARTY = "party", "Shop or rider"

    thread = models.ForeignKey(
        Thread, on_delete=models.CASCADE, related_name="messages"
    )
    side = models.CharField(max_length=5, choices=Side.choices)
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+"
    )
    body = models.CharField(max_length=1000, blank=True)
    # UI18-3: an optional photo (permit, receipt), private: only the admins
    # and the thread's shop or rider can open it.
    photo = models.FileField(
        storage=private_storage, upload_to="support-photos/%Y/%m/", blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["created_at", "pk"]
