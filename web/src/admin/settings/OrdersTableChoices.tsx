"use client";

/**
 * UI11-5 / UI12-1 Settings → Orders page → Columns: which columns show, in
 * what order and under what name (UI14-2: built on SortableChoiceList).
 * Order # is locked first; Status can't be removed. Per admin.
 */
import { type OrderColumnPref, useOrdersTable, useSetOrdersTable } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { DEFAULT_ORDER_COLUMNS, FIXED_COLUMNS, ORDER_COLUMN_KEYS, ORDER_COLUMN_LABELS } from "../orders/columns";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { SortableChoiceList } from "./SortableChoiceList";

const nameOf = (key: string) => (key === "id" ? "Order #" : ORDER_COLUMN_LABELS[key] ?? key);

const DESCRIBE: Record<string, string> = {
  placed: "When it was ordered",
  shop: "The shop",
  location: "Barangay and area",
  customer: "Name and phone",
  total: "The order total",
  area: "Its service area",
  payment: "Cash or online",
  rider: "Who is delivering it",
  items: "How many items",
  discount: "Whether a Senior/PWD ID was used",
  waiting: "How long it has waited",
  delivered_at: "When it reached the door",
};

export function OrdersTableChoices() {
  const pref = useOrdersTable();
  const save = useSetOrdersTable();
  const toast = useToast();
  if (pref.isPending) return <Skeleton label="Loading your columns" lines={4} />;
  if (pref.isError) return <ErrorState message="Your columns could not be loaded." onRetry={() => void pref.refetch()} />;
  return (
    <SortableChoiceList
      title="Orders table"
      headingId="orders-table"
      intro="The columns on the Orders page, their order and their names. Drag ⋮⋮ to reorder. Only you see this choice."
      noun="column"
      allKeys={ORDER_COLUMN_KEYS}
      nameOf={nameOf}
      describe={(key) => DESCRIBE[key] ?? ""}
      saved={pref.data.columns as OrderColumnPref[]}
      defaults={DEFAULT_ORDER_COLUMNS.map((key) => ({ key }))}
      lockFirst
      fixed={FIXED_COLUMNS}
      rename={(key) => ORDER_COLUMN_LABELS[key]}
      resetTitle="Reset the Orders table to the default columns?"
      resetBody="Your order and names go back to the default. Save to keep it."
      addBody="It shows at the end of your Orders table; drag it to change its place."
      removeBody="It stops showing on your Orders table. You can add it back any time."
      saveLabel="Save columns"
      saving={save.isPending}
      onSave={(rows, done) =>
        save.mutate(rows, {
          onSuccess: () => {
            done();
            toast("Columns saved.");
          },
          onError: (error) => toast(errorMessage(error, "The columns could not be saved.")),
        })
      }
    />
  );
}
