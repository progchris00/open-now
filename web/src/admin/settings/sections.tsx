"use client";

/**
 * UI14-2: the "Your console" sections of Settings, in one list. Adding a
 * section means one entry here; Settings renders it, the nav lists it and the
 * search finds it by its label, summary and keywords. The platform groups
 * ("Applies to everyone") come from the server (settings_store.registry).
 */
import type { LucideIcon } from "lucide-react";
import { Bike, ChartColumn, ChartLine, ClipboardList, LayoutDashboard, MessageSquareWarning, ReceiptText, Rows3, Search, Star, Store, Wallet } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { type ComponentType, useEffect, useRef } from "react";

import { cn } from "@/lib/cn";

import { DashboardChoices } from "./DashboardChoices";
import { OrdersFiltersChoices } from "./OrdersFiltersChoices";
import { StartChoices, TileChoices } from "./PageViewChoices";
import { OrdersTableChoices } from "./OrdersTableChoices";
import { SearchChoices } from "./SearchChoices";
import { RiderFiguresChoices, RiderPeriodsChoices, ShopFiguresChoices, ShopPeriodsChoices } from "./ShopPageChoices";
import { TablesChoices } from "./TablesChoices";
import { TodayCardsChoices, TodayColumnsChoices, TodayFiltersChoices } from "./TodayChoices";

export type SectionTab = { id: string; label: string; component: ComponentType; keywords?: string[] };
export type PersonalSection = {
  id: string;
  label: string;
  summary: string;
  scope: "you";
  icon: LucideIcon;
  keywords: string[];
  component?: ComponentType;
  tabs?: SectionTab[];
};

export const PERSONAL_SECTIONS: PersonalSection[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    summary: "What your dashboard shows.",
    scope: "you",
    icon: LayoutDashboard,
    keywords: ["figures", "cards", "cash panel", "home", "custom figure"],
    component: DashboardChoices,
  },
  {
    id: "search",
    label: "Search",
    summary: "What the search at the top looks through.",
    scope: "you",
    icon: Search,
    keywords: ["command", "ctrl k", "find", "look up"],
    component: SearchChoices,
  },
  {
    id: "orders-page",
    label: "Orders view",
    summary: "How the Orders page looks for you.",
    scope: "you",
    icon: ClipboardList,
    keywords: ["orders page", "orders"],
    tabs: [
      { id: "columns", label: "What each order shows", component: OrdersTableChoices, keywords: ["columns", "order table", "rename column", "details"] },
      { id: "filters", label: "Ways to narrow the list", component: OrdersFiltersChoices, keywords: ["filters", "rider filter", "total filter", "narrow"] },
      // UI25-3
      { id: "tiles", label: "Tiles on top", component: () => <TileChoices page="orders" />, keywords: ["tiles", "figures", "orders today"] },
    ],
  },
  {
    id: "today-view",
    label: "Today's shops view",
    summary: "The cards, details and filters on Today's shops.",
    scope: "you",
    icon: Store,
    keywords: ["today's shops", "shops today", "check-in"],
    tabs: [
      { id: "cards", label: "Summary cards", component: TodayCardsChoices, keywords: ["cards", "open today", "no answer"] },
      { id: "columns", label: "What each shop shows", component: TodayColumnsChoices, keywords: ["columns", "hours", "reach"] },
      { id: "filters", label: "Ways to narrow the list", component: TodayFiltersChoices, keywords: ["filters", "location"] },
    ],
  },
  {
    id: "shop-page",
    label: "Shop page",
    summary: "What each shop's Overview shows and which periods it compares.",
    scope: "you",
    icon: ChartColumn,
    keywords: ["shop overview", "sales", "progress", "periods"],
    tabs: [
      { id: "figures", label: "What the overview shows", component: ShopFiguresChoices, keywords: ["figures", "sales", "orders", "acceptance"] },
      { id: "periods", label: "Periods to compare", component: ShopPeriodsChoices, keywords: ["yesterday", "week", "month", "periods"] },
    ],
  },
  {
    id: "rider-page",
    label: "Rider page",
    summary: "What each rider's Overview shows and which periods it compares.",
    scope: "you",
    icon: Bike,
    keywords: ["rider overview", "earnings", "deliveries", "periods"],
    tabs: [
      { id: "figures", label: "What the overview shows", component: RiderFiguresChoices, keywords: ["figures", "earnings", "deliveries", "offers"] },
      { id: "periods", label: "Periods to compare", component: RiderPeriodsChoices, keywords: ["yesterday", "week", "month", "periods"] },
    ],
  },
  // UI23-5: page views (tiles and what each page opens on).
  {
    id: "cash-view",
    label: "Cash & payments view",
    summary: "The tiles on Cash & payments and the list it opens on.",
    scope: "you",
    icon: Wallet,
    keywords: ["cash & payments", "money", "tiles", "cash problems", "payments"],
    tabs: [
      { id: "tiles", label: "Tiles on top", component: () => <TileChoices page="money" />, keywords: ["tiles", "figures"] },
      { id: "start", label: "What it opens on", component: () => <StartChoices page="money" />, keywords: ["first list", "default"] },
    ],
  },
  {
    id: "bills-view",
    label: "Monthly bills view",
    summary: "The tiles on Monthly bills, and the status and month it opens on.",
    scope: "you",
    icon: ReceiptText,
    keywords: ["monthly bills", "bills", "tiles", "overdue", "month"],
    tabs: [
      { id: "tiles", label: "Tiles on top", component: () => <TileChoices page="bills" />, keywords: ["tiles", "figures"] },
      { id: "start", label: "What it opens on", component: () => <StartChoices page="bills" />, keywords: ["status", "month", "default"] },
    ],
  },
  {
    id: "complaints-view",
    label: "Complaints view",
    summary: "The tiles on Complaints, the list it opens on and its order.",
    scope: "you",
    icon: MessageSquareWarning,
    keywords: ["complaints", "tiles", "oldest first", "blocked numbers"],
    tabs: [
      { id: "tiles", label: "Tiles on top", component: () => <TileChoices page="complaints" />, keywords: ["tiles", "figures"] },
      { id: "start", label: "What it opens on", component: () => <StartChoices page="complaints" />, keywords: ["order", "default", "blocked"] },
    ],
  },
  {
    id: "reviews-view",
    label: "Reviews view",
    summary: "The tiles on Reviews and the list it opens on.",
    scope: "you",
    icon: Star,
    keywords: ["reviews", "ratings", "tiles", "low ratings"],
    tabs: [
      { id: "tiles", label: "Tiles on top", component: () => <TileChoices page="reviews" />, keywords: ["tiles", "figures"] },
      { id: "start", label: "What it opens on", component: () => <StartChoices page="reviews" />, keywords: ["default"] },
    ],
  },
  {
    id: "reports-view",
    label: "Reports view",
    summary: "The section, dates and comparison Reports opens with.",
    scope: "you",
    icon: ChartLine,
    keywords: ["reports", "charts", "dates", "compare", "previous period"],
    component: () => <StartChoices page="reports" />,
  },
  {
    id: "rows-per-page",
    label: "Rows per page",
    summary: "How many rows every table shows at once.",
    scope: "you",
    icon: Rows3,
    keywords: ["tables", "rows per page", "page size", "pagination", "rows"],
    component: TablesChoices,
  },
];

