import { CustomerScreen } from "../customer/CustomerScreens";
import { DeliveryScreen } from "../delivery/DeliveryScreens";
import { SupportScreen } from "../support/SupportScreens";

export type PrototypeScreenKind =
  | "area-picker"
  | "home"
  | "business"
  | "delivery-details"
  | "order-status"
  | "delivered"
  | "rider-arrived"
  | "order-states"
  | "unusual-activity"
  | "inquiry"
  | "verify";

export function PrototypeScreen({ kind, entityId = "preview" }: { kind: PrototypeScreenKind; entityId?: string }) {
  if (kind === "area-picker" || kind === "home" || kind === "business") {
    return <CustomerScreen kind={kind} />;
  }
  if (kind === "delivery-details" || kind === "order-status" || kind === "delivered" || kind === "rider-arrived" || kind === "order-states" || kind === "unusual-activity") {
    return <DeliveryScreen kind={kind} entityId={entityId} />;
  }
  return <SupportScreen kind={kind} />;
}
