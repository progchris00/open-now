"use client";

/** UI102: /help: common questions in groups; each answer opens in place. */
import { ChevronDown } from "lucide-react";
import Link from "next/link";

import { msg } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";

import { InfoPage } from "./InfoPage";

const GROUPS: [string, [string, string][]][] = [
  [
    msg("Ordering"),
    [
      [
        msg("Do I need an account to look around?"),
        msg("No. You can browse shops and products first. You sign in with your mobile number when you check out."),
      ],
      [msg("How do I follow my order?"), msg("Open Your orders. You will see each step, and your rider on the map once the order is on its way.")],
      [msg("Can I cancel an order?"), msg("You can cancel until the shop accepts it. After that, message customer service from the order page.")],
    ],
  ],
  [
    msg("Payments"),
    [
      [msg("How can I pay?"), msg("Pay cash to the rider when your order arrives, or pay online when the shop offers it.")],
      [msg("Do I get a discount as a senior citizen or PWD?"), msg("Yes. Add your ID in Account, and show it to the rider when your order arrives.")],
    ],
  ],
  [
    msg("Shops"),
    [
      [
        msg("How do I open my shop on Openow?"),
        msg("Go to Open your shop, sign in with your mobile number, and fill in your shop's details. Our team reviews it before you go live."),
      ],
      [msg("Who sets the prices?"), msg("You do. You also set your products, store hours and when you are closed.")],
    ],
  ],
  [
    msg("Riders"),
    [
      [msg("How do I become a rider?"), msg("Go to Start delivering, sign up with your mobile number, and send your documents. Our team reviews them.")],
      [msg("How much do riders earn?"), msg("Riders keep the whole delivery fee of each order they deliver.")],
    ],
  ],
];

export function HelpScreen() {
  const t = useT();
  return (
    <InfoPage title={msg("Help centre")} lead={msg("Answers to the questions people ask most.")}>
      {GROUPS.map(([group, items]) => (
        <section key={group} aria-labelledby={`help-${group}`} className="grid gap-3">
          <h2 id={`help-${group}`} className="text-xl font-bold">
            {t(group)}
          </h2>
          <div className="grid divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
            {items.map(([question, answer]) => (
              <details key={question} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                  {t(question)}
                  <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <p className="px-5 pb-4 text-muted">{t(answer)}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <p className="rounded-card bg-brand-soft p-5">
        {t("Still need help?")}{" "}
        <Link href="/contact" className="font-bold text-brand underline underline-offset-4">
          {t("Contact us")}
        </Link>
      </p>
    </InfoPage>
  );
}
