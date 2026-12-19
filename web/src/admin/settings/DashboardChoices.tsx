"use client";

/**
 * UI7-6 Settings → Dashboard: this admin picks the figures on the dashboard
 * (2-6) and in Cash & payments (1-4), and their order. Saved on the server
 * for this admin only, so it follows them to any device.
 */
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

import { useDashboardPreference, useDeleteFigure, useFigures, useSetDashboardPreference } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { cn } from "@/lib/cn";

import {
  CASH_OPTIONS,
  DEFAULT_CASH,
  DEFAULT_FIGURES,
  FIGURE_OPTIONS,
  LIMITS,
} from "../desk/figures";
import { Button, IconButton } from "../ui/button";
import { useAdminConfirm } from "../ui/confirm";
import { ErrorState, Skeleton } from "../ui/states";
import { useToast } from "../ui/toast";
import { SaveBar } from "./SaveBar";
import { FigureBuilder } from "./FigureBuilder";

/** Swap item i with its neighbour (by = -1 up, +1 down); unchanged at the ends. */
export function move<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

type Option = { key: string; label: string };

function EditButton({ label, onEdit }: { label: string; onEdit: () => void }) {
  return (
    <IconButton label={`Edit ${label}`} className="size-8 text-ad-muted hover:text-ad-ink" onClick={onEdit}>
      <Pencil aria-hidden="true" className="size-4" />
    </IconButton>
  );
}

function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  return (
    <IconButton label={`Delete ${label}`} className="size-8 text-ad-muted hover:text-ad-red" onClick={onDelete}>
      <Trash2 aria-hidden="true" className="size-4" />
    </IconButton>
  );
}

/**
 * UI8-4 One chosen item: a drag handle (pointer via dnd-kit; keyboard here:
 * Space picks up, arrows move, Space drops, Escape puts it back), and the
 * old up/down buttons kept for screen readers only.
 */
function ChosenItem({
  option,
  at,
  count,
  onToggle,
  onMove,
  keys,
  onDelete,
  onEdit,
}: {
  option: Option;
  at: number;
  count: number;
  onToggle: () => void;
  onMove: (by: -1 | 1) => void;
  keys: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  onDelete?: () => void;
  onEdit?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: option.key });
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
      className={cn("flex min-h-10 items-center gap-2 rounded-lg bg-ad-raised px-2", isDragging && "relative z-10 shadow-lg")}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-roledescription="sortable"
        aria-label={`Drag ${option.label} to reorder`}
        onKeyDown={keys}
        className="grid size-8 cursor-grab touch-none place-content-center rounded-md text-ad-muted hover:bg-ad-surface active:cursor-grabbing"
      >
        <GripVertical aria-hidden="true" className="size-4" />
      </button>
      <label className="flex flex-1 items-center gap-2.5">
        <input type="checkbox" checked onChange={onToggle} className="size-4 accent-[var(--ad-green)]" />
        <span>{option.label}</span>
      </label>
      {onEdit && <EditButton label={option.label} onEdit={onEdit} />}
      {onDelete && <DeleteButton label={option.label} onDelete={onDelete} />}
      <span className="flex gap-0.5">
        <IconButton label={`Move ${option.label} up`} className="sr-only size-8 focus:not-sr-only" disabled={at === 0} onClick={() => onMove(-1)}>
          <ArrowUp aria-hidden="true" className="size-4" />
        </IconButton>
        <IconButton
          label={`Move ${option.label} down`}
          className="sr-only size-8 focus:not-sr-only"
          disabled={at === count - 1}
          onClick={() => onMove(1)}
        >
          <ArrowDown aria-hidden="true" className="size-4" />
        </IconButton>
      </span>
    </li>
  );
}

/* Our own live region speaks for pointer and keyboard moves alike, so dnd-kit's stays silent. */
const silent = () => undefined;
const QUIET = {
  screenReaderInstructions: { draggable: "" },
  announcements: { onDragStart: silent, onDragMove: silent, onDragOver: silent, onDragEnd: silent, onDragCancel: silent },
};

