"use client";

/**
 * UI32-1 / UI33-1: what this admin may change. Every admin sees every page;
 * a button shows only when the admin's role has one of the capabilities it
 * needs. The server decides the list (accounts/roles.py) and sends it as
 * me.admin_caps; this file never lists what a role may do. The server
 * refuses anyway, so this is convenience, not the guard.
 */
import type { QueryClient } from "@tanstack/react-query";
import { createElement, Fragment, type ReactNode } from "react";

import { useMe } from "@/api/auth";

export type Cap = "messages" | "complaints" | "dispatch" | "operations" | "approvals" | "money" | "trust" | "export" | "settings" | "team";

/** True when this admin has any of `caps`. If the server sends no caps (an
 * older server, or a test without them), Full or no role means everything and
 * any other role means nothing. Admin pages render only after the admin gate
 * has loaded `me`, so nothing flashes; the server refuses regardless. */
export function useCan(...caps: Cap[]): boolean {
  const me = useMe();
  const have = me.data?.admin_caps;
  if (have == null) return (me.data?.admin_access ?? "full") === "full";
  return caps.some((cap) => have.includes(cap));
}

/** Renders its children only when this admin has one of `cap`. */
export function Can({ cap, children }: { cap: Cap | Cap[]; children: ReactNode }) {
  const allowed = useCan(...(Array.isArray(cap) ? cap : [cap]));
  return allowed ? createElement(Fragment, null, children) : null;
}

/** A 403 role_cannot means the role changed under us: reload who I am so
 * the buttons follow. Returns whether it was one. */
export function reportRoleChange(client: QueryClient, error: unknown): boolean {
  const e = error as { status?: number; body?: { code?: string } } | null;
  if (e?.status !== 403 || e.body?.code !== "role_cannot") return false;
  void client.invalidateQueries({ queryKey: ["me"] });
  return true;
}
