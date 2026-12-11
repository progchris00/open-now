# 0001 Admin sign-in without django-allauth

- **Status:** accepted (1 December 2026)
- **Jira:** ON-111 (S2-01.1), audit item R4

## Context

S2-01 asks for admins to sign in with a password and an authenticator app;
the Jira card names *allauth MFA*. django-allauth is not a dependency of the
project, and adding a library needs the tech lead's sign-off. Customers,
shops and riders sign in with phone codes and never use passwords; only a
handful of admins need the second factor.

## Decision

Keep the built-in implementation:

- `accounts/totp.py`: RFC 6238 codes (6 digits, 30-second steps, one step
  of clock drift) with the Python standard library, checked against the
  RFC test vectors. It works with any authenticator app.
- `accounts/admin_auth.py`: password, then code; first sign-in shows the
  setup key; a code never works twice; failures share the sign-in limits;
  every admin API requires the verified session (`IsAdmin`).
- `manage.py reset_admin_mfa <number>`: recovery when an admin loses the
  phone (removes the authenticator, ends their sessions, audited).

## Consequences

- No new dependency and no extra allauth models, middleware or settings.
- No recovery codes or second authenticator: recovery is the reset command,
  run on the server after confirming the person's identity.
- Switching to `allauth.mfa` later only touches `accounts/admin_auth.py`
  (and the two admin views); the API and screens stay the same.
