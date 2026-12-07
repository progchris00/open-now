/**
 * UI3-9 A sorted horizontal bar list: one series, one accent (brand), the
 * label and value written beside each bar in text inks, so nothing relies
 * on colour. Thin SVG bars anchored at the start with a rounded data end; each
 * bar's title is its hover tooltip. The list itself is the table view.
 */
export type Bar = { label: string; value: number; hint?: string };

export function BarList({ label, bars, unit = "" }: { label: string; bars: Bar[]; unit?: string }) {
  const sorted = [...bars].sort((a, b) => b.value - a.value);
  const max = Math.max(1, ...sorted.map((bar) => bar.value));
  return (
    <ul aria-label={label} className="grid gap-3">
      {sorted.map((bar) => (
        <li
          key={bar.label}
          data-label={bar.label}
          title={`${bar.label}: ${bar.value}${unit}`}
          className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_3.5rem]"
        >
          <span className="truncate">{bar.label}</span>
          <svg aria-hidden="true" className="h-2 w-full overflow-visible">
            <rect width="100%" height="100%" rx="4" className="fill-canvas" />
            <rect width={`${Math.max(2, (bar.value / max) * 100)}%`} height="100%" rx="4" className="fill-brand" />
          </svg>
          <span className="text-right font-bold tabular-nums">
            {bar.value}
            {unit}
          </span>
        </li>
      ))}
    </ul>
  );
}
