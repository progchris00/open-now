"use client";

/**
 * UI13-4: Export the Orders list (CSV, Excel or PDF) exactly as filtered on
 * screen, all pages, with the admin's columns. Asks first with the count and
 * the filters in words; long PDFs are cut at 2,000 rows and say so.
 */
import { Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useAdminAreas, useAdminRiders, useAdminShops } from "@/api/admin";

import { Button } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { useToast } from "../ui/toast";
import { filterWords } from "./FilterBar";

const KINDS = [
  { file: "csv", label: "CSV", name: "CSV" },
  { file: "xlsx", label: "Excel (.xlsx)", name: "Excel" },
  { file: "pdf", label: "PDF", name: "PDF" },
] as const;
type Kind = (typeof KINDS)[number];
export const EXPORT_CAPS: Record<Kind["file"], number> = { csv: 50_000, xlsx: 50_000, pdf: 2_000 };

const n = (v: number) => v.toLocaleString("en-PH");

function fileNameFrom(header: string | null, fallback: string): string {
  const match = header?.match(/filename="?([^";]+)"?/);
  return match?.[1] ?? fallback;
}

export function ExportMenu({ count, filters, params }: { count: number; filters: Record<string, string>; params: URLSearchParams }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const confirm = useAdminConfirm();
  const toast = useToast();
  const areas = useAdminAreas();
  const riders = useAdminRiders();
  const shops = useAdminShops(Boolean(params.get("shop")));

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const esc = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const run = async (kind: Kind) => {
    setOpen(false);
    const cap = EXPORT_CAPS[kind.file];
    const rows = Math.min(count, cap);
    const words = filterWords(params, { areas: areas.data, shops: shops.data, riders: riders.data });
    if (filters.q) words.unshift(`Search: “${filters.q}”`);
    // The query is fixed now: what the confirm shows is what is exported.
    const query = new URLSearchParams({ file: kind.file });
    for (const [key, value] of Object.entries(filters)) if (value && key !== "page" && key !== "page_size") query.set(key, value);
    const answer = await confirm({
      title: `Export ${n(rows)} ${rows === 1 ? "order" : "orders"} as ${kind.name}?`,
      body: (
        <span className="grid gap-2">
          <span>{words.length ? words.join(" · ") : "No filters: every order."}</span>
          <span className="text-ad-muted">With your Orders table columns, every page.</span>
          {count > cap && (
            <span className="font-semibold text-ad-amber-ink">
              Only the first {n(cap)} of {n(count)} orders are included. Narrow the filters{kind.file === "pdf" ? " or export as Excel" : ""} to get them all.
            </span>
          )}
        </span>
      ),
      confirmLabel: "Export",
    });
    if (!answer.ok) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/orders/export?${query}`, { credentials: "same-origin" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { detail?: string } | null;
        toast(body?.detail ?? "The export could not be made. Try again.");
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileNameFrom(response.headers.get("Content-Disposition"), `openow-orders.${kind.file}`);
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(`Exported ${n(rows)} ${rows === 1 ? "order" : "orders"}.`);
    } catch {
      toast("The export could not be made. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={box} className="relative">
      <Button
        variant="secondary"
        size="sm"
        className="min-h-10 shrink-0"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={count === 0 || busy}
        title={count === 0 ? "Nothing to export" : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Download aria-hidden="true" className="size-4" /> <span className="max-[400px]:sr-only">{busy ? "Exporting…" : "Export"}</span>
      </Button>
      {open && (
        <div role="menu" aria-label="Export as" className="absolute right-0 z-30 mt-1 grid w-48 gap-0.5 rounded-xl border border-ad-line bg-ad-surface p-1.5 shadow-lg">
          {KINDS.map((kind) => (
            <button
              key={kind.file}
              type="button"
              role="menuitem"
              onClick={() => void run(kind)}
              className="rounded-lg px-2 py-1.5 text-left font-semibold hover:bg-ad-raised focus:bg-ad-raised"
            >
              {kind.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
