"use client";

/**
 * UI32-1: what this admin may change. Support admins see every page, but the
 * actions only a Full admin can take are hidden (the server refuses them
 * anyway; see accounts/permissions.py SUPPORT_CAN_WRITE).
 */
import { createElement, Fragment, type ReactNode } from "react";

import { useMe } from "@/api/auth";

export function useCanChange(): boolean {
  const me = useMe();
  return me.data?.admin_access !== "support";
}

/** Renders its children only for Full admins. */
export function FullOnly({ children }: { children: ReactNode }) {
  return useCanChange() ? createElement(Fragment, null, children) : null;
}
