/**
 * One shop on the home page (C1). A row on phones, a card in the grid on
 * tablet and desktop. Closed shops are greyed with ordering off.
 */
import Link from "next/link";

import type { ListedShop } from "@/api/catalog";
import { Badge } from "@/components/ui/badge";
import { Photo } from "@/components/ui/photo";
import { cn } from "@/lib/cn";
import { formatPeso } from "@/lib/money";

type ShopCardProps = { shop: ListedShop; categoryName: string };

export function ShopCard({ shop, categoryName }: ShopCardProps) {
  const hours = shop.opens && shop.closes ? `${shop.opens}–${shop.closes}` : null;
  return (
    <Link
      href={`/shops/${shop.id}`}
      className={cn(
        "flex items-center gap-3 border-b border-line bg-surface py-3 md:grid md:items-stretch md:gap-2 md:rounded-card md:border md:p-3",
        !shop.is_open && "opacity-60",
      )}
    >
      <Photo
        src={shop.photo_url}
        alt={shop.name}
        label="Shop photo"
        className="size-16 min-h-0 shrink-0 md:h-32 md:w-full"
        placeholderClassName="text-[0] md:text-sm"
        sizes="(min-width: 768px) 20rem, 4rem"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{shop.name}</p>
        <p className="truncate text-sm text-muted">
          {shop.is_open
            ? [categoryName, hours, `${formatPeso(shop.delivery_fee_estimate)} delivery`]
                .filter(Boolean)
                .join(" · ")
            : "Closed today, ordering off"}
        </p>
      </div>
      <Badge tone={shop.is_open ? "good" : "neutral"} className="shrink-0 md:justify-self-start">
        {shop.is_open ? "Open" : "Closed"}
      </Badge>
    </Link>
  );
}
