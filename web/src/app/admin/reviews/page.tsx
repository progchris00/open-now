"use client";

import { AdminGate } from "@/features/admin/AdminGate";
import { ReviewsScreen } from "@/features/admin/ReviewsScreen";

export default function Page() {
  return <AdminGate>{() => <ReviewsScreen />}</AdminGate>;
}
