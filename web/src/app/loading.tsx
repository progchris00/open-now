"use client";

import { useT } from "@/i18n/I18nProvider";

export default function Loading() {
  const t = useT();
  return (
    <p className="p-8 text-center text-muted" role="status">
      {t("Loading…")}
    </p>
  );
}
