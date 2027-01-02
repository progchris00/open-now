"""UI36-6: /api/admin/counts keeps every number and adds `mine`: the queues
this admin's role can act on. Full acts on all of them; Viewer on none."""

from __future__ import annotations

import pytest

from ops.tests.test_admin_roles_ui31 import admin

ALL = [
    "shops_pending",
    "riders_pending",
    "approvals",
    "needs_rider",
    "complaints",
    "payments",
    "bills_overdue",
]


@pytest.mark.parametrize(
    ("role", "mine"),
    [
        ("full", ALL),
        ("viewer", []),
        ("finance", ["payments", "bills_overdue"]),
        ("onboarding", ["shops_pending", "riders_pending", "approvals"]),
        ("operations", ["needs_rider", "complaints"]),
        ("support", ["needs_rider", "complaints"]),
        ("trust", ["complaints"]),
    ],
)
def test_mine_follows_the_role(api, set_settings, role, mine) -> None:
    reply = api(admin(role)).get("/api/admin/counts")
    assert reply.status_code == 200
    assert sorted(reply.data["mine"]) == sorted(mine)
    # Every number is still there for everyone.
    for key in ALL:
        assert key in reply.data
