"""UI15-2: Philippine places from the official PSGC list.

Our own copy (places/data/psgc.json.gz, loaded by a migration and refreshed
with `manage.py import_psgc`), so address pickers never wait on an outside
service and no address leaves Openow. Codes are the PSGC codes. Metro Manila
is one "province" (code 130000000); independent cities outside a province are
their own province entry. A place dropped by a newer PSGC release is kept with
active=False so old addresses still read.
"""

from django.db import models


class Region(models.Model):
    code = models.CharField(max_length=9, primary_key=True)
    name = models.CharField(max_length=120)

    class Meta:
        ordering = ["code"]

    def __str__(self) -> str:
        return self.name


class Province(models.Model):
    code = models.CharField(max_length=9, primary_key=True)
    name = models.CharField(max_length=120, db_index=True)
    region = models.ForeignKey(
        Region, on_delete=models.PROTECT, related_name="provinces"
    )
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class City(models.Model):
    """A city or municipality."""

    class Kind(models.TextChoices):
        CITY = "city", "City"
        MUNICIPALITY = "municipality", "Municipality"

    code = models.CharField(max_length=9, primary_key=True)
    name = models.CharField(max_length=120, db_index=True)
    province = models.ForeignKey(
        Province, on_delete=models.PROTECT, related_name="cities"
    )
    kind = models.CharField(max_length=12, choices=Kind.choices)
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "cities and municipalities"

    def __str__(self) -> str:
        return self.name


class Barangay(models.Model):
    code = models.CharField(max_length=9, primary_key=True)
    name = models.CharField(max_length=120, db_index=True)
    city = models.ForeignKey(City, on_delete=models.PROTECT, related_name="barangays")
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name
