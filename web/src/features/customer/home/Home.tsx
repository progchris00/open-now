"use client";

/**
 * C1 Choose your area and shop (S1-09.2).
 *
 * Phone: area, category chips, then one column of shop rows.
 * Tablet: shop cards in two columns. Desktop: categories and area on the
 * left, shop grid of three or four columns. Open shops first.
 */
import { useEffect, useState } from "react";

import { type ListedShop, useAreaShops, useCategories } from "@/api/catalog";
import { ApiError } from "@/api/client";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";
import { useAreaReady, useAreaStore } from "@/features/customer/area/store";
import { cn } from "@/lib/cn";

import { AreaPicker } from "./AreaPicker";
import { ShopCard } from "./ShopCard";

const ALL = "all";

function CategoryButtons({
  categories,
  selected,
  onSelect,
  variant,
}: {
  categories: { slug: string; name: string }[];
  selected: string;
  onSelect: (slug: string) => void;
  variant: "chips" | "list";
}) {
  return [{ slug: ALL, name: "All" }, ...categories].map((category) => (
    <button
      key={category.slug}
      type="button"
      aria-pressed={selected === category.slug}
      onClick={() => onSelect(category.slug)}
      className={cn(
        variant === "chips"
          ? "shrink-0 rounded-full border border-line px-4 py-1.5"
          : "w-full rounded-control px-3 py-2 text-left",
        selected === category.slug
          ? "bg-ink text-white"
          : "bg-surface text-ink hover:bg-canvas",
      )}
    >
      {category.name}
    </button>
  ));
}

function ShopSection({
  title,
  shops,
  names,
}: {
  title: string;
  shops: ListedShop[];
  names: Record<string, string>;
}) {
  if (shops.length === 0) return null;
  const id = `section-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h2 id={id} className="text-sm font-bold text-muted">
        {title}
      </h2>
      <div className="grid md:grid-cols-2 md:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
        {shops.map((shop) => (
          <ShopCard key={shop.id} shop={shop} categoryName={names[shop.category] ?? ""} />
        ))}
      </div>
    </section>
  );
}

export function Home() {
  const ready = useAreaReady();
  const areaId = useAreaStore((state) => state.areaId);
  const setArea = useAreaStore((state) => state.setArea);
  const shops = useAreaShops(ready ? areaId : null);
  const categories = useCategories();
  const [category, setCategory] = useState(ALL);

  const missingArea = shops.error instanceof ApiError && shops.error.status === 404;
  useEffect(() => {
    if (missingArea) setArea(null);
  }, [missingArea, setArea]);

  if (!ready) return <LoadingState />;
  if (areaId === null) return <AreaPicker onPick={setArea} />;

  const names = Object.fromEntries(
    (categories.data ?? []).map((item) => [item.slug, item.name]),
  );
  const visible = (shops.data?.shops ?? []).filter(
    (shop) => category === ALL || shop.category === category,
  );
  const area = shops.data?.area;

  return (
    <div className="grid gap-4 xl:grid-cols-[16rem_minmax(0,1fr)] xl:gap-8">
      <aside className="hidden xl:grid xl:content-start xl:gap-4">
        <Card className="grid gap-1 p-3">
          <h2 className="px-3 pb-1 font-bold">Categories</h2>
          <CategoryButtons
            categories={categories.data ?? []}
            selected={category}
            onSelect={setCategory}
            variant="list"
          />
        </Card>
      </aside>

      <div className="grid content-start gap-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold xl:text-2xl">
            {area ? `Shops in ${area.name}` : "Shops near you"}
          </h1>
          <button
            type="button"
            onClick={() => setArea(null)}
            aria-label={`Change area: ${area?.name ?? ""}`}
            className="shrink-0 rounded-control border border-line bg-surface px-3 py-1.5 text-sm font-bold"
          >
            Change area
          </button>
        </div>

        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 xl:hidden">
          <CategoryButtons
            categories={categories.data ?? []}
            selected={category}
            onSelect={setCategory}
            variant="chips"
          />
        </div>

        {area?.paused && (
          <p role="alert" className="rounded-card bg-warning-soft p-4 text-warning">
            Ordering is paused in {area.name}: {area.pause_reason}
          </p>
        )}

        {shops.isPending && <LoadingState label="Loading shops…" />}
        {shops.isError && !missingArea && (
          <ErrorState
            message="Shops could not be loaded."
            onRetry={() => void shops.refetch()}
          />
        )}
        {shops.data && visible.length === 0 && (
          <EmptyState title="No shops in this area yet." />
        )}
        <ShopSection
          title="Open now, delivers to you"
          shops={visible.filter((shop) => shop.is_open)}
          names={names}
        />
        <ShopSection
          title="Closed today"
          shops={visible.filter((shop) => !shop.is_open)}
          names={names}
        />
      </div>
    </div>
  );
}
