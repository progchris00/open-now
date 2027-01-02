/**
 * UI38-2: sign-in stands on its own, with no app navigation before signing
 * in. UI87-1: the page draws its own entry frame (it knows the next page, so
 * the world), so this frame only passes the page through.
 */
import type { ReactNode } from "react";

export function SignInFrame({ children }: { children: ReactNode }) {
  return children;
}
