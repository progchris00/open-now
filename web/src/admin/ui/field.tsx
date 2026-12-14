import { type ComponentProps, cloneElement, isValidElement, type ReactElement, type ReactNode, useId } from "react";

import { Search } from "lucide-react";

import { cn } from "@/lib/cn";

const control =
  "w-full rounded-lg border border-ad-field bg-ad-surface px-3 py-2.5 text-ad-ink placeholder:text-ad-muted aria-invalid:border-ad-red disabled:opacity-60";

export function Input({ className, ...props }: ComponentProps<"input">) {
  // UI25-2: every search box shows a magnifying glass.
  if (props.type === "search")
    return (
      <span className="relative block w-full min-w-0">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ad-muted" />
        <input className={cn(control, "pl-10", className)} {...props} />
      </span>
    );
  return <input className={cn(control, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  // UI5-5: our own chevron with room on the right, and a usable minimum width.
  return <select className={cn(control, "ad-select min-w-44 appearance-none pr-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, className)} {...props} />;
}

type FieldProps = {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
  children: ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
};

/** A label, the control, an optional hint and an error, all linked. */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id: children.props.id ?? id,
        "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined,
        "aria-invalid": error ? true : undefined,
      })
    : children;
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={children.props.id ?? id} className="text-sm font-semibold">
        {label}
      </label>
      {control}
      {hint && (
        <p id={hintId} className="text-sm text-ad-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-ad-red">
          {error}
        </p>
      )}
    </div>
  );
}
