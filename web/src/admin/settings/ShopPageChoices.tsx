"use client";

/**
 * UI15-6 Settings → Shop page: which figures a shop's Overview shows and
 * which periods it compares (each against the period before). Per admin.
 */
import { type ShopPagePref, useSetShopPagePref, useShopPagePref } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { type ChoiceRow, SortableChoiceList } from "./SortableChoiceList";

const FIGURES: Record<string, [string, string]> = {
  sales: ["Sales", "Delivered orders' item totals, with a bar against the period before"],
  orders: ["Orders", "How many orders were delivered"],
  avg_order_value: ["Average order", "Sales divided by orders"],
  acceptance_rate: ["Acceptance", "Orders accepted of those answered, last 30 days"],
};
const PERIODS: Record<string, [string, string]> = {
  today: ["Today", "So far today, against the same hours yesterday"],
  yesterday: ["Yesterday", "Against the day before"],
  week: ["This week", "Since Monday, against the same days last week"],
  month: ["This month", "Since the 1st, against the same days last month"],
  last_30: ["Last 30 days", "Against the 30 days before"],
};

function useSave(part: keyof ShopPagePref, noun: string) {
  const pref = useShopPagePref();
  const save = useSetShopPagePref();
  const toast = useToast();
  const onSave = (rows: ChoiceRow[], done: () => void) => {
    if (!pref.data || rows.length === 0) return;
    save.mutate({ ...pref.data, [part]: rows.map((r) => r.key) }, {
      onSuccess: () => {
        done();
        toast(`${noun} saved.`);
      },
      onError: (error) => toast(errorMessage(error, `${noun} could not be saved.`)),
    });
  };
  return { pref, saving: save.isPending, onSave };
}

function Wait({ pref }: { pref: ReturnType<typeof useShopPagePref> }) {
  if (pref.isError) return <ErrorState message="Your shop page choice could not be loaded." onRetry={() => void pref.refetch()} />;
  return <Skeleton label="Loading your shop page choice" lines={4} />;
}

export function ShopFiguresChoices() {
  const { pref, saving, onSave } = useSave("figures", "Figures");
  if (!pref.data) return <Wait pref={pref} />;
  return (
    <SortableChoiceList
      title="What the overview shows"
      headingId="shop-figures"
      intro="The figures on each shop's Overview. Drag ⋮⋮ to reorder."
      noun="figure"
      allKeys={Object.keys(FIGURES)}
      nameOf={(k) => FIGURES[k]?.[0] ?? k}
      describe={(k) => FIGURES[k]?.[1] ?? ""}
      saved={pref.data.figures.map((key) => ({ key }))}
      defaults={Object.keys(FIGURES).map((key) => ({ key }))}
      resetTitle="Reset the overview figures to the default?"
      resetBody="Sales, orders, average order and acceptance. Save to keep it."
      addBody="It shows on each shop's Overview."
      removeBody="It stops showing on each shop's Overview."
      emptyText="Keep at least one figure."
      saving={saving}
      onSave={onSave}
    />
  );
}

export function ShopPeriodsChoices() {
  const { pref, saving, onSave } = useSave("periods", "Periods");
  if (!pref.data) return <Wait pref={pref} />;
  return (
    <SortableChoiceList
      title="Periods to compare"
      headingId="shop-periods"
      intro="Each period shows a bar against the period just before it. Drag ⋮⋮ to reorder."
      noun="period"
      allKeys={Object.keys(PERIODS)}
      nameOf={(k) => PERIODS[k]?.[0] ?? k}
      describe={(k) => PERIODS[k]?.[1] ?? ""}
      saved={pref.data.periods.map((key) => ({ key }))}
      defaults={[{ key: "yesterday" }, { key: "week" }, { key: "month" }]}
      resetTitle="Reset the periods to the default?"
      resetBody="Yesterday, this week and this month. Save to keep it."
      addBody="It shows as another card on each shop's Overview."
      removeBody="It stops showing on each shop's Overview."
      emptyText="Keep at least one period."
      saving={saving}
      onSave={onSave}
    />
  );
}
