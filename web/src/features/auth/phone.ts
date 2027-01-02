/** PH mobile numbers, the same rule as backend accounts/phone.py. */
const SEPARATORS = /[\s\-().]/g;
const PH_MOBILE = /^(?:\+?63|0)(9\d{9})$/;

export function isPhMobile(raw: string): boolean {
  return PH_MOBILE.test(raw.replace(SEPARATORS, ""));
}
