"use client";

import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";

import { reportRoleChange } from "@/admin/shell/useRole";
import { useMe } from "@/api/auth";
import { ConfirmProvider } from "@/components/ui/confirm";
import { useCartStore } from "@/features/customer/cart/store";
import { LiveUpdates } from "@/lib/live";

/** Server state for every screen. Retries and refetches suit weak signal. */
export function makeQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    // UI33-1: an admin whose role changed gets fresh buttons.
    mutationCache: new MutationCache({ onError: (error) => void reportRoleChange(client, error) }),
    defaultOptions: {
      queries: { staleTime: 15_000, retry: 2, refetchOnWindowFocus: true },
      mutations: { retry: 0 },
    },
  });
  return client;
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
