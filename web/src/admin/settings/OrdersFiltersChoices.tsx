"use client";

/**
 * UI13-3 Settings → Orders filters: which filters show on the Orders page and
 * in what order. Drag ⋮⋮ to reorder; delete, add and reset ask first; nothing
 * is saved until Save filters. Per admin. Search and the view tabs always show.
 */
import { closestCenter, DndContext, type DragEndEvent, PointerSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { useOrdersFilters, useSetOrdersFilters } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { cn } from "@/lib/cn";

import { DEFAULT_ORDER_FILTERS, ORDER_FILTER_HELP, ORDER_FILTER_KEYS, ORDER_FILTER_LABELS, type OrderFilterKey } from "../orders/filters";
import { Button, IconButton } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";

const silent = () => undefined;
const QUIET = {
  screenReaderInstructions: { draggable: "" },
  announcements: { onDragStart: silent, onDragMove: silent, onDragOver: silent, onDragEnd: silent, onDragCancel: silent },
};

function Row({
  name,
  index,
  count,
  onMove,
  onDelete,
  keys,
}: {
  name: OrderFilterKey;
  index: number;
  count: number;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
  keys: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const label = ORDER_FILTER_LABELS[name];
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: name });
  const node = useRef<HTMLLIElement | null>(null);
  useLayoutEffect(() => {
    if (!node.current) return;
    node.current.style.transform = CSS.Transform.toString(transform) ?? "";
    node.current.style.transition = transition ?? "";
  }, [transform, transition]);
  return (
    <li
      ref={(element) => {
        node.current = element;
        setNodeRef(element);
      }}
      data-key={name}
      className={cn("flex items-center gap-2 rounded-lg bg-ad-raised px-2 py-1.5", isDragging && "relative z-10 shadow-lg")}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-roledescription="sortable"
        aria-label={`Drag ${label} to reorder`}
        onKeyDown={keys}
        className="grid size-8 cursor-grab touch-none place-content-center rounded-md text-ad-muted hover:bg-ad-surface active:cursor-grabbing"
      >
        <GripVertical aria-hidden="true" className="size-4" />
      </button>
      <span className="grid min-w-0 flex-1">
        <span className="font-semibold">{label}</span>
        <span className="text-xs text-ad-muted">{ORDER_FILTER_HELP[name]}</span>
      </span>
      <span className="flex gap-0.5">
        <IconButton label={`Move ${label} up`} className="sr-only size-8 focus:not-sr-only" disabled={index === 0} onClick={() => onMove(-1)}>
          <ArrowUp aria-hidden="true" className="size-4" />
        </IconButton>
        <IconButton label={`Move ${label} down`} className="sr-only size-8 focus:not-sr-only" disabled={index === count - 1} onClick={() => onMove(1)}>
          <ArrowDown aria-hidden="true" className="size-4" />
        </IconButton>
      </span>
      <IconButton label={`Delete ${label} filter`} className="size-8 text-ad-muted hover:text-ad-red" onClick={onDelete}>
        <Trash2 aria-hidden="true" className="size-4" />
      </IconButton>
    </li>
  );
}

