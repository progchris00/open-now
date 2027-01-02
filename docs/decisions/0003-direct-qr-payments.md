# 0003: Online payment goes straight to the shop's own QR

Date: 2026-12-06. Status: accepted (P1). Replaces "cash on delivery only" for
orders the customer chooses to pay online.

## Decision

Customers may pay online, but only to the shop's own GCash/Maya/bank QR,
uploaded by the shop owner. **Openow never holds the money**: no payment
gateway, no card data, no wallet, no settlement. The locked
`payment_method` setting is replaced by `online_payment_enabled`, an admin
kill switch.

## Why

- Holding customers' money would make Openow an e-money issuer or payment
  operator (BSP rules), with licensing, audits and fraud liability far beyond
  a pilot.
- Shops in the pilot towns already take GCash and Maya; a QR costs them
  nothing.

## How the risks are handled

- **Order of steps:** the shop accepts first, then the customer pays, then the
  shop checks its own app and taps "Payment received"; only then can it start
  preparing. Nothing is paid for an order that may be rejected, nothing is
  cooked before the money is seen.
- **Fake screenshots:** a screenshot is never proof; the shop confirms in its
  own app and each reference is accepted once per shop and provider.
- **Swapped QR on a hijacked account:** uploading needs an SMS code to the
  owner, a new QR shows only after an admin approves it (the old one stays
  live), and the owner is texted when it changes.
- **Not paid in time:** cancelled for free after `online_pay_minutes`.
- **Shop ignores a payment:** admins are alerted after `online_confirm_minutes`.
- **Refunds:** a paid order cancelled by the shop or for no rider becomes
  refund due; the shop refunds through the same app within `refund_due_hours`
  and types the reference, or the shop is paused and admins are alerted.
- **"Not received":** the order is held and a complaint is opened for an admin.
- **Delivery fee:** paid in cash to the rider at the door, unless the shop
  uses its own rider (then online covers the full total). The rider pays the
  shop nothing at pickup for an online order.
