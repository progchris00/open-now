"use client";

/**
 * UI15-5: when an admin pokes the shop, the check-in pops up on the merchant's
 * screen (even mid-shift) within about 30 seconds, until it's answered.
 * "Later" hides it for this poke only; a new poke shows it again.
 */
import { useState } from "react";

import { useCheckIn } from "@/api/merchant";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

import { CheckInCard } from "./CheckInCard";

export function PokeDialog() {
  const checkIn = useCheckIn(30_000);
  const [hidden, setHidden] = useState<string | null>(null);
  const poke = checkIn.data?.poked_at ?? null;
  if (!poke || checkIn.data?.answer || hidden === poke) return null;
  return (
    <Dialog title="Are you open today?" onClose={() => setHidden(poke)}>
      <div className="grid gap-3">
        <p className="text-muted">Openow is asking. Answer so customers know if they can order from you today.</p>
        <CheckInCard onAnswered={() => setHidden(poke)} />
        <Button variant="ghost" className="justify-self-start" onClick={() => setHidden(poke)}>
          Later
        </Button>
      </div>
    </Dialog>
  );
}
