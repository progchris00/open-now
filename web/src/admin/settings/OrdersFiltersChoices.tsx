"use client";

/**
 * UI13-3 Settings → Orders page → Filters: which filters show above the
 * Orders table and in what order (UI14-2: built on SortableChoiceList).
 * Search and the view tabs always show. Per admin.
 */
import { useOrdersFilters, useSetOrdersFilters } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { DEFAULT_ORDER_FILTERS, ORDER_FILTER_HELP, ORDER_FILTER_KEYS, ORDER_FILTER_LABELS, type OrderFilterKey } from "../orders/filters";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { SortableChoiceList } from "./SortableChoiceList";

const known = (k: string): k is OrderFilterKey => (ORDER_FILTER_KEYS as readonly string[]).includes(k);

export function OrdersFiltersChoices() {
  const pref = useOrdersFilters();
  const save = useSetOrdersFilters();
  const toast = useToast();
  if (pref.isPending) return <Skeleton label="Loading your filters" lines={4} />;
  if (pref.isError) return <ErrorState message="Your filters could not be loaded." onRetry={() => void pref.refetch()} />;
  return (
    <SortableChoiceList
      title="Orders filters"
      headingId="orders-filters"
      intro="The filters above your Orders table and their order. Drag ⋮⋮ to reorder. Search and the view tabs always show. Only you see this choice."
      noun="filter"
      allKeys={[...ORDER_FILTER_KEYS]}
      nameOf={(k) => (known(k) ? ORDER_FILTER_LABELS[k] : k)}
      describe={(k) => (known(k) ? ORDER_FILTER_HELP[k] : "")}
      saved={(pref.data.filters as string[]).filter(known).map((key) => ({ key }))}
      defaults={DEFAULT_ORDER_FILTERS.map((key) => ({ key }))}
      resetTitle="Reset the Orders filters to the default?"
      resetBody="Date, Status, Area, Payment and Problem. Save to keep it."
      addBody="It shows at the end of the filter bar; drag it to change its place."
      removeBody="It stops showing above your Orders table. If it is set in a link, it still applies and shows as a chip you can clear."
      emptyText="No filters: only search and the view tabs show. Add one with Add filter."
      saveLabel="Save filters"
      saving={save.isPending}
      onSave={(rows, done) =>
        save.mutate(
          rows.map((r) => r.key),
          {
            onSuccess: () => {
              done();
              toast("Filters saved.");
            },
            onError: (error) => toast(errorMessage(error, "The filters could not be saved.")),
          },
        )
      }
    />
  );
}
