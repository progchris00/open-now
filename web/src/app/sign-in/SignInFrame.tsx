/**
 * UI38-2: sign-in stands on its own, with no app navigation before signing
 * in, and the rider look for everyone. UI86-1: the split entry frame (photo
 * panel and form); the facts name the three kinds of account that sign in here.
 */
import type { ReactNode } from "react";

import { AuthSplit } from "@/features/auth/AuthSplit";

export function SignInFrame({ children }: { children: ReactNode }) {
  return (
    <AuthSplit photo="/bg/join.webp" line="Local shops and riders, one mobile number." facts={["Customers", "Shops", "Riders"]}>
      {children}
    </AuthSplit>
  );
}
