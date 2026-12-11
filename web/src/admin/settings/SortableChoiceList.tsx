"use client";

/**
 * UI14-2: one sortable "what shows, in what order" editor, shared by
 * Settings → Orders page (columns and filters). Drag ⋮⋮ (mouse, touch or
 * keyboard: Space, arrows, Space; Escape cancels) with one live region;
 * delete, add (menu at the top right) and reset ask first; an optional
 * rename box; the first row can be locked and some rows can't be removed.
 */
import { closestCenter, DndContext, type DragEndEvent, PointerSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Lock, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import { Button, IconButton } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";

export type ChoiceRow = { key: string; label?: string };

export type ChoiceListProps = {
  /** Heading text and its id. */
  title: string;
  headingId: string;
  intro: ReactNode;
  /** "column" or "filter": used in buttons and confirms. */
  noun: string;
  allKeys: string[];
  nameOf: (key: string) => string;
  describe: (key: string) => string;
  saved: ChoiceRow[];
  defaults: ChoiceRow[];
  /** The first row stays first and can't be dragged or removed. */
  lockFirst?: boolean;
  /** Rows that can't be removed (besides a locked first row). */
  fixed?: string[];
  /** A rename box per row, with this placeholder. */
  rename?: (key: string) => string;
  resetTitle: string;
  resetBody: string;
  addBody: string;
  removeBody: string;
  emptyText?: string;
  saveLabel: string;
  saving: boolean;
  onSave: (rows: ChoiceRow[], done: () => void) => void;
};

/* Our own live region speaks for every move; dnd-kit's stays silent. */
const silent = () => undefined;
const QUIET = {
  screenReaderInstructions: { draggable: "" },
  announcements: { onDragStart: silent, onDragMove: silent, onDragOver: silent, onDragEnd: silent, onDragCancel: silent },
};

const plural = (noun: string) => `${noun[0].toUpperCase()}${noun.slice(1)}s`;

function Row({
  row,
  index,
  count,
  locked,
  fixedNote,
  first,
  props,
  onRename,
  onMove,
  onDelete,
  keys,
}: {
  row: ChoiceRow;
  index: number;
  count: number;
  locked: boolean;
  fixedNote: string | null;
  first: number;
  props: ChoiceListProps;
  onRename: (label: string) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
  keys: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const name = props.nameOf(row.key);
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
        <span aria-hidden="true" title={`${name} stays first`} className="grid size-8 place-content-center text-ad-muted">
          <Lock className="size-4" />
        </span>
      ) : (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-roledescription="sortable"
          aria-label={`Drag ${name} to reorder`}
          onKeyDown={keys}
          className="grid size-8 cursor-grab touch-none place-content-center rounded-md text-ad-muted hover:bg-ad-surface active:cursor-grabbing"
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
      )}
      {props.rename ? (
        <>
          <span className="w-24 shrink-0 text-sm text-ad-muted">{name}</span>
          <input
            aria-label={`Name for ${name}`}
            placeholder={props.rename(row.key)}
            maxLength={24}
            value={row.label ?? ""}
            onChange={(e) => onRename(e.target.value)}
            className="min-h-9 min-w-0 flex-1 rounded-md border border-ad-line bg-ad-surface px-2 text-sm"
          />
        </>
      ) : (
        <span className="grid min-w-0 flex-1">
          <span className="font-semibold">{name}</span>
          <span className="text-xs text-ad-muted">{props.describe(row.key)}</span>
        </span>
      )}
      {/* Screen-reader fallback; drag is never the only way. */}
      <span className="flex gap-0.5">
        <IconButton label={`Move ${name} up`} className="sr-only size-8 focus:not-sr-only" disabled={locked || index <= first} onClick={() => onMove(-1)}>
          <ArrowUp aria-hidden="true" className="size-4" />
        </IconButton>
        <IconButton label={`Move ${name} down`} className="sr-only size-8 focus:not-sr-only" disabled={locked || index === count - 1} onClick={() => onMove(1)}>
          <ArrowDown aria-hidden="true" className="size-4" />
        </IconButton>
      </span>
      {fixedNote ? (
        <span className="w-24 text-right text-xs text-ad-muted">{fixedNote}</span>
      ) : (
        <IconButton label={`Delete ${name} ${props.noun}`} className="size-8 text-ad-muted hover:text-ad-red" onClick={onDelete}>
          <Trash2 aria-hidden="true" className="size-4" />
        </IconButton>
      )}
    </li>
  );
}

