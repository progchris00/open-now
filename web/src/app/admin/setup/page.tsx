import { Suspense } from "react";

import { AdminRoot } from "@/admin/AdminRoot";
import { AdminSetup } from "@/admin/sign-in/AdminSetup";

/** UI34-2: a new admin sets their password from the setup link. */
export default function Page() {
  return (
    <AdminRoot>
      <Suspense>
        <AdminSetup />
      </Suspense>
    </AdminRoot>
  );
}
