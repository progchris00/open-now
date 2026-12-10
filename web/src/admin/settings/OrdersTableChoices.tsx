"use client";

/**
 * UI11-5 / UI12-1 Settings → Orders table: which columns show, in what order
 * and under what name. Drag ⋮⋮ to reorder (Order # is locked first); delete,
 * add and reset ask first; nothing is saved until Save columns. Per admin.
 */
import { closestCenter, DndContext, type DragEndEvent, PointerSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Lock, Plus, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { type OrderColumnPref, useOrdersTable, useSetOrdersTable } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { cn } from "@/lib/cn";

import { DEFAULT_ORDER_COLUMNS, FIXED_COLUMNS, ORDER_COLUMN_KEYS, ORDER_COLUMN_LABELS } from "../orders/columns";
import { Button, IconButton } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";

const nameOf = (key: string) => (key === "id" ? "Order #" : ORDER_COLUMN_LABELS[key] ?? key);

const DESCRIBE: Record<string, string> = {
  placed: "When it was ordered",
  shop: "The shop",
  location: "Barangay and area",
  customer: "Name and phone",
  total: "The order total",
  area: "Its service area",
  payment: "Cash or online",
  rider: "Who is delivering it",
  items: "How many items",
  discount: "Whether a Senior/PWD ID was used",
  waiting: "How long it has waited",
  delivered_at: "When it reached the door",
};

/* Our own live region speaks for every move; dnd-kit's stays silent. */
const silent = () => undefined;
const QUIET = {
  screenReaderInstructions: { draggable: "" },
  announcements: { onDragStart: silent, onDragMove: silent, onDragOver: silent, onDragEnd: silent, onDragCancel: silent },
};

function Row({
  row,
  index,
  count,
  onRename,
  onMove,
  onDelete,
  keys,
}: {
  row: OrderColumnPref;
  index: number;
  count: number;
  onRename: (label: string) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
  keys: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const locked = index === 0;
  const fixed = FIXED_COLUMNS.includes(row.key);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: row.key, disabled: locked });
  const node = useRef<HTMLLIElement | null>(null);
  // dnd-kit moves the row while dragging; set on the element (no inline style props).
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
      data-key={row.key}
      className={cn("flex flex-wrap items-center gap-2 rounded-lg bg-ad-raised px-2 py-1.5", isDragging && "relative z-10 shadow-lg")}
    >
      {locked ? (
        <span aria-hidden="true" title="Order # stays first" className="grid size-8 place-content-center text-ad-muted">
          <Lock className="size-4" />
        </span>
      ) : (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-roledescription="sortable"
          aria-label={`Drag ${nameOf(row.key)} to reorder`}
          onKeyDown={keys}
          className="grid size-8 cursor-grab touch-none place-content-center rounded-md text-ad-muted hover:bg-ad-surface active:cursor-grabbing"
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
      )}
      <span className="w-24 shrink-0 text-sm text-ad-muted">{nameOf(row.key)}</span>
      <input
        aria-label={`Name for ${nameOf(row.key)}`}
        placeholder={ORDER_COLUMN_LABELS[row.key]}
        maxLength={24}
        value={row.label ?? ""}
        onChange={(e) => onRename(e.target.value)}
        className="min-h-9 min-w-0 flex-1 rounded-md border border-ad-line bg-ad-surface px-2 text-sm"
      />
      {/* Screen-reader fallback; drag is never the only way. */}
      <span className="flex gap-0.5">
        <IconButton label={`Move ${nameOf(row.key)} up`} className="sr-only size-8 focus:not-sr-only" disabled={index <= 1} onClick={() => onMove(-1)}>
          <ArrowUp aria-hidden="true" className="size-4" />
        </IconButton>
        <IconButton
          label={`Move ${nameOf(row.key)} down`}
          className="sr-only size-8 focus:not-sr-only"
          disabled={locked || index === count - 1}
          onClick={() => onMove(1)}
        >
          <ArrowDown aria-hidden="true" className="size-4" />
        </IconButton>
      </span>
      {fixed ? (
        <span className="w-24 text-right text-xs text-ad-muted">{locked ? "(fixed)" : "(can't remove)"}</span>
      ) : (
        <IconButton label={`Delete ${nameOf(row.key)} column`} className="size-8 text-ad-muted hover:text-ad-red" onClick={onDelete}>
          <Trash2 aria-hidden="true" className="size-4" />
        </IconButton>
      )}
    </li>
  );
}

