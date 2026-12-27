"use client";

/**
 * UI61: the rider's Customer service, set up like a help centre: help with
 * the current delivery first, then answers by topic, and chat last (with the
 * topic filled in, never sent for them). Emergency is always one tap away.
 */
import { ChevronRight, Headset, MessageCircle, PhoneCall, Search } from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState } from "react";

import { useSupportChat } from "@/api/inbox";
import { useRiderTask } from "@/api/rider";

type Topic = { title: string; items: { q: string; a: string }[] };

const TOPICS: Topic[] = [
  {
    title: "Deliveries",
    items: [
      {
        q: "The customer can't be reached",
        a: "Call or text them from the delivery screen. Wait a few minutes at the address. If you still can't reach them, chat with us before you leave so we can decide what happens to the order.",
      },
      {
        q: "I can't find the address",
        a: "Open the map from the delivery screen and check the landmark note. Call the customer for directions. If the pin is clearly wrong, tell us in chat.",
      },
      {
        q: "The shop isn't ready or is closed",
        a: "Wait at the shop if the food is nearly ready. If it is closed or the wait is long, chat with us with the order number so we can sort it out.",
      },
      { q: "Which map app opens for directions", a: "Go to Me, then Ride settings, then Directions open in, and pick Google Maps, Waze or Apple Maps." },
    ],
  },
  {
    title: "Cash and wallet",
    items: [
      {
        q: "Settling the cash I collected",
        a: "Your Wallet shows the cash you are holding. Hand it over at the Openow office. Once it is recorded, your cash on hand goes back down.",
      },
      {
        q: "My cash on hand is too high",
        a: "When your cash on hand passes the limit, you may not get new offers until you settle. Settle at the office, then go online again.",
      },
      {
        q: "An amount in my wallet looks wrong",
        a: "Open the order in Orders to check what was collected. If it still looks wrong, chat with us and name the order number.",
      },
    ],
  },
  {
    title: "Account",
    items: [
      {
        q: "Why my account is paused",
        a: "Openow pauses an account for a reason you can see on the paused notice. While paused you can't go online. A pause with an end time lifts on its own.",
      },
      { q: "Updating my documents", a: "Chat with us to send new photos of your license or OR/CR. We will check them and update your account." },
      { q: "Turning alerts on or off", a: "Go to Me, then Alerts. Turn on the sound and browser notifications so you don't miss offers." },
    ],
  },
];

const chatHref = (about?: string) => (about ? `/rider/support/chat?about=${encodeURIComponent(about)}` : "/rider/support/chat");

const ISSUES = ["Customer can't be reached", "Can't find the address", "Shop isn't ready", "Problem with the order"];

export function HelpCentre() {
  const task = useRiderTask();
  const chat = useSupportChat();
  const [query, setQuery] = useState("");
  const searchId = useId();
  const order = task.data?.order;
  const last = chat.data?.messages.at(-1);

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TOPICS;
    return TOPICS.map((t) => ({ ...t, items: t.items.filter((i) => `${i.q} ${i.a}`.toLowerCase().includes(q)) })).filter((t) => t.items.length);
  }, [query]);

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6 pb-8">
      <header className="grid gap-1">
        <h1 className="text-2xl font-bold">Customer service</h1>
        <p className="text-muted">Find a quick answer, or chat with the Openow team.</p>
      </header>

      {order && (
        <section aria-labelledby={`${searchId}-now`} className="grid gap-3 rounded-card bg-brand-soft p-4">
          <h2 id={`${searchId}-now`} className="font-bold text-brand-strong">
            Help with order #{order.id}
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {ISSUES.map((issue) => (
              <li key={issue}>
                <Link
                  href={chatHref(`Order #${order.id}: ${issue}. `)}
                  className="flex min-h-12 items-center justify-between gap-2 rounded-control bg-surface px-4 font-semibold hover:bg-canvas"
                >
                  {issue}
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {last && (
        <Link href={chatHref()} className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 hover:bg-canvas">
          <MessageCircle aria-hidden="true" className="size-6 shrink-0 text-brand" />
          <span className="grid min-w-0 flex-1">
            <span className="font-semibold">Your conversation</span>
            <span className="truncate text-sm text-muted">{last.body || "Photo"}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
        </Link>
      )}

      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          Search help
        </label>
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search help, e.g. cash"
          className="min-h-12 w-full rounded-control border border-field bg-surface pr-4 pl-12"
        />
      </div>

      {found.length === 0 && (
        <p className="rounded-card bg-surface p-4">
          No answer found.{" "}
          <Link href={chatHref(query.trim())} className="font-semibold text-brand underline-offset-4 hover:underline">
            Chat with us
          </Link>
        </p>
      )}

      {found.map((topic) => (
        <section key={topic.title} className="grid gap-2" aria-label={topic.title}>
          <h2 className="font-bold">{topic.title}</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {topic.items.map((item) => (
              <li key={item.q}>
                <details className="group" open={Boolean(query.trim())}>
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 font-semibold">
                    {item.q}
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted transition-transform group-open:rotate-90 motion-reduce:transition-none"
                    />
                  </summary>
                  <div className="grid gap-3 px-4 pb-4">
                    <p className="text-muted">{item.a}</p>
                    <Link
                      href={chatHref(`${item.q}: `)}
                      className="inline-flex items-center gap-2 justify-self-start font-semibold text-brand underline-offset-4 hover:underline"
                    >
                      <Headset aria-hidden="true" className="size-4" />
                      Still need help? Chat with us
                    </Link>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section aria-label="Other ways to reach us" className="grid gap-2 sm:grid-cols-2">
        <Link
          href={chatHref()}
          className="flex min-h-14 items-center justify-center gap-2 rounded-control bg-brand px-4 font-bold text-on-fill hover:bg-brand-strong"
        >
          <Headset aria-hidden="true" className="size-5" />
          Chat with us
        </Link>
        <a
          href="tel:911"
          className="flex min-h-14 items-center justify-center gap-2 rounded-control border-2 border-danger px-4 font-bold text-danger hover:bg-danger-soft"
        >
          <PhoneCall aria-hidden="true" className="size-5" />
          Emergency: call 911
        </a>
      </section>
    </div>
  );
}
