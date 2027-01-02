import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";

import { ConfirmProvider } from "@/components/ui/confirm";

/** Render with a fresh query client that never retries, so errors show at once,
 * and the confirm dialogs (G2) the screens use. */
export function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrap = (element: ReactElement) => (
    <QueryClientProvider client={client}>
      <ConfirmProvider>{element}</ConfirmProvider>
    </QueryClientProvider>
  );
  const view = render(wrap(ui));
  // rerender keeps the same query client and providers.
  return { ...view, rerender: (next: ReactElement) => view.rerender(wrap(next)) };
}
