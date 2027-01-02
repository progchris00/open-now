"use client";

/**
 * UI102: /terms: the terms of service.
 * TODO(owner): a plain-language DRAFT; have it reviewed by a lawyer before release.
 */
import Link from "next/link";

import { msg } from "@/i18n/core";
import { useT } from "@/i18n/I18nProvider";

import { InfoPage } from "./InfoPage";

const SECTIONS: [string, string][] = [
  [
    msg("Who we are"),
    msg(
      "Openow is an app that lets you order from shops in your town and have riders deliver to you. These terms apply when you use Openow as a customer, a shop or a rider.",
    ),
  ],
  [
    msg("Your account"),
    msg("You sign in with your mobile number and a code we text you. Keep your phone safe; you are responsible for what is done with your account."),
  ],
  [
    msg("Orders and prices"),
    msg("Shops set their own products and prices. An order is confirmed when the shop accepts it. The total you see at checkout includes the delivery fee."),
  ],
  [
    msg("Paying"),
    msg("You can pay cash on delivery, or online when the shop offers it. Senior citizen and PWD discounts apply as the law provides, with a valid ID."),
  ],
  [
    msg("Delivery"),
    msg("Riders deliver to the address you give. Delivery times are estimates. Please be ready to receive your order and pay, if paying cash."),
  ],
  [
    msg("Cancellations and refunds"),
    msg(
      "You can cancel until the shop accepts your order. If something is wrong with an order, contact customer service and we will work with the shop and rider to fix it.",
    ),
  ],
  [msg("Shops"), msg("Shops must give true details about their products, keep their hours up to date, and follow food safety and consumer laws.")],
  [msg("Riders"), msg("Riders must hold a valid licence and documents, drive safely, and hand over orders and change honestly.")],
  [msg("Fair use"), msg("Do not misuse Openow: no fake orders, harassment, fraud, or attempts to break the app. We may pause or close accounts that do.")],
  [
    msg("Our responsibility"),
    msg(
      "We work to keep Openow running well, but we cannot promise it will always be available. Shops are responsible for their products, and riders for their deliveries.",
    ),
  ],
  [msg("Changes to these terms"), msg("We may update these terms. If the change is important, we will tell you in the app before it takes effect.")],
  [msg("Law"), msg("These terms follow the laws of the Republic of the Philippines.")],
];

export function TermsScreen() {
  const t = useT();
  return (
    <InfoPage title={msg("Terms of service")} lead={msg("The rules for using Openow, in plain words.")} updated="2027-01-02">
      <ol className="grid list-none gap-7">
        {SECTIONS.map(([title, body], index) => (
          <li key={title} className="grid gap-1.5">
            <h2 className="text-lg font-bold">
              <span className="r-num mr-2 text-muted">{index + 1}.</span>
              {t(title)}
            </h2>
            <p className="text-[1.0625rem] leading-relaxed">{t(body)}</p>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-6 text-muted">
        <p>
          {t("Questions about these terms?")}{" "}
          <Link href="/contact" className="font-semibold text-brand underline underline-offset-4">
            {t("Contact us")}
          </Link>
        </p>
        <Link href="/privacy" className="font-semibold text-brand underline underline-offset-4">
          {t("Privacy notice")}
        </Link>
      </div>
    </InfoPage>
  );
}
