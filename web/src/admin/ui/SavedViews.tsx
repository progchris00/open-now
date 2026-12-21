"use client";

/**
 * UI31-6: saved views. A bookmark icon beside Filters opens a small panel:
 * the admin's saved filter sets for this page (a click applies one), save
 * the current filters under a name, delete with ×. At most 10 a page.
 */
import { Bookmark, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useId, useRef, useState } from "react";

import { type SavedViewPage, useSavedViews, useSetSavedViews } from "@/api/admin";
import { errorMessage } from "@/api/client";

import { Button, IconButton } from "./button";
import { Input } from "./field";
import { useFocusTrap } from "./focus";

const MAX = 10;

export function SavedViews({ page }: { page: SavedViewPage }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const views = useSavedViews(page, open);
  const save = useSetSavedViews(page);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = useCallback(() => setOpen(false), []);
  useFocusTrap(panel, open, close);

  const current = new URLSearchParams(params.toString());
  current.delete("open");
  const list = views.data ?? [];
  const trimmed = name.trim();
  const clash = list.some((v) => v.name.toLowerCase() === trimmed.toLowerCase());

  const apply = (query: string) => {
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    setOpen(false);
  };

  return (
    <div className="relative">
      <IconButton label="Saved views" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="border border-ad-field">
        <Bookmark aria-hidden="true" className="size-5" />
      </IconButton>
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-labelledby={titleId}
          className="absolute top-full right-0 z-40 mt-2 grid w-[min(20rem,calc(100vw-2rem))] gap-3 rounded-xl border border-ad-line bg-ad-surface p-3 shadow-xl"
        >
          <h2 id={titleId} className="font-bold">
            Saved views
          </h2>
          {views.isPending ? (
            <p className="text-sm text-ad-muted">Loading…</p>
          ) : list.length === 0 ? (
            <p className="text-sm text-ad-muted">None yet. Set the filters, then save them here.</p>
          ) : (
            <ul className="grid gap-1">
              {list.map((v) => (
                <li key={v.name} className="flex items-center gap-1">
                  <button type="button" onClick={() => apply(v.query)} className="min-h-9 min-w-0 flex-1 truncate rounded-md px-2 text-left hover:bg-ad-raised">
                    {v.name}
                  </button>
                  <IconButton label={`Delete ${v.name}`} tipAlign="end" onClick={() => save.mutate(list.filter((x) => x.name !== v.name))}>
                    <X aria-hidden="true" className="size-4" />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
          <form
            className="grid gap-2 border-t border-ad-line pt-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!trimmed || clash || list.length >= MAX) return;
              save.mutate([...list, { name: trimmed, query: current.toString() }], { onSuccess: () => setName("") });
            }}
          >
            <label className="grid gap-1 text-sm font-semibold">
              Name this view
              <Input value={name} maxLength={40} onChange={(event) => setName(event.target.value)} />
            </label>
            {clash && <p className="text-sm text-ad-red">A view already has that name.</p>}
            {list.length >= MAX && <p className="text-sm text-ad-muted">At most {MAX} views. Delete one first.</p>}
            {save.isError && <p className="text-sm text-ad-red">{errorMessage(save.error, "It couldn't be saved.")}</p>}
            <Button type="submit" size="sm" variant="secondary" disabled={!trimmed || clash || list.length >= MAX || save.isPending}>
              Save this view
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
