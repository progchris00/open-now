"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { RiderGate } from "@/features/rider/RiderGate";
import { SupportChat } from "@/features/support/SupportChat";

/** UI61: the rider's chat with Openow; ?about= fills in the message (never sent). */
function Chat() {
  const draft = (useSearchParams().get("about") ?? "").slice(0, 500);
  return <RiderGate>{() => <SupportChat variant="messenger" draft={draft} back="/rider/support" />}</RiderGate>;
}

export default function Page() {
  return (
    <Suspense>
      <Chat />
    </Suspense>
  );
}
