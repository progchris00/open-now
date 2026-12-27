/**
 * UI46-3: one icon per kind of activity (and per waiting queue), shared by the
 * dashboard's Recent activity, the bell and the Notifications page. The icon
 * is decorative: the words beside it still say what happened.
 */
import {
  Bike,
  Circle,
  ClipboardList,
  MapPin,
  MapPinOff,
  MessageSquare,
  MessageSquareWarning,
  Package,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/cn";

import type { Group } from "../audit/words";
import type { CountKey } from "../notifications/shared";

export const LOOK: Record<Group, { icon: LucideIcon; tint: string }> = {
  shop: { icon: Store, tint: "bg-ad-green/12 text-ad-green" },
  rider: { icon: Bike, tint: "bg-ad-blue/12 text-ad-blue" },
  order: { icon: Package, tint: "bg-ad-amber/15 text-ad-amber-ink" },
  area: { icon: MapPin, tint: "bg-ad-green/12 text-ad-green" },
  "area-paused": { icon: MapPinOff, tint: "bg-ad-red/12 text-ad-red" },
  money: { icon: Wallet, tint: "bg-ad-ink/8 text-ad-ink" },
  setting: { icon: SlidersHorizontal, tint: "bg-ad-ink/6 text-ad-muted" },
  security: { icon: ShieldCheck, tint: "bg-ad-ink/6 text-ad-muted" },
  talk: { icon: MessageSquare, tint: "bg-ad-blue/12 text-ad-blue" },
  other: { icon: Circle, tint: "bg-ad-ink/6 text-ad-muted" },
};

const NEED: Record<CountKey, LucideIcon> = {
  shops_pending: Store,
  riders_pending: Bike,
  needs_rider: ClipboardList,
  complaints: MessageSquareWarning,
  payments: Wallet,
  bills_overdue: ReceiptText,
};

const SIZE = { sm: "size-8 rounded-lg [&>svg]:size-4", md: "size-9 rounded-xl [&>svg]:size-[18px]", lg: "size-11 rounded-xl [&>svg]:size-5" };

/** The tile for an activity row (by its kind). */
export function KindIcon({ group, size = "md" }: { group: Group; size?: keyof typeof SIZE }) {
  const { icon: Icon, tint } = LOOK[group];
  return (
    <span data-icon={group} aria-hidden="true" className={cn("grid shrink-0 place-content-center", SIZE[size], tint)}>
      <Icon />
    </span>
  );
}

/** The tile for a waiting queue (always the waiting colour). */
export function NeedIcon({ need, size = "md" }: { need: CountKey; size?: keyof typeof SIZE }) {
  const Icon = NEED[need];
  return (
    <span data-icon={need} aria-hidden="true" className={cn("grid shrink-0 place-content-center bg-ad-amber/15 text-ad-amber-ink", SIZE[size])}>
      <Icon />
    </span>
  );
}
