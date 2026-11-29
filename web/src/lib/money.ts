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
