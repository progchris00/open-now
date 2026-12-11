"use client";

/**
 * UI14-2: the "Your console" sections of Settings, in one list. Adding a
 * section means one entry here; Settings renders it, the nav lists it and the
 * search finds it by its label, summary and keywords. The platform groups
 * ("Applies to everyone") come from the server (settings_store.registry).
 */
import type { LucideIcon } from "lucide-react";
import { ClipboardList, LayoutDashboard, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import type { ComponentType } from "react";

import { cn } from "@/lib/cn";

import { DashboardChoices } from "./DashboardChoices";
import { OrdersFiltersChoices } from "./OrdersFiltersChoices";
import { OrdersTableChoices } from "./OrdersTableChoices";
import { SearchChoices } from "./SearchChoices";
import { TablesChoices } from "./TablesChoices";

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
    label: "Orders",
    summary: "The columns and filters on the Orders page, and rows per page in every table.",
    scope: "you",
    icon: ClipboardList,
    keywords: ["orders page"],
    tabs: [
      { id: "columns", label: "Columns", component: OrdersTableChoices, keywords: ["columns", "order table", "rename column"] },
      { id: "filters", label: "Filters", component: OrdersFiltersChoices, keywords: ["filters", "rider filter", "total filter"] },
      { id: "tables", label: "Tables", component: TablesChoices, keywords: ["tables", "rows per page", "page size", "pagination", "rows"] },
    ],
  },
];

/** Old addresses map to the Orders section's tabs. */
const OLD: Record<string, { section: string; tab: string }> = {
  "orders-table": { section: "orders-page", tab: "columns" },
  "orders-filters": { section: "orders-page", tab: "filters" },
  tables: { section: "orders-page", tab: "tables" },
};

export function resolveSection(section: string | null, tab: string | null): { section: string | null; tab: string | null } {
  if (section && OLD[section]) return OLD[section];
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
  if (!section.tabs) {
    const Component = section.component!;
    return <Component />;
  }
  const active = section.tabs.find((t) => t.id === tab) ?? section.tabs[0];
  const Active = active.component;
  return (
    <div className="grid gap-4">
      <div role="tablist" aria-label={section.label} className="flex gap-1 border-b border-ad-line">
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
              "-mb-px min-h-10 border-b-2 px-3 font-semibold",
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
