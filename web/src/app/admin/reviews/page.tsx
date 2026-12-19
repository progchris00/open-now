"use client";

import { ReviewsDesk } from "@/admin/trust/ReviewsDesk";
import { AdminGate } from "@/features/admin/AdminGate";

/** UI4-8 Reviews. */
export default function Page() {
  return <AdminGate>{() => <ReviewsDesk />}</AdminGate>;
}
