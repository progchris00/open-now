"use client";

/** UI58: a paused customer sees the paused notice over the customer app. */
import { useMe } from "@/api/auth";

import { PausedFor } from "./PausedNotice";

export function CustomerPaused() {
  const me = useMe();
  if (me.data?.role !== "customer" || me.data.status !== "paused") return null;
  return <PausedFor who="customer" reason={me.data.status_reason ?? ""} />;
}
