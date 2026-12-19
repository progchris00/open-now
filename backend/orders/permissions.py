from rest_framework.permissions import BasePermission

from accounts.permissions import IsMerchant

from .models import Order


def works_at_order_shop(user, order_id: int) -> bool:
    """True if user runs the shop the order belongs to.

    A missing order answers False, the same as another shop's order, so the
    API can't be used to find out which order numbers exist.
    """
    return Order.objects.filter(
        pk=order_id, shop__members__user=user, shop__members__active=True
    ).exists()


class IsOrderShopMember(BasePermission):
    message = "You can only decide on your own shop's orders."

    def has_permission(self, request, view) -> bool:
        return IsMerchant().has_permission(request, view) and works_at_order_shop(
            request.user, view.kwargs["id"]
        )
