"use client";

/**
 * UI4-2: which detail drawer is open lives in the URL (?open=order-41), so
 * a link can be shared and a reload keeps it. Other params stay.
 */
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

export function useOpenParam(): [string | null, (value: string | null) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const open = params.get("open");
  const setOpen = useCallback(
    (value: string | null) => {
      const next = new URLSearchParams(params.toString());
      if (value) next.set("open", value);
      else next.delete("open");
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [router, pathname, params],
  );
  return [open, setOpen];
}
