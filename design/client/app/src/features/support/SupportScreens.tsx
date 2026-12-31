"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { BottomNavigation, type NavigationItem } from "../../components/BottomNavigation";
import { ScreenHeader } from "../../components/ScreenHeader";
import styles from "../migration/prototype-screens.module.css";

const navigation: NavigationItem[] = [
  { id: "home", label: "Home", href: "/home", icon: "⌂" },
  { id: "shop", label: "Shop", href: "/", icon: "⌕" },
  { id: "cart", label: "Cart", href: "/cart", icon: "▤" },
  { id: "orders", label: "Orders", href: "/orders/preview", icon: "◷" },
];

function PageFrame({
  title,
  backTo,
  children,
  showNavigation = false,
  activeItem = "home",
}: {
  title: string;
  backTo?: string;
  children: React.ReactNode;
  showNavigation?: boolean;
  activeItem?: string;
}) {
  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <ScreenHeader title={title} backTo={backTo} />
        {children}
      </div>
      {showNavigation ? <BottomNavigation items={navigation} activeItem={activeItem} /> : null}
    </main>
  );
}

export type SupportScreenKind = "inquiry" | "verify";
export function SupportScreen({ kind }: { kind: SupportScreenKind }) {
 const [message, setMessage] = useState(""); const [status, setStatus] = useState(""); const [verificationCode, setVerificationCode] = useState("");
 function showPreviewNotice(event: FormEvent<HTMLFormElement>, text: string) { event.preventDefault(); setStatus(text); }
  if (kind === "inquiry") {
    return (
      <PageFrame title="Support inquiry" backTo="/home">
        <section className={styles.intro}><p className={styles.eyebrow}>Poblacion Barbershop</p><h2>How can we help?</h2><p>Write a message for the support team.</p></section>
        <div className={styles.chatBubble}><strong>Poblacion Barbershop</strong><p>Hi! Send us a message and we’ll get back to you.</p></div>
        <form className={styles.form} onSubmit={(event) => showPreviewNotice(event, "Sending messages is not connected in this preview.")}><label className={styles.fieldLabel} htmlFor="support-message">Your message</label><textarea className={styles.field} id="support-message" rows={4} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write a message" required /><button className={styles.primaryButton} type="submit">Send message</button></form>
        {status ? <p className={styles.notice} role="status">{status}</p> : null}
      </PageFrame>
    );
  }

  return (
    <PageFrame title="Verify your number" backTo="/support/inquiry">
      <section className={styles.intro}><p className={styles.eyebrow}>Account verification</p><h2>Verify your number</h2><p>Enter the code sent to your phone to continue.</p></section>
      <form className={styles.form} onSubmit={(event) => showPreviewNotice(event, "Number verification is not connected in this preview.")}><label className={styles.fieldLabel} htmlFor="verification-code">Verification code</label><input className={styles.field} id="verification-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={verificationCode} onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, ""))} placeholder="6-digit code" required /><button className={styles.primaryButton} type="submit">Continue</button></form>
      <button className={styles.textButton} type="button" onClick={() => setStatus("A new code cannot be sent in this preview.")}>Resend code</button>
      {status ? <p className={styles.notice} role="status">{status}</p> : null}
    </PageFrame>
  );
}
