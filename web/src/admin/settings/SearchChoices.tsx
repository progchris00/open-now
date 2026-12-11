"use client";

/** UI8-1 Settings → Search: what the top-bar search covers, for this admin. */
import { useState } from "react";

import { ALL_SEARCH_TYPES, useSearchPreference, useSetSearchPreference } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { SaveBar } from "./SaveBar";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";

const LABELS: Record<string, string> = {
  order: "Orders",
  shop: "Shops",
  rider: "Riders",
  customer: "Customers",
  area: "Areas",
  page: "Pages",
  setting: "Settings",
};

function Editor({ saved }: { saved: string[] }) {
  const [types, setTypes] = useState(saved);
  const [last, setLast] = useState(saved);
  const save = useSetSearchPreference();
  const dirty = JSON.stringify(types) !== JSON.stringify(last);
  const toast = useToast();
  return (
    <section aria-labelledby="search-choices" className="grid gap-4 rounded-xl border border-ad-line bg-ad-surface p-4">
      <div>
        <h2 id="search-choices" className="text-[19px] font-bold">
          Search
        </h2>
        <p className="text-ad-muted">What the search at the top looks through. Only you see this choice.</p>
      </div>
      <fieldset aria-label="Search covers" className="grid gap-1 sm:grid-cols-2">
        {ALL_SEARCH_TYPES.map((type) => {
          const on = types.includes(type);
          const last = on && types.length === 1;
          return (
            <label key={type} className="flex min-h-10 items-center gap-2.5 rounded-lg px-2 hover:bg-ad-raised">
              <input
                type="checkbox"
                checked={on}
                disabled={last}
                onChange={() => setTypes(on ? types.filter((t) => t !== type) : ALL_SEARCH_TYPES.filter((t) => t === type || types.includes(t)))}
                className="size-4 accent-[var(--ad-green)]"
              />
              {LABELS[type]}
            </label>
          );
        })}
      </fieldset>
      <SaveBar
        dirty={dirty}
        saving={save.isPending}
        onSave={() =>
          save.mutate(types, {
            onSuccess: () => {
              setLast(types);
              toast("Search saved.");
            },
            onError: (error) => toast(errorMessage(error, "Search could not be saved.")),
          })
        }
        onDiscard={() => setTypes(last)}
        onReset={() => setTypes([...ALL_SEARCH_TYPES])}
      />
    </section>
  );
}

export function SearchChoices() {
  const pref = useSearchPreference();
  if (pref.isPending) return <Skeleton label="Loading your search choice" lines={3} />;
  if (pref.isError) return <ErrorState message="Your search choice could not be loaded." onRetry={() => void pref.refetch()} />;
  return <Editor saved={pref.data.types} />;
}