function AddMenu({ left, onChoose }: { left: string[]; onChoose: (key: string) => void }) {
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
        title={left.length === 0 ? "All columns are shown" : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Plus aria-hidden="true" className="size-4" /> Add column
      </Button>
      {open && (
        <div role="menu" aria-label="Columns you can add" className="absolute right-0 z-30 mt-1 grid w-64 gap-0.5 rounded-xl border border-ad-line bg-ad-surface p-1.5 shadow-lg">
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
              <span className="font-semibold">{ORDER_COLUMN_LABELS[key]}</span>
              <span className="text-xs text-ad-muted">{DESCRIBE[key]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const clean = (rows: OrderColumnPref[]) =>
  rows.map((r) => {
    const label = r.label?.trim();
    return label && label !== ORDER_COLUMN_LABELS[r.key] ? { key: r.key, label } : { key: r.key };
  });

function Editor({ saved }: { saved: OrderColumnPref[] }) {
  const [rows, setRows] = useState<OrderColumnPref[]>(saved);
  const [last, setLast] = useState(JSON.stringify(clean(saved)));
  const [picked, setPicked] = useState<{ key: string; from: OrderColumnPref[] } | null>(null);
  const [said, announce] = useState("");
  const save = useSetOrdersTable();
  const confirm = useAdminConfirm();
  const toast = useToast();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor));
  const left = ORDER_COLUMN_KEYS.filter((k) => !rows.some((r) => r.key === k));
  const dirty = JSON.stringify(clean(rows)) !== last;

  // Leaving Settings with unsaved column changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (i === 0 || j < 1 || j >= rows.length) return rows;
    const next = [...rows];
    [next[i], next[j]] = [next[j], next[i]];
    setRows(next);
    return next;
  };

  const keysFor = (key: string) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const at = rows.findIndex((r) => r.key === key);
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      if (picked?.key === key) {
        setPicked(null);
        announce(`Dropped ${nameOf(key)} at position ${at + 1} of ${rows.length}.`);
      } else {
        setPicked({ key, from: rows });
        announce(`Picked up ${nameOf(key)}. Position ${at + 1} of ${rows.length}.`);
      }
    } else if (picked?.key === key && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      const next = move(at, event.key === "ArrowUp" ? -1 : 1);
      announce(`${nameOf(key)} is at position ${next.findIndex((r) => r.key === key) + 1} of ${next.length}.`);
    } else if (picked?.key === key && event.key === "Escape") {
      event.preventDefault();
      setRows(picked.from);
      setPicked(null);
      announce(`Cancelled. ${nameOf(key)} stays at position ${picked.from.findIndex((r) => r.key === key) + 1}.`);
    }
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = rows.findIndex((r) => r.key === active.id);
    const to = Math.max(1, rows.findIndex((r) => r.key === over.id)); // nothing goes above Order #
    const next = arrayMove(rows, from, to);
    setRows(next);
    announce(`Dropped ${nameOf(String(active.id))} at position ${to + 1} of ${next.length}.`);
  };

  const remove = async (key: string) => {
    const answer = await confirm({
      title: `Remove the ${nameOf(key)} column?`,
      body: "It stops showing on your Orders table. You can add it back any time.",
      confirmLabel: "Remove column",
      danger: true,
    });
    if (answer.ok) setRows((list) => list.filter((r) => r.key !== key));
  };

  const add = async (key: string) => {
    const answer = await confirm({
      title: `Add the ${ORDER_COLUMN_LABELS[key]} column?`,
      body: "It shows at the end of your Orders table; drag it to change its place.",
      confirmLabel: "Add column",
    });
    if (answer.ok) setRows((list) => [...list, { key }]);
  };

  const reset = async () => {
    const answer = await confirm({
      title: "Reset the Orders table to the default columns?",
      body: "Your order and names go back to the default. Save to keep it.",
      confirmLabel: "Reset",
    });
    if (answer.ok) setRows(DEFAULT_ORDER_COLUMNS.map((key) => ({ key })));
  };

  return (
    <section aria-labelledby="orders-table" className="grid gap-4 rounded-xl border border-ad-line bg-ad-surface p-4">
      {/* The Add column button stays top right on every width. */}
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h2 id="orders-table" className="text-[19px] font-bold">
            Orders table
          </h2>
          <p className="text-ad-muted">The columns on the Orders page, their order and their names. Drag ⋮⋮ to reorder. Only you see this choice.</p>
        </div>
        <AddMenu left={left} onChoose={(key) => void add(key)} />
      </header>
      <p role="status" aria-label="Reorder" aria-live="assertive" className="sr-only">
        {said}
      </p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={QUIET}>
        <SortableContext items={rows.map((r) => r.key)} strategy={verticalListSortingStrategy}>
          <ul aria-label="Columns shown" className="grid gap-1">
            {rows.map((row, i) => (
              <Row
                key={row.key}
                row={row}
                index={i}
                count={rows.length}
                onRename={(label) => setRows(rows.map((r) => (r.key === row.key ? { ...r, label } : r)))}
                onMove={(by) => move(i, by)}
                onDelete={() => void remove(row.key)}
                keys={keysFor(row.key)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          disabled={save.isPending}
          onClick={() =>
            save.mutate(clean(rows), {
              onSuccess: () => {
                setLast(JSON.stringify(clean(rows)));
                toast("Columns saved.");
              },
              onError: (error) => toast(errorMessage(error, "The columns could not be saved.")),
            })
          }
        >
          Save columns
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

export function OrdersTableChoices() {
  const pref = useOrdersTable();
  if (pref.isPending) return <Skeleton label="Loading your columns" lines={4} />;
  if (pref.isError) return <ErrorState message="Your columns could not be loaded." onRetry={() => void pref.refetch()} />;
  return <Editor saved={pref.data.columns as OrderColumnPref[]} />;
}
