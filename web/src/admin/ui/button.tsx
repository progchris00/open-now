import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";

import { cn } from "@/lib/cn";

/** UI4: buttons say what happens ("Assign rider"), never "Submit".
 * UI4-12: on touch screens every button is at least 44 px tall. */
export const adButton = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-[color,background-color,border-color,transform] duration-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100 motion-reduce:active:scale-100",
  {
    variants: {
      variant: {
        primary: "bg-ad-green text-ad-on-fill hover:brightness-110",
        secondary: "border border-ad-field bg-ad-surface text-ad-ink hover:bg-ad-raised",
        quiet: "text-ad-ink hover:bg-ad-raised",
        danger: "bg-ad-red text-ad-on-fill hover:brightness-110",
      },
      size: {
        sm: "min-h-9 px-3 text-sm pointer-coarse:min-h-11",
        md: "min-h-11 px-4",
        lg: "min-h-12 px-5 text-base",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof adButton> & {
    /** UI47-2: waiting on its action: a spinner, aria-busy, and no second press. */
    busy?: boolean;
  };

export function Button({ className, variant, size, type = "button", busy, disabled, children, ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(adButton({ variant, size }), className)} disabled={disabled || busy} aria-busy={busy || undefined} {...props}>
      {busy && <LoaderCircle data-spinner aria-hidden="true" className="size-4 shrink-0 animate-spin motion-reduce:animate-none" />}
      {children}
    </button>
  );
}

type Tip = { label: string; tipAlign?: "center" | "end" };

/** UI19-6 / UI26: the hover label (mouse hover and keyboard focus; never on phones). */
function HoverLabel({ label, tipAlign = "center" }: Tip) {
  return (
    <span
      data-tooltip=""
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute top-full z-50 mt-1 hidden rounded-md bg-ad-ink px-2 py-1 text-xs font-semibold whitespace-nowrap text-ad-surface sm:group-hover:block sm:group-focus-visible:block sm:group-aria-expanded:hidden!",
        tipAlign === "end" ? "right-0" : "left-1/2 -translate-x-1/2",
      )}
    >
      {label}
    </span>
  );
}

const iconClass = "group relative inline-grid size-10 shrink-0 place-content-center rounded-lg text-ad-ink hover:bg-ad-raised pointer-coarse:size-11";

type IconButtonProps = Omit<ComponentProps<"button">, "aria-label"> &
  Tip & {
    /** Icon-only buttons must say what they do. */
    label: string;
  };

export function IconButton({ label, tipAlign, className, type = "button", children, ...props }: IconButtonProps) {
  // UI19-6: the name is the label; a tooltip shows it on hover and keyboard focus.
  return (
    <button type={type} aria-label={label} className={cn(iconClass, className)} {...props}>
      {children}
      <HoverLabel label={label} tipAlign={tipAlign} />
    </button>
  );
}

type IconLinkProps = Omit<ComponentProps<typeof Link>, "aria-label"> & Tip;

/** UI26: an icon-only link, named and with the same hover label. */
export function IconLink({ label, tipAlign, className, children, ...props }: IconLinkProps) {
  return (
    <Link aria-label={label} className={cn(iconClass, "text-ad-green", className)} {...props}>
      {children}
      <HoverLabel label={label} tipAlign={tipAlign} />
    </Link>
  );
}