function Checklist({
  title,
  hint,
  options,
  chosen,
  setChosen,
  max,
  announce,
  onDelete,
  onEdit,
  onNew,
  newLabel,
}: {
  title: string;
  hint: string;
  options: readonly Option[];
  chosen: string[];
  setChosen: (next: string[]) => void;
  max: number;
  announce: (text: string) => void;
  onDelete: (key: string, label: string) => void;
  onEdit: (key: string) => void;
  onNew: () => void;
  newLabel: string;
}) {
  const full = chosen.length >= max;
  const label = (key: string) => options.find((o) => o.key === key)?.label ?? key;
  const rest = options.filter((o) => !chosen.includes(o.key));
  const [picked, setPicked] = useState<{ key: string; from: string[] } | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor));

  const keysFor = (key: string) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const at = chosen.indexOf(key);
    const of = chosen.length;
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      if (picked?.key === key) {
        setPicked(null);
        announce(`Dropped ${label(key)} at position ${at + 1} of ${of}.`);
      } else {
        setPicked({ key, from: chosen });
        announce(`Picked up ${label(key)}. Position ${at + 1} of ${of}.`);
      }
    } else if (picked?.key === key && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      const next = move(chosen, at, event.key === "ArrowUp" ? -1 : 1);
      setChosen(next);
      announce(`${label(key)} is at position ${next.indexOf(key) + 1} of ${of}.`);
    } else if (picked?.key === key && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setChosen(picked.from);
      setPicked(null);
      announce(`Cancelled. ${label(key)} stays at position ${picked.from.indexOf(key) + 1} of ${of}.`);
    }
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = chosen.indexOf(String(active.id));
    const to = chosen.indexOf(String(over.id));
    const next = arrayMove(chosen, from, to);
    setChosen(next);
    announce(`Dropped ${label(String(active.id))} at position ${to + 1} of ${next.length}.`);
  };

  return (
    <fieldset aria-label={title} className="grid content-start gap-2">
      <legend className="mb-1 font-semibold">{title}</legend>
      <p className="text-sm text-ad-muted">{hint} Drag ⋮⋮ to change the order.</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={QUIET}>
        <SortableContext items={chosen} strategy={verticalListSortingStrategy}>
          <ul className="grid gap-1">
            {chosen.filter((key) => options.some((o) => o.key === key)).map((key, at) => (
              <ChosenItem
                key={key}
                option={options.find((o) => o.key === key)!}
                at={at}
                count={chosen.length}
                onToggle={() => setChosen(chosen.filter((k) => k !== key))}
                onMove={(by) => setChosen(move(chosen, at, by))}
                keys={keysFor(key)}
                onDelete={key.startsWith("custom:") ? () => onDelete(key, label(key)) : undefined}
                onEdit={key.startsWith("custom:") ? () => onEdit(key) : undefined}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      <ul className="grid gap-1">
        {rest.map((option) => (
          <li key={option.key} className="flex min-h-10 items-center gap-2 rounded-lg px-2 pl-12">
            <label className="flex flex-1 items-center gap-2.5">
              <input
                type="checkbox"
                checked={false}
                disabled={full}
                onChange={() => setChosen([...chosen, option.key])}
                className="size-4 accent-[var(--ad-green)]"
              />
              <span className={cn(full && "text-ad-muted")}>{option.label}</span>
            </label>
            {option.key.startsWith("custom:") && (
              <>
                <EditButton label={option.label} onEdit={() => onEdit(option.key)} />
                <DeleteButton label={option.label} onDelete={() => onDelete(option.key, option.label)} />
              </>
            )}
          </li>
        ))}
      </ul>
      <div>
        <Button variant="secondary" size="sm" onClick={onNew}>
          <Plus aria-hidden="true" className="size-4" /> {newLabel}
        </Button>
      </div>
    </fieldset>
  );
}

function Editor({
  figures: savedFigures,
  cash: savedCash,
  defaults,
}: {
  figures: string[];
  cash: string[];
  defaults?: { figures: string[]; cash: string[] };
}) {
  const save = useSetDashboardPreference();
  const toast = useToast();
  const confirm = useAdminConfirm();
  const mine = useFigures();
  const remove = useDeleteFigure();
  const [building, setBuilding] = useState<"figures" | "cash" | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const editFigure = (key: string) => setEditing(Number(key.split(":")[1]));
  const edited = (mine.data ?? []).find((f) => f.id === editing);
  const customOf = (panel: string): Option[] =>
    (mine.data ?? []).filter((f) => f.panel === panel).map((f) => ({ key: `custom:${f.id}`, label: f.name }));
  const deleteFigure = async (key: string, label: string) => {
    const answer = await confirm({
      title: `Delete “${label}”?`,
      body: "It leaves your dashboard too. This can't be undone.",
      confirmLabel: "Delete figure",
      danger: true,
    });
    if (!answer.ok) return;
    remove.mutate(Number(key.split(":")[1]), {
      onSuccess: () => {
        setFigures((list) => list.filter((k) => k !== key));
        setCash((list) => list.filter((k) => k !== key));
        toast("Figure deleted.");
      },
    });
  };
  const [figures, setFigures] = useState(savedFigures);
  const [cash, setCash] = useState(savedCash);
  const [fMin, fMax] = LIMITS.figures;
  const [cMin, cMax] = LIMITS.cash;
  const [said, announce] = useState("");
  const [last, setLast] = useState(() => JSON.stringify({ figures: savedFigures, cash: savedCash }));
  const dirty = JSON.stringify({ figures, cash }) !== last;
  const problem =
    figures.length < fMin ? `Choose at least ${fMin} figures.` : cash.length < cMin ? `Choose at least ${cMin} cash figure.` : null;
  return (
    <section aria-labelledby="dashboard-choices" className="grid gap-4 rounded-xl border border-ad-line bg-ad-surface p-4">
      <div>
        <h2 id="dashboard-choices" className="text-[19px] font-bold">
          Dashboard
        </h2>
        <p className="text-ad-muted">What you see on your dashboard. Only you see this choice.</p>
      </div>
      <p role="status" aria-label="Reorder" aria-live="assertive" className="sr-only">
        {said}
      </p>
      <div className="grid gap-6 xl:grid-cols-2">
        <Checklist
          title="Dashboard figures"
          hint={`Choose ${fMin} to ${fMax}, in the order you want them.`}
          options={[...FIGURE_OPTIONS, ...customOf("figures")]}
          chosen={figures}
          setChosen={setFigures}
          max={fMax}
          announce={announce}
          onDelete={deleteFigure}
          onEdit={editFigure}
          onNew={() => setBuilding("figures")}
          newLabel="New dashboard figure"
        />
        <Checklist
          title="Cash & payments"
          hint={`Choose ${cMin} to ${cMax}.`}
          options={[...CASH_OPTIONS, ...customOf("cash")]}
          chosen={cash}
          setChosen={setCash}
          max={cMax}
          announce={announce}
          onDelete={deleteFigure}
          onEdit={editFigure}
          onNew={() => setBuilding("cash")}
          newLabel="New cash figure"
        />
      </div>
      <SaveBar
        dirty={dirty}
        saving={save.isPending}
        problem={problem}
        onSave={() =>
          save.mutate(
            { figures, cash } as never,
            {
              onSuccess: () => {
                setLast(JSON.stringify({ figures, cash }));
                toast("Dashboard saved.");
              },
              onError: (error) => toast(errorMessage(error, "The dashboard could not be saved.")),
            },
          )
        }
        onDiscard={() => {
          const was = JSON.parse(last) as { figures: string[]; cash: string[] };
          setFigures(was.figures);
          setCash(was.cash);
        }}
        onReset={() => {
          // UI36-5: the role's defaults, from the server.
          setFigures([...(defaults?.figures ?? DEFAULT_FIGURES)]);
          setCash([...(defaults?.cash ?? DEFAULT_CASH)]);
        }}
      />
      {building && <FigureBuilder panel={building} onClose={() => setBuilding(null)} />}
      {edited && <FigureBuilder panel={edited.panel} figure={edited} onClose={() => setEditing(null)} />}
    </section>
  );
}

export function DashboardChoices() {
  const pref = useDashboardPreference();
  if (pref.isPending) return <Skeleton label="Loading your dashboard choice" lines={4} />;
  if (pref.isError) return <ErrorState message="Your dashboard choice could not be loaded." onRetry={() => void pref.refetch()} />;
  return <Editor figures={pref.data.figures} cash={pref.data.cash} defaults={pref.data.defaults} />;
}
