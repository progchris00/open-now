/**
 * UI19-1: Messenger-style bubbles, shared by the admin Messages page, the
 * docked chat windows and the shop/rider "Openow support" page. Messages in
 * a row from one side form a group; a centred time divider shows when 15
 * minutes or more pass; "Seen" sits under the last message of mine they read.
 */
import { cn } from "@/lib/cn";

export type ChatMessage = { id: number; side: string; author: string; body: string; created_at: string; photo_url?: string | null };

const GAP_MS = 15 * 60_000;
const EMOJI_ONLY = /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\s){1,8}$/u;

const divider = (iso: string) => {
  const date = new Date(iso);
  const zone = { timeZone: "Asia/Manila" } as const;
  const day = new Intl.DateTimeFormat("en-CA", zone).format(date);
  const today = new Intl.DateTimeFormat("en-CA", zone).format(new Date());
  const time = new Intl.DateTimeFormat("en-US", { ...zone, hour: "numeric", minute: "2-digit" }).format(date);
  if (day === today) return `Today ${time}`;
  return `${new Intl.DateTimeFormat("en-US", { ...zone, weekday: "short", month: "short", day: "numeric" }).format(date)} ${time}`;
};

type Tone = { mine: string; theirs: string; muted: string };
export const ADMIN_TONE: Tone = { mine: "bg-ad-green text-ad-on-fill", theirs: "bg-ad-raised text-ad-ink border border-ad-line", muted: "text-ad-muted" };
export const APP_TONE: Tone = { mine: "bg-brand text-white", theirs: "bg-surface text-ink border border-line", muted: "text-muted" };

export function ChatBubbles({
  messages,
  mySide,
  seenAt,
  tone,
}: {
  messages: ChatMessage[];
  mySide: string;
  seenAt?: string | null;
  tone: Tone;
}) {
  // Groups: consecutive messages from one side with no 15-minute gap.
  const groups: { side: string; author: string; items: ChatMessage[]; divider: string | null }[] = [];
  let lastTime = 0;
  for (const m of messages) {
    const at = new Date(m.created_at).getTime();
    const gap = at - lastTime >= GAP_MS;
    const prev = groups.at(-1);
    if (prev && !gap && prev.side === m.side) prev.items.push(m);
    else groups.push({ side: m.side, author: m.author, items: [m], divider: gap ? divider(m.created_at) : null });
    lastTime = at;
  }
  const lastMine = [...messages].reverse().find((m) => m.side === mySide);
  const seen = Boolean(lastMine && seenAt && new Date(seenAt) >= new Date(lastMine.created_at));

  return groups.map((group, gi) => {
    const mine = group.side === mySide;
    return (
      <div key={group.items[0].id} className="grid gap-1">
        {group.divider && (
          <p data-divider="" className={cn("my-2 text-center text-xs font-semibold", tone.muted)}>
            {group.divider}
          </p>
        )}
        <div data-group="" className={cn("grid max-w-[75%] gap-0.5 md:max-w-[65%]", mine ? "justify-self-end justify-items-end" : "justify-self-start justify-items-start")}>
          {!mine && <span className={cn("px-3 text-xs", tone.muted)}>{group.author}</span>}
          {group.items.map((m, i) => {
            const big = EMOJI_ONLY.test(m.body.trim());
            const photo = m.photo_url ? (
              <a key={`p${m.id}`} href={m.photo_url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-[18px]">
                {/* eslint-disable-next-line @next/next/no-img-element -- private, signed-in photo */}
                <img src={m.photo_url} alt={mine ? "Photo you sent" : `Photo from ${group.author}`} loading="lazy" className="max-h-64 w-auto max-w-full object-cover" />
              </a>
            ) : null;
            if (!m.body) return photo;
            const first = i === 0;
            const last = i === group.items.length - 1;
            return (
              <div key={m.id} className={cn("grid gap-1", mine ? "justify-items-end" : "justify-items-start")}>
              {photo}
              <p
                title={divider(m.created_at)}
                className={cn(
                  "text-left break-words whitespace-pre-wrap [overflow-wrap:anywhere]",
                  big ? "px-1 text-4xl leading-tight" : cn("rounded-[18px] px-3 py-2", mine ? tone.mine : tone.theirs),
                  !big && mine && !first && "rounded-tr-md",
                  !big && mine && !last && "rounded-br-md",
                  !big && !mine && !first && "rounded-tl-md",
                  !big && !mine && !last && "rounded-bl-md",
                )}
              >
                {m.body}
              </p>
              </div>
            );
          })}
          {/* UI20-4: ticks under my last message. */}
          {mine && gi === groups.length - 1 && <span className={cn("px-1 text-xs", tone.muted)}>{seen ? "Seen ✓✓" : "Sent ✓"}</span>}
        </div>
      </div>
    );
  });
}
