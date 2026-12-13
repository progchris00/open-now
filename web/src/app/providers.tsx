"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";

import { useMe } from "@/api/auth";
import { ConfirmProvider } from "@/components/ui/confirm";
import { useCartStore } from "@/features/customer/cart/store";
import { LiveUpdates } from "@/lib/live";

/** Server state for every screen. Retries and refetches suit weak signal. */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 15_000, retry: 2, refetchOnWindowFocus: true },
      mutations: { retry: 0 },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  useEffect(() => {
    void useCartStore.persist.rehydrate();
  }, []);
  return (
    <QueryClientProvider client={client}>
      <Live />
      <ConfirmProvider>{children}</ConfirmProvider>
    </QueryClientProvider>
  );
}

/** UI18-4: the live-updates stream for whoever is signed in. */
function Live() {
  const me = useMe();
  return <LiveUpdates signedIn={Boolean(me.data)} role={me.data?.role} />;
}
