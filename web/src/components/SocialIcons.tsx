"use client";

/** UI102: Facebook, Instagram and TikTok marks (lucide has no TikTok), as links. */
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { SITE } from "@/lib/siteInfo";

function Facebook() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-current">
      <path d="M9.1 23.7v-8H6.6V12h2.5v-1.6c0-4.1 1.8-6 5.9-6 .8 0 2.1.2 2.6.3v3.3l-1.4-.1c-2 0-2.8.8-2.8 2.7V12h3.9l-.7 3.7h-3.2v8.2A12 12 0 1 0 9.1 23.7Z" />
    </svg>
  );
}

function Instagram() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current" strokeWidth={2}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.3" />
      <circle cx="17.6" cy="6.4" r="1.1" className="fill-current stroke-none" />
    </svg>
  );
}

function TikTok() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-current">
      <path d="M12.5 0h3.9c.1 1.5.6 3.1 1.8 4.2 1.1 1.1 2.7 1.6 4.2 1.8V10c-1.4 0-2.9-.3-4.2-1-.6-.3-1.1-.6-1.6-.9v8.7c-.1 1.4-.5 2.8-1.4 3.9a7.3 7.3 0 0 1-10 1.5 7.2 7.2 0 0 1-3.7-5.7v-1.5c.2-1.9 1.1-3.7 2.6-5a7.3 7.3 0 0 1 6.1-1.7v4.4c-1-.3-2.1-.2-3 .4-.6.4-1.1 1-1.4 1.8-.2.5-.1 1-.1 1.6.2 1.6 1.8 3 3.5 2.9 1.1 0 2.2-.7 2.8-1.6.2-.3.4-.7.4-1.1.1-1.8.1-3.6.1-5.4V0Z" />
    </svg>
  );
}

const NETWORKS = [
  { key: "facebook", label: "Facebook", Icon: Facebook },
  { key: "instagram", label: "Instagram", Icon: Instagram },
  { key: "tiktok", label: "TikTok", Icon: TikTok },
] as const;

export function SocialIcons({ tone = "dark", className }: { tone?: "dark" | "light"; className?: string }) {
  const t = useT();
  const links = NETWORKS.filter((n) => SITE.social[n.key]);
  if (!links.length) return null;
  return (
    <ul aria-label={t("Openow on social media")} className={cn("flex items-center gap-2", className)}>
      {links.map(({ key, label, Icon }) => (
        <li key={key}>
          <a
            href={SITE.social[key]}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("Openow on {network} (opens in a new tab)", { network: label })}
            className={cn(
              "grid size-11 place-items-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2",
              tone === "dark"
                ? "bg-white/10 text-white hover:bg-white/20 focus-visible:outline-white"
                : "bg-brand-soft text-brand hover:bg-brand hover:text-white focus-visible:outline-brand",
            )}
          >
            <Icon />
          </a>
        </li>
      ))}
    </ul>
  );
}
