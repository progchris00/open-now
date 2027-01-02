"""UI28-1: keep patched versions of security-sensitive packages."""

import django


def test_django_has_the_security_fixes():
    assert django.VERSION[:3] >= (5, 2, 20)
