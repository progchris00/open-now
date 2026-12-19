"""Point orders at the real catalog shop and products (S2-04.1).

Removes the TEMPORARY ShopMember and Product models. Order.shop_id becomes a
foreign key to catalog.Shop (same column) and OrderItem.product points at
catalog.Product. No order has been placed before this migration (the pilot
has not started), so it refuses to run rather than guess where existing
orders belong.
"""

import django.db.models.deletion
from django.db import migrations, models


def refuse_if_orders_exist(apps, schema_editor):
    Order = apps.get_model("orders", "Order")
    if Order.objects.using(schema_editor.connection.alias).exists():
        raise RuntimeError(
            "orders.0004 found existing orders. Move them to catalog shops and "
            "products by hand before running this migration."
        )


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0003_products"),
        ("orders", "0003_accept_reject"),
    ]

    operations = [
        migrations.RunPython(refuse_if_orders_exist, migrations.RunPython.noop),
        migrations.RemoveField(model_name="order", name="shop_id"),
        migrations.AddField(
            model_name="order",
            name="shop",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="orders",
                to="catalog.shop",
            ),
            preserve_default=False,
        ),
        migrations.AlterField(
            model_name="orderitem",
            name="product",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT,
                related_name="order_items",
                to="catalog.product",
            ),
        ),
        migrations.DeleteModel(name="ShopMember"),
        migrations.DeleteModel(name="Product"),
    ]
