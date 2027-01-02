"use client";

/**
 * UI5-4: a six-digit code as six boxes. Typing moves on, Backspace moves
 * back, arrows move, and a paste or SMS/password-manager autofill (which
 * lands in one box) spreads over all six. One group, one label.
 */
import { useId, useRef } from "react";

import { cn } from "@/lib/cn";
import { useT } from "@/i18n/I18nProvider";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Called once the sixth digit is in. */
  onComplete?: (value: string) => void;
  /** UI38-2: "app" for sign-in and rider screens (outside the admin console). */
  tone?: "admin" | "app";
  invalid?: boolean;
  disabled?: boolean;
  length?: number;
  /** UI46-1: centre the label and boxes (admin sign-in). */
  center?: boolean;
};

export function OtpInput({ label, value, onChange, onComplete, invalid, disabled, length = 6, tone = "admin", center = false }: Props) {
  const t = useT();
  const labelId = useId();
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  const focus = (index: number) => boxes.current[Math.max(0, Math.min(length - 1, index))]?.focus();

  const put = (index: number, typed: string) => {
    const clean = typed.replace(/\D/g, "");
    if (!clean) return;
    const chars = [...digits];
    // More than one digit (paste, autofill): fill from this box on, or from
    // the start when it is a whole code.
    const start = clean.length >= length ? 0 : index;
    clean
      .slice(0, length - start)
      .split("")
      .forEach((digit, i) => (chars[start + i] = digit));
    const next = chars.join("").slice(0, length);
    onChange(next);
    focus(start + clean.length);
    if (next.length === length && /^\d+$/.test(next)) onComplete?.(next);
  };

  return (
    <div role="group" aria-labelledby={labelId} className={cn("grid gap-1.5", center && "justify-items-center text-center")}>
      <span id={labelId} className="text-sm font-semibold">
        {label}
      </span>
      <div className={tone === "admin" ? "grid w-full max-w-[21rem] grid-cols-6 gap-1.5 sm:gap-2" : "grid grid-cols-6 gap-2"}>
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(element) => {
              boxes.current[index] = element;
            }}
            aria-label={t("Digit {n} of {total}", { n: index + 1, total: length })}
            data-otp-digit={index + 1}
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            pattern="\d*"
            disabled={disabled}
            aria-invalid={invalid || undefined}
            className={cn(
              tone === "admin"
                ? "ad-num h-12 w-full min-w-0 rounded-lg border border-ad-field bg-ad-surface text-center text-xl font-semibold text-ad-ink sm:h-13"
                : "r-num h-13 w-full min-w-0 rounded-control border border-field bg-surface text-center text-2xl font-semibold text-ink focus:border-brand",
              tone === "admin" ? "aria-invalid:border-ad-red disabled:opacity-60" : "aria-invalid:border-danger disabled:opacity-60",
            )}
            value={digit}
            onFocus={(event) => event.target.select()}
            onChange={(event) => {
              const typed = event.target.value;
              if (typed === "") {
                onChange((digits.slice(0, index).join("") + digits.slice(index + 1).join("")).slice(0, length));
                return;
              }
              // A box that had a digit gets the new one typed beside it.
              put(index, typed.length === 2 && digit ? typed.replace(digit, "") || digit : typed);
            }}
            onPaste={(event) => {
              event.preventDefault();
              put(index, event.clipboardData.getData("text"));
            }}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !digit && index > 0) {
                event.preventDefault();
                onChange(digits.slice(0, index - 1).join(""));
                focus(index - 1);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                focus(index - 1);
              } else if (event.key === "ArrowRight") {
                event.preventDefault();
                focus(index + 1);
              }
            }}
          />
        ))}
      </div>
    </div>
  );
}
