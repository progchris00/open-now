"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormField } from "../../components/FormField";
import { PreviewPageFrame } from "../migration/PreviewPageFrame";
import styles from "../migration/prototype-screens.module.css";

export type SupportScreenKind = "inquiry" | "verify";
export function SupportScreen({ kind }: { kind: SupportScreenKind }) {
 const [message, setMessage] = useState(""); const [status, setStatus] = useState(""); const [verificationCode, setVerificationCode] = useState("");
 function showPreviewNotice(event: FormEvent<HTMLFormElement>, text: string) { event.preventDefault(); setStatus(text); }
  if (kind === "inquiry") {
    return (
      <PreviewPageFrame title="Support inquiry" backTo="/home">
        <section className={styles.intro}><p className={styles.eyebrow}>Poblacion Barbershop</p><h2>How can we help?</h2><p>Write a message for the support team.</p></section>
        <div className={styles.chatBubble}><strong>Poblacion Barbershop</strong><p>Hi! Send us a message and we’ll get back to you.</p></div>
        <form className={styles.form} onSubmit={(event) => showPreviewNotice(event, "Sending messages is not connected in this preview.")}>
          <FormField
            as="textarea"
            containerClassName={styles.fieldGroup}
            fieldClassName={styles.field}
            id="support-message"
            label="Your message"
            labelClassName={styles.fieldLabel}
            placeholder="Write a message"
            required
            rows={4}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <button className={styles.primaryButton} type="submit">Send message</button>
        </form>
        {status ? <p className={styles.notice} role="status">{status}</p> : null}
      </PreviewPageFrame>
    );
  }

  return (
    <PreviewPageFrame title="Verify your number" backTo="/support/inquiry">
      <section className={styles.intro}><p className={styles.eyebrow}>Account verification</p><h2>Verify your number</h2><p>Enter the code sent to your phone to continue.</p></section>
      <form className={styles.form} onSubmit={(event) => showPreviewNotice(event, "Number verification is not connected in this preview.")}>
        <FormField
          containerClassName={styles.fieldGroup}
          fieldClassName={styles.field}
          id="verification-code"
          inputMode="numeric"
          label="Verification code"
          labelClassName={styles.fieldLabel}
          maxLength={6}
          autoComplete="one-time-code"
          placeholder="6-digit code"
          required
          value={verificationCode}
          onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, ""))}
        />
        <button className={styles.primaryButton} type="submit">Continue</button>
      </form>
      <button className={styles.textButton} type="button" onClick={() => setStatus("A new code cannot be sent in this preview.")}>Resend code</button>
      {status ? <p className={styles.notice} role="status">{status}</p> : null}
    </PreviewPageFrame>
  );
}
