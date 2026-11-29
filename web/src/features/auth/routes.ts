import type { Account } from "@/api/auth";

type Role = NonNullable<Account["role"]>;

const HOME: Record<Role, string> = {
  customer: "/",
  merchant: "/merchant",
  rider: "/rider",
  admin: "/admin",
};

export function homeFor(role: Account["role"]): string {
  return role ? HOME[role] : "/";
}

/** Only same-site paths, so a sign-in link can't send people elsewhere. */
export function safeNext(next: string | undefined): string | null {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}
