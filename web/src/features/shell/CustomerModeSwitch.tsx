"use client";

/** M8: the "Customer mode" switch on the merchant settings and rider account. */
import { useRouter } from "next/navigation";

import { setCustomerMode, useCustomerMode } from "@/lib/customer-mode";
import { cn } from "@/lib/cn";

export function CustomerModeSwitch() {
  const on = useCustomerMode();
  const router = useRouter();
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p id="customer-mode-label" className="font-bold">
          Customer mode
        </p>
        <p className="text-sm text-muted">Order from other shops with this account.</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="customer-mode-label"
        onClick={() => {
          setCustomerMode(!on);
          if (!on) router.push("/");
        }}
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors",
          on ? "bg-brand" : "bg-line",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute top-1 left-1 size-5 rounded-full bg-surface transition-transform",
            on && "translate-x-5",
          )}
        />
      </button>
    </div>
  );
}