function AddMenu({ left, onChoose }: { left: OrderFilterKey[]; onChoose: (key: OrderFilterKey) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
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
  return (
    <div ref={box} className="relative">
      <Button
        variant="secondary"
        size="sm"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={left.length === 0}
        title={left.length === 0 ? "All filters are shown" : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Plus aria-hidden="true" className="size-4" /> Add filter
      </Button>
      {open && (
        <div role="menu" aria-label="Filters you can add" className="absolute right-0 z-30 mt-1 grid w-64 gap-0.5 rounded-xl border border-ad-line bg-ad-surface p-1.5 shadow-lg">
          {left.map((key) => (
            <button
              key={key}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onChoose(key);
              }}
              className="grid rounded-lg px-2 py-1.5 text-left hover:bg-ad-raised focus:bg-ad-raised"
            >
              <span className="font-semibold">{ORDER_FILTER_LABELS[key]}</span>
              <span className="text-xs text-ad-muted">{ORDER_FILTER_HELP[key]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Editor({ saved }: { saved: OrderFilterKey[] }) {
  const [rows, setRows] = useState<OrderFilterKey[]>(saved);
  const [last, setLast] = useState(JSON.stringify(saved));
  const [picked, setPicked] = useState<{ key: OrderFilterKey; from: OrderFilterKey[] } | null>(null);
  const [said, announce] = useState("");
  const save = useSetOrdersFilters();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor));
  const left = ORDER_FILTER_KEYS.filter((k) => !rows.includes(k));
  const dirty = JSON.stringify(rows) !== last;
  const label = (k: OrderFilterKey) => ORDER_FILTER_LABELS[k];

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= rows.length) return rows;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
    return next;
  };

  const keysFor = (key: OrderFilterKey) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const at = rows.indexOf(key);
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      if (picked?.key === key) {
        setPicked(null);
        announce(`Dropped ${label(key)} at position ${at + 1} of ${rows.length}.`);
      } else {
        setPicked({ key, from: rows });
        announce(`Picked up ${label(key)}. Position ${at + 1} of ${rows.length}.`);
      }
    } else if (picked?.key === key && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      const next = move(at, event.key === "ArrowUp" ? -1 : 1);
      announce(`${label(key)} is at position ${next.indexOf(key) + 1} of ${next.length}.`);
    } else if (picked?.key === key && event.key === "Escape") {
      event.preventDefault();
      setRows(picked.from);
      setPicked(null);
      announce(`Cancelled. ${label(key)} stays at position ${picked.from.indexOf(key) + 1}.`);
    }
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = rows.indexOf(active.id as OrderFilterKey);
    const to = rows.indexOf(over.id as OrderFilterKey);
    const next = arrayMove(rows, from, to);
    setRows(next);
    announce(`Dropped ${label(active.id as OrderFilterKey)} at position ${to + 1} of ${next.length}.`);
  };

  const remove = async (key: OrderFilterKey) => {
    const answer = await confirm({
      title: `Remove the ${label(key)} filter?`,
      body: "It stops showing above your Orders table. If it is set in a link, it still applies and shows as a chip you can clear.",
      confirmLabel: "Remove filter",
      danger: true,
    });
    if (answer.ok) setRows((list) => list.filter((k) => k !== key));
  };

  const add = async (key: OrderFilterKey) => {
    const answer = await confirm({
      title: `Add the ${label(key)} filter?`,
      body: "It shows at the end of the filter bar; drag it to change its place.",
      confirmLabel: "Add filter",
    });
    if (answer.ok) setRows((list) => [...list, key]);
  };

  const reset = async () => {
    const answer = await confirm({
      title: "Reset the Orders filters to the default?",
      body: "Date, Status, Area, Payment and Problem. Save to keep it.",
      confirmLabel: "Reset",
    });
    if (answer.ok) setRows([...DEFAULT_ORDER_FILTERS]);
  };

  return (
    <section aria-labelledby="orders-filters" className="grid gap-4 rounded-xl border border-ad-line bg-ad-surface p-4">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h2 id="orders-filters" className="text-[19px] font-bold">
            Orders filters
          </h2>
          <p className="text-ad-muted">The filters above your Orders table and their order. Drag ⋮⋮ to reorder. Search and the view tabs always show. Only you see this choice.</p>
        </div>
        <AddMenu left={left} onChoose={(key) => void add(key)} />
      </header>
      <p role="status" aria-label="Reorder" aria-live="assertive" className="sr-only">
        {said}
      </p>
      {rows.length === 0 ? (
        <p className="rounded-lg bg-ad-raised p-3 text-sm text-ad-muted">No filters: only search and the view tabs show. Add one with Add filter.</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={QUIET}>
          <SortableContext items={rows} strategy={verticalListSortingStrategy}>
            <ul aria-label="Filters shown" className="grid gap-1">
              {rows.map((key, i) => (
                <Row
                  key={key}
                  name={key}
                  index={i}
                  count={rows.length}
                  onMove={(by) => move(i, by)}
                  onDelete={() => void remove(key)}
                  keys={keysFor(key)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={save.isPending}
          onClick={() =>
            save.mutate(rows, {
              onSuccess: () => {
                setLast(JSON.stringify(rows));
                toast("Filters saved.");
              },
              onError: (error) => toast(errorMessage(error, "The filters could not be saved.")),
            })
          }
        >
          Save filters
        </Button>
        <Button variant="secondary" onClick={() => void reset()}>
          Reset to default
        </Button>
        {dirty && (
          <span className="ml-auto inline-flex items-center gap-1.5 text-sm text-ad-amber-ink">
            <span aria-hidden="true" className="size-2 rounded-full bg-ad-amber" />
            Unsaved changes
          </span>
        )}
      </div>
    </section>
  );
}

export function OrdersFiltersChoices() {
  const pref = useOrdersFilters();
  if (pref.isPending) return <Skeleton label="Loading your filters" lines={4} />;
  if (pref.isError) return <ErrorState message="Your filters could not be loaded." onRetry={() => void pref.refetch()} />;
  const saved = (pref.data.filters as string[]).filter((k): k is OrderFilterKey => (ORDER_FILTER_KEYS as readonly string[]).includes(k));
  return <Editor saved={saved} />;
}
