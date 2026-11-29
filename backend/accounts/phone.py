"""Philippine mobile numbers (S1-10.1).

Customers type numbers as 0917..., 63917... or +63917..., with spaces or
dashes. Everything is stored and texted as +639XXXXXXXXX.
"""

from __future__ import annotations

import re

_SEPARATORS = re.compile(r"[\s\-().]")
_PH_MOBILE = re.compile(r"^(?:\+?63|0)(9\d{9})$")


class InvalidMobile(ValueError):
    pass


def normalize_mobile(raw: str) -> str:
    match = _PH_MOBILE.match(_SEPARATORS.sub("", raw or ""))
    if match is None:
        raise InvalidMobile("Enter a Philippine mobile number, like 0917 123 4567.")
    return f"+63{match.group(1)}"
