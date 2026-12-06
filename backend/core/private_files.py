"""A5: how private documents are sent (IDs, permits, pickup photos, QRs).

Only from authenticated endpoints, opened inline, never cached, no type
sniffing. Callers audit every open.
"""

from __future__ import annotations

from django.http import FileResponse


def private_file(field) -> FileResponse:
    name = field.name.rsplit("/", 1)[-1]
    response = FileResponse(field.open("rb"), as_attachment=False, filename=name)
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Disposition"] = f'inline; filename="{name}"'
    return response
