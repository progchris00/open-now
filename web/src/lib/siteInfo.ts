/**
 * UI102: Openow's public contact and social details, in one place.
 *
 * TODO(owner): these are PLACEHOLDERS until the real ones are confirmed.
 * Replace each value (or set it to "" to hide it everywhere) before release.
 */
export const SITE = {
  email: "support@openow.ph",
  phone: "+63 917 000 0000",
  /** Shown as the service area; no street address until there is an office. */
  area: "Aklan, Philippines",
  social: {
    facebook: "https://www.facebook.com/openow.ph",
    instagram: "https://www.instagram.com/openow.ph",
    tiktok: "https://www.tiktok.com/@openow.ph",
  },
} as const;

/** "tel:" wants the digits only. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
