import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/cn";

/** UI4: buttons say what happens ("Assign rider"), never "Submit".
 * UI4-12: on touch screens every button is at least 44 px tall. */
export const adButton = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55",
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

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof adButton>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(adButton({ variant, size }), className)} {...props} />;
}

type IconButtonProps = Omit<ComponentProps<"button">, "aria-label"> & {
  /** Icon-only buttons must say what they do. */
  label: string;
};

export function IconButton({ label, className, type = "button", ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn("inline-grid size-10 place-content-center rounded-lg text-ad-ink hover:bg-ad-raised pointer-coarse:size-11", className)}
      {...props}
    />
  );
}
