"use client";

/**
 * Search results on the home page (S1-12.2): matching shops as the usual
 * cards, then matching items, each linking to its shop.
 */
import Link from "next/link";

import { type SearchResults as Results } from "@/api/catalog";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

import { ShopCard } from "./ShopCard";

type SearchResultsProps = {
  q: string;
  results: Results;
  names: Record<string, string>;
};

export function SearchResults({ q, results, names }: SearchResultsProps) {
  if (results.shops.length === 0 && results.products.length === 0) {
    return <EmptyState title={`Nothing matches “${q}”. Try another word or category.`} />;
  }
  return (
    <div className="grid gap-6">
      {results.shops.length > 0 && (
        <section aria-labelledby="found-shops" className="grid gap-2">
          <h2 id="found-shops" className="text-sm font-bold text-muted">
            Shops
          </h2>
          <div className="grid md:grid-cols-2 md:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
            {results.shops.map((shop) => (
              <ShopCard key={shop.id} shop={shop} categoryName={names[shop.category] ?? ""} />
            ))}
          </div>
        </section>
      )}
      {results.products.length > 0 && (
        <section aria-labelledby="found-items" className="grid gap-2">
          <h2 id="found-items" className="text-sm font-bold text-muted">
            Items
          </h2>
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {results.products.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/shops/${item.shop_id}`}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-card border border-line bg-surface p-3",
                    !item.can_order && "opacity-60",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{item.name}</span>
                    <span className="block text-sm text-muted">
                      {formatPeso(item.price)} · {item.shop_name}
                    </span>
                  </span>
                  {!item.can_order && <Badge>Closed</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
