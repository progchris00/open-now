const PESO = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

/** "₱1,234.50" from an API decimal string or a number. */
export function formatPeso(amount: string | number): string {
  return PESO.format(typeof amount === "string" ? Number(amount) : amount);
}

/** Whole centavos from an API decimal string, so sums never drift. */
export function toCentavos(amount: string | number): number {
  return Math.round(Number(amount) * 100);
}

/** An API decimal string ("1234.50") from whole centavos. */
export function fromCentavos(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

const WHOLE_PESO = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

/** "₱1,000" for a bill. */
export function formatBill(amount: number): string {
  return WHOLE_PESO.format(amount);
}

/** "November 2026" from an API date ("2026-11-01"). */
export function formatMonth(isoDate: string): string {
  const [year, month] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleString("en-PH", {
    month: "long",
    year: "numeric",
  });
}

/** "Dec 8" from an API date. */
export function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleString("en-PH", {
    month: "short",
    day: "numeric",
  });
}

/** "20.00" -> "20 %"; the Senior/PWD discount label (M4). */
export function formatPercent(value: string | number | null | undefined): string {
  const number = Number(value ?? 0);
  return `${Number.isInteger(number) ? number : number.toFixed(2).replace(/0+$/, "")} %`;
}

/** "Senior/PWD discount (20 %)", or without the percent when unknown. */
export function discountLabel(percent: string | null | undefined): string {
  return percent ? `Senior/PWD discount (${formatPercent(percent)})` : "Senior/PWD discount";
}
