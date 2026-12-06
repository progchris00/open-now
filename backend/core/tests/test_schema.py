"""The committed OpenAPI contract (S1-07).

backend/openapi.yaml is written first and the web client is generated from it,
so it must be valid OpenAPI 3.1 and describe exactly the operations the API
serves. drf-spectacular's generated schema is the record of what is served.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import yaml

BACKEND_ROOT = Path(__file__).resolve().parents[2]
CONTRACT = BACKEND_ROOT / "openapi.yaml"
HTTP_METHODS = {"get", "put", "post", "delete", "patch", "head", "options", "trace"}


def configure_django() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.test_settings")

    import django

    django.setup()


def generated_schema() -> dict:
    configure_django()

    from drf_spectacular.generators import SchemaGenerator

    return SchemaGenerator().get_schema(request=None, public=True)


def operations(schema: dict) -> set[tuple[str, str]]:
    return {
        (path, method)
        for path, item in schema["paths"].items()
        for method in item
        if method in HTTP_METHODS
    }


def committed_contract() -> dict:
    return yaml.safe_load(CONTRACT.read_text(encoding="utf-8"))


def test_openapi_schema_is_valid() -> None:
    import schemathesis

    contract = committed_contract()

    assert contract["openapi"].startswith("3.1")
    # Loading validates the document against the OpenAPI 3.1 schema.
    schema = schemathesis.openapi.from_path(str(CONTRACT))
    assert len(list(schema.get_all_operations())) == len(operations(contract))


def test_generated_schema_is_openapi_3_1() -> None:
    assert generated_schema()["openapi"].startswith("3.1")


def test_contract_is_the_generated_schema() -> None:
    """openapi.yaml is regenerated, never edited by hand:

    uv run --project backend python backend/manage.py spectacular \
        --file backend/openapi.yaml
    """
    import json

    generated = json.loads(json.dumps(generated_schema(), default=str))
    assert committed_contract() == generated, (
        "openapi.yaml is out of date; regenerate it with manage.py spectacular"
    )


def test_contract_lists_every_served_operation() -> None:
    served = operations(generated_schema())
    written = operations(committed_contract())

    assert served - written == set(), "served but missing from openapi.yaml"
    assert written - served == set(), "in openapi.yaml but not served"
