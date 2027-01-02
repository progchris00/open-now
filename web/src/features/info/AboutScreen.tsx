"use client";

/** UI102: /about: what Openow is, how it works for each side, what it stands for. */
import { Bike, ShoppingBag, Store } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { msg } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";

import { InfoPage } from "./InfoPage";

const SIDES = [
  {
    Icon: ShoppingBag,
    title: msg("For customers"),
    body: msg("Order food, groceries and more from the shops you already know, and follow your rider on the map."),
  },
  { Icon: Store, title: msg("For shops"), body: msg("Take orders from your town without building your own app. You set your products, prices and hours.") },
  { Icon: Bike, title: msg("For riders"), body: msg("Deliver on your own time and keep your whole delivery fee. Go online only when you want.") },
];

const VALUES = [
  { title: msg("Local first"), body: msg("Openow works with the shops in your town, not big chains from far away.") },
  { title: msg("Fair to riders"), body: msg("Riders keep the delivery fee. There is no end-of-day cash handover.") },
  { title: msg("Simple to pay"), body: msg("Pay cash on delivery, or online. No card needed.") },
];

export function AboutScreen() {
  const t = useT();
  return (
    <InfoPage title={msg("About Openow")} lead={msg("Openow connects the shops in your town with the people who order from them and the riders who deliver.")}>
      <section aria-labelledby="sides" className="grid gap-5">
        <h2 id="sides" className="text-2xl font-bold">
          {t("How it works")}
        </h2>
        <ul className="grid gap-4 sm:grid-cols-3">
          {SIDES.map(({ Icon, title, body }) => (
            <li key={title} className="grid content-start gap-3 rounded-card border border-line bg-surface p-5">
              <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-brand-soft text-brand">
                <Icon className="size-5" />
              </span>
              <h3 className="font-bold">{t(title)}</h3>
              <p className="text-muted">{t(body)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="values" className="grid gap-5">
        <h2 id="values" className="text-2xl font-bold">
          {t("What we stand for")}
        </h2>
        <dl className="grid gap-5">
          {VALUES.map(({ title, body }) => (
            <div key={title} className="grid gap-1 border-l-4 border-brand pl-4">
              <dt className="font-bold">{t(title)}</dt>
              <dd className="text-muted">{t(body)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="flex flex-wrap gap-3">
        <Link href="/join" className={buttonVariants()}>
          {t("Join Openow")}
        </Link>
        <Link href="/contact" className={buttonVariants({ variant: "secondary" })}>
          {t("Contact us")}
        </Link>
      </div>
    </InfoPage>
  );
}