/** Old addresses map to the Orders section's tabs. */
const OLD: Record<string, { section: string; tab: string }> = {
  "orders-table": { section: "orders-page", tab: "columns" },
  "orders-filters": { section: "orders-page", tab: "filters" },
  tables: { section: "rows-per-page", tab: "" },
};

export function resolveSection(section: string | null, tab: string | null): { section: string | null; tab: string | null } {
  if (section === "orders-page" && tab === "tables") return { section: "rows-per-page", tab: null };
  if (section && OLD[section]) return { section: OLD[section].section, tab: OLD[section].tab || null };
  const found = PERSONAL_SECTIONS.find((s) => s.id === section);
  if (found?.tabs) return { section: found.id, tab: found.tabs.some((t) => t.id === tab) ? tab : found.tabs[0].id };
  return { section, tab: null };
}

export function sectionHref(id: string, tab?: string | null) {
  return `/admin/settings?section=${id}${tab ? `&tab=${tab}` : ""}`;
}

/** A personal section's content; tabs (Orders) switch by address. */
export function PersonalPane({ section, tab }: { section: PersonalSection; tab: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const strip = useRef<HTMLDivElement>(null);
  // On narrow screens the tab row scrolls; keep the chosen tab in view.
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [tab]);
  if (!section.tabs) {
    const Component = section.component!;
    return <Component />;
  }
  const active = section.tabs.find((t) => t.id === tab) ?? section.tabs[0];
  const Active = active.component;
  return (
    <div className="grid gap-4">
      <div ref={strip} role="tablist" aria-label={section.label} className="flex gap-1 overflow-x-auto border-b border-ad-line">
        {section.tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={t.id === active.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => router.replace(`${pathname}?section=${section.id}&tab=${t.id}`, { scroll: false })}
            className={cn(
              "-mb-px min-h-10 shrink-0 border-b-2 px-3 font-semibold whitespace-nowrap",
              t.id === active.id ? "border-ad-green text-ad-green" : "border-transparent text-ad-muted hover:text-ad-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${active.id}`} aria-labelledby={`tab-${active.id}`}>
        <Active />
      </div>
    </div>
  );
}