function AddMenu({ left, props, onChoose }: { left: string[]; props: ChoiceListProps; onChoose: (key: string) => void }) {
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
        title={left.length === 0 ? `All ${props.noun}s are shown` : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Plus aria-hidden="true" className="size-4" /> Add {props.noun}
      </Button>
      {open && (
        <div
          role="menu"
          aria-label={`${plural(props.noun)} you can add`}
          className="absolute right-0 z-30 mt-1 grid w-64 gap-0.5 rounded-xl border border-ad-line bg-ad-surface p-1.5 shadow-lg"
        >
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
              <span className="font-semibold">{props.nameOf(key)}</span>
              <span className="text-xs text-ad-muted">{props.describe(key)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const clean = (rows: ChoiceRow[], props: ChoiceListProps) =>
  rows.map((r) => {
    const label = r.label?.trim();
    return props.rename && label && label !== props.rename(r.key) ? { key: r.key, label } : { key: r.key };
  });

export function SortableChoiceList(props: ChoiceListProps) {
  const { saved, nameOf, noun } = props;
  const [rows, setRows] = useState<ChoiceRow[]>(saved);
  const [last, setLast] = useState(JSON.stringify(clean(saved, props)));
  const [picked, setPicked] = useState<{ key: string; from: ChoiceRow[] } | null>(null);
  const [said, announce] = useState("");
  const confirm = useAdminConfirm();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor));
  const first = props.lockFirst ? 1 : 0;
  const left = props.allKeys.filter((k) => !rows.some((r) => r.key === k));
  const dirty = JSON.stringify(clean(rows, props)) !== last;

  // Leaving Settings with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (i < first || j < first || j >= rows.length) return rows;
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
    const to = Math.max(first, rows.findIndex((r) => r.key === over.id)); // nothing goes above a locked first row
    const next = arrayMove(rows, from, to);
    setRows(next);
    announce(`Dropped ${nameOf(String(active.id))} at position ${to + 1} of ${next.length}.`);
  };

  const remove = async (key: string) => {
    const answer = await confirm({ title: `Remove the ${nameOf(key)} ${noun}?`, body: props.removeBody, confirmLabel: `Remove ${noun}`, danger: true });
    if (answer.ok) setRows((list) => list.filter((r) => r.key !== key));
  };
  const add = async (key: string) => {
    const answer = await confirm({ title: `Add the ${nameOf(key)} ${noun}?`, body: props.addBody, confirmLabel: `Add ${noun}` });
    if (answer.ok) setRows((list) => [...list, { key }]);
  };
  const reset = async () => {
    const answer = await confirm({ title: props.resetTitle, body: props.resetBody, confirmLabel: "Reset" });
    if (answer.ok) setRows(props.defaults.map((r) => ({ ...r })));
  };
  const fixedNote = (key: string, index: number) =>
    props.lockFirst && index === 0 ? "(fixed)" : props.fixed?.includes(key) ? "(can't remove)" : null;

  return (
    <section aria-labelledby={props.headingId} className="grid gap-4 rounded-xl border border-ad-line bg-ad-surface p-4">
      {/* The Add button stays top right on every width. */}
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h2 id={props.headingId} className="text-[19px] font-bold">
            {props.title}
          </h2>
          <p className="text-ad-muted">{props.intro}</p>
        </div>
        <AddMenu left={left} props={props} onChoose={(key) => void add(key)} />
      </header>
      <p role="status" aria-label="Reorder" aria-live="assertive" className="sr-only">
        {said}
      </p>
      {rows.length === 0 ? (
        <p className="rounded-lg bg-ad-raised p-3 text-sm text-ad-muted">{props.emptyText}</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={QUIET}>
          <SortableContext items={rows.map((r) => r.key)} strategy={verticalListSortingStrategy}>
            <ul aria-label={`${plural(noun)} shown`} className="grid gap-1">
              {rows.map((row, i) => (
                <Row
                  key={row.key}
                  row={row}
                  index={i}
                  count={rows.length}
                  locked={Boolean(props.lockFirst) && i === 0}
                  fixedNote={fixedNote(row.key, i)}
                  first={first}
                  props={props}
                  onRename={(label) => setRows(rows.map((r) => (r.key === row.key ? { ...r, label } : r)))}
                  onMove={(by) => move(i, by)}
                  onDelete={() => void remove(row.key)}
                  keys={keysFor(row.key)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={props.saving} onClick={() => props.onSave(clean(rows, props), () => setLast(JSON.stringify(clean(rows, props))))}>
          {props.saveLabel}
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
