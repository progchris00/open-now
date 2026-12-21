/**
 * UI43-4 The profile band: the top of a rider's or a shop's page. A back
 * link, the initials, the name with its status chips, the key facts as a
 * labelled list (never a middle-dot string), and the actions on the right.
 */
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useId } from "react";

export type BandFact = { label: string; value: ReactNode };

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w[0] ?? ""));
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}

export function ProfileBand({
  back,
  name,
  chips,
  facts,
  actions,
}: {
  back: { href: string; label: string };
  name: string;
  chips?: ReactNode;
  facts: BandFact[];
  actions?: ReactNode;
}) {
  const id = useId();
  return (
    <section data-band aria-labelledby={id} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-xl border border-ad-line bg-ad-surface p-4 sm:p-5">
      <Link href={back.href} className="inline-flex items-center gap-1 justify-self-start text-sm font-semibold text-ad-green hover:underline">
        <ArrowLeft aria-hidden="true" className="size-4" /> {back.label}
      </Link>
      <div className="flex flex-wrap items-start gap-4">
        <span
          data-initials
          aria-hidden="true"
          className="grid size-14 shrink-0 place-items-center rounded-full bg-ad-green-soft text-lg font-extrabold text-ad-green"
        >
          {initials(name)}
        </span>
        <div className="grid min-w-0 flex-1 gap-1.5">
          <h1 id={id} className="text-[22px] leading-tight font-extrabold break-words">
            {name}
          </h1>
          {chips && <div className="flex flex-wrap items-center gap-2">{chips}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2 max-sm:w-full">{actions}</div>}
      </div>
      <ul
        aria-label="Details"
        className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-x-6 gap-y-3 border-t border-ad-line pt-4"
      >
        {facts.map((fact) => (
          <li key={fact.label} className="grid min-w-0 gap-0.5">
            <span className="text-sm text-ad-muted">{fact.label}</span>
            <span className="min-w-0 font-semibold break-words">{fact.value}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Tabs that stay in reach under the 56 px top bar while the page scrolls. */
export function StickyTabs({ children }: { children: ReactNode }) {
  return <div className="sticky top-14 z-10 -mx-1 bg-ad-bg/95 px-1 backdrop-blur max-md:top-[6.5rem]">{children}</div>;
}
