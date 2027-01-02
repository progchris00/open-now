/**
 * UI96: which door is open on Join (0 customer, 1 shop, 2 rider), so the
 * header's "Sign in" opens the sign-in card on that same role.
 */
import { useSyncExternalStore } from "react";

let chosen = 0;
const listeners = new Set<() => void>();

export function setJoinRole(index: number) {
  if (index === chosen) return;
  chosen = index;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const SIGN_IN_FOR = ["/sign-in?next=/", "/sign-in?next=/merchant", "/sign-in?next=/rider"];

/** The sign-in address for the open door. */
export function useJoinSignIn(): string {
  return (
    SIGN_IN_FOR[
      useSyncExternalStore(
        subscribe,
        () => chosen,
        () => 0,
      )
    ] ?? "/sign-in"
  );
}
