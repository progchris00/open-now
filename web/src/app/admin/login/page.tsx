import { Suspense } from "react";

import { AdminRoot } from "@/admin/AdminRoot";
import { AdminSignIn } from "@/admin/sign-in/AdminSignIn";

/** UI4-1 Admin sign-in: password, then the authenticator code. */
export default function Page() {
  return (
    <AdminRoot>
      <Suspense>
        <AdminSignIn />
      </Suspense>
    </AdminRoot>
  );
}
