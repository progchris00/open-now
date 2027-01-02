"""UI36-3: the Audit log filters by who did it (?who=<admin account id>),
so Admin team can show each admin's recent actions and link to the rest."""

from __future__ import annotations

from ops.tests.test_admin_roles_ui31 import admin


def test_who_shows_only_that_admins_actions(api, set_settings) -> None:
    from audit.log import record

    ana, ben = admin(), admin("finance")
    record(who=ana, what="shop.approved", target=ana.account)
    record(who=ben, what="bill.paid", target=ben.account)
    record(who=ben, what="cash.corrected", target=ben.account)
    reply = api(ana).get(f"/api/admin/audit?who={ben.account.pk}&limit=10")
    assert reply.status_code == 200, reply.data
    assert [r["what"] for r in reply.data] == ["cash.corrected", "bill.paid"]


def test_who_must_be_a_number(api, set_settings) -> None:
    reply = api(admin()).get("/api/admin/audit?who=abc")
    assert reply.status_code == 400
    assert "who" in reply.data


def test_any_role_can_see_it(api, set_settings) -> None:
    viewer = admin("viewer")
    reply = api(viewer).get(f"/api/admin/audit?who={viewer.account.pk}")
    assert reply.status_code == 200
