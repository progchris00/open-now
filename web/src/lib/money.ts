const PESO = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

/** "₱1,234.50" from an API decimal string or a number. */
export function formatPeso(amount: string | number): string {
  return PESO.format(typeof amount === "string" ? Number(amount) : amount);
}
