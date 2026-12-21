import type {
  ComponentProps,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

import { cn } from "@/lib/cn";

/* UI3-4: font-normal, so a value does not inherit the bold of its wrapping label. */
const control =
  "w-full rounded-control border border-field bg-surface px-3 py-2.5 font-normal text-ink placeholder:text-muted aria-invalid:border-danger disabled:bg-canvas";

/** React 19: `ref` is a plain prop, so a caller can focus the input. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, className)} {...props} />;
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, className)} {...props} />;
}

export function Select({
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  // UI44-5: our own arrow, 12 px in, instead of the browser's at the far edge.
  return <select className={cn(control, "select-chevron appearance-none pr-10", className)} {...props} />;
}

type UnitInputProps = InputHTMLAttributes<HTMLInputElement> & {
  /** Shown before the value inside the border, e.g. ₱. */
  prefix?: string;
  /** Shown after the value inside the border, e.g. min, days, %. */
  suffix?: string;
  boxClassName?: string;
};

/**
 * UI3-1: an input with its unit inside the border. The box carries the
 * border and the focus ring, so the unit reads as part of the value.
 */
export function UnitInput({ prefix, suffix, className, boxClassName, ...props }: UnitInputProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-control border border-field bg-surface focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-focus has-[input[aria-invalid=true]]:border-danger",
        boxClassName,
      )}
    >
      {prefix && (
        <span aria-hidden="true" className="pl-3 font-bold text-muted">
          {prefix}
        </span>
      )}
      <input
        className={cn(
          "w-full min-w-0 bg-transparent px-3 py-2.5 font-normal text-ink tabular-nums placeholder:text-muted focus-visible:outline-none",
          prefix && "pl-1.5",
          suffix && "pr-1.5",
          className,
        )}
        {...props}
      />
      {suffix && (
        <span aria-hidden="true" className="pr-3 text-sm font-bold whitespace-nowrap text-muted">
          {suffix}
        </span>
      )}
    </span>
  );
}

type FieldProps = {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
};

/** A label wrapping its control; the hint or error sits below it. */
export function Field({ label, error, hint, children, className }: FieldProps) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label className="grid gap-1.5 font-bold">
        {label}
        {children}
      </label>
      {hint && !error && <span className="text-sm text-muted">{hint}</span>}
      {error && (
        <span className="text-sm text-danger" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
