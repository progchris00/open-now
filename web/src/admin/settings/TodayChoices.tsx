"use client";

/**
 * UI15-4 Settings → Today's shops view: the summary cards, what each shop
 * shows in the table, and the ways to narrow the list. Per admin; built on
 * SortableChoiceList (drag, add, remove, reset, one save bar).
 */
import { type ShopsTodayPref, useSetShopsTodayPref, useShopsTodayPref } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { CARD_HELP, CARD_LABELS, type Card } from "../areas/ShopsTodayDesk";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { type ChoiceRow, SortableChoiceList } from "./SortableChoiceList";

const CARDS = Object.keys(CARD_LABELS) as Card[];

const COLUMN_LABELS: Record<string, string> = {
  shop: "Shop",
  checkin: "Check-in",
  hours: "Hours today",
  checked_in_at: "Checked in at",
  now: "Now",
  reach: "Reach",
  poke: "Poke",
  area: "Area",
  barangay: "Barangay",
  category: "Type",
};
const COLUMN_HELP: Record<string, string> = {
  checkin: "Today's answer",
  hours: "The hours that apply today",
  checked_in_at: "When they answered",
  now: "Open or closed this minute",
  reach: "Call, text and map icons",
  poke: "Remind a shop that hasn't answered",
  area: "Its service area",
  barangay: "Where the shop is",
  category: "What it sells",
};
const DEFAULT_COLUMNS = ["shop", "checkin", "hours", "checked_in_at", "now", "reach", "poke"];

const FILTER_LABELS: Record<string, string> = { location: "Location", search: "Find a shop", category: "Type" };
const FILTER_HELP: Record<string, string> = {
  location: "All locations, an area, or a province, city or barangay",
  search: "Type a shop or barangay name",
  category: "What the shop sells",
};

function useSave(part: keyof ShopsTodayPref, noun: string) {
  const pref = useShopsTodayPref();
  const save = useSetShopsTodayPref();
  const toast = useToast();
  const onSave = (rows: ChoiceRow[], done: () => void) => {
    if (!pref.data) return;
    const value = part === "columns" ? rows : rows.map((r) => r.key);
    save.mutate({ ...pref.data, [part]: value } as ShopsTodayPref, {
      onSuccess: () => {
        done();
        toast(`${noun} saved.`);
      },
      onError: (error) => toast(errorMessage(error, `${noun} could not be saved.`)),
    });
  };
  return { pref, saving: save.isPending, onSave };
}

function Loading({ pref }: { pref: ReturnType<typeof useShopsTodayPref> }) {
  if (pref.isError) return <ErrorState message="Your Today's shops view could not be loaded." onRetry={() => void pref.refetch()} />;
  return <Skeleton label="Loading your Today's shops view" lines={4} />;
}

export function TodayCardsChoices() {
  const { pref, saving, onSave } = useSave("cards", "Cards");
  if (!pref.data) return <Loading pref={pref} />;
  return (
    <SortableChoiceList
      title="Summary cards"
      headingId="today-cards"
      intro="The cards at the top of Today's shops and their order. Each card also filters the table. Drag ⋮⋮ to reorder."
      noun="card"
      allKeys={CARDS}
      nameOf={(k) => CARD_LABELS[k as Card] ?? k}
      describe={(k) => CARD_HELP[k as Card] ?? ""}
      saved={pref.data.cards.map((key) => ({ key }))}
      defaults={CARDS.map((key) => ({ key }))}
      resetTitle="Reset the summary cards to the default?"
      resetBody="All five cards, in the usual order. Save to keep it."
      addBody="It shows at the end of the cards; drag it to change its place."
      removeBody="It stops showing at the top of Today's shops."
      emptyText="Keep at least one card."
      saving={saving}
      onSave={(rows, done) => (rows.length ? onSave(rows, done) : undefined)}
    />
  );
}

export function TodayColumnsChoices() {
  const { pref, saving, onSave } = useSave("columns", "Columns");
  if (!pref.data) return <Loading pref={pref} />;
  return (
    <SortableChoiceList
      title="What each shop shows"
      headingId="today-columns"
      intro="Pick, order and rename the details in each row of Today's shops. Drag ⋮⋮ to reorder."
      noun="column"
      allKeys={Object.keys(COLUMN_LABELS)}
      nameOf={(k) => COLUMN_LABELS[k] ?? k}
      describe={(k) => COLUMN_HELP[k] ?? ""}
      saved={pref.data.columns}
      defaults={DEFAULT_COLUMNS.map((key) => ({ key }))}
      lockFirst
      rename={(k) => COLUMN_LABELS[k] ?? k}
      resetTitle="Reset what each shop shows to the default?"
      resetBody="Your order and names go back to the default. Save to keep it."
      addBody="It shows at the end of each row; drag it to change its place."
      removeBody="It stops showing in Today's shops. You can add it back any time."
      saving={saving}
      onSave={onSave}
    />
  );
}

export function TodayFiltersChoices() {
  const { pref, saving, onSave } = useSave("filters", "Filters");
  if (!pref.data) return <Loading pref={pref} />;
  return (
    <SortableChoiceList
      title="Ways to narrow the list"
      headingId="today-filters"
      intro="The filters above the table and their order. The summary cards always filter too. Drag ⋮⋮ to reorder."
      noun="filter"
      allKeys={Object.keys(FILTER_LABELS)}
      nameOf={(k) => FILTER_LABELS[k] ?? k}
      describe={(k) => FILTER_HELP[k] ?? ""}
      saved={pref.data.filters.map((key) => ({ key }))}
      defaults={[{ key: "location" }, { key: "search" }]}
      resetTitle="Reset the filters to the default?"
      resetBody="Location and Find a shop. Save to keep it."
      addBody="It shows at the end of the filters; drag it to change its place."
      removeBody="It stops showing above Today's shops."
      emptyText="No filters: only the summary cards narrow the list."
      saving={saving}
      onSave={onSave}
    />
  );
}
