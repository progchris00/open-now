"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FormField } from "../../components/FormField";
import { PreviewPageFrame } from "../migration/PreviewPageFrame";
import styles from "../migration/prototype-screens.module.css";

export type SupportScreenKind = "inquiry" | "verify";

export function SupportScreen({ kind }: { kind: SupportScreenKind }) {
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [resendSeconds, setResendSeconds] = useState(30);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState("");
  const [preferredDay, setPreferredDay] = useState("");
  const [preferredTime, setPreferredTime] = useState("");

  useEffect(() => {
    if (kind !== "verify" || resendSeconds === 0) return;
    const timer = window.setTimeout(() => setResendSeconds((current) => Math.max(0, current - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [kind, resendSeconds]);

  function showPreviewNotice(event: FormEvent<HTMLFormElement>, text: string) {
    event.preventDefault();
    setStatus(text);
  }

  if (kind === "inquiry") {
    return (
      <PreviewPageFrame title="Send an inquiry" backTo="/businesses/poblacion-barbershop">
        <section className={styles.intro}>
          <p className={styles.eyebrow}>Poblacion Barbershop</p>
          <h2>Send an inquiry</h2>
          <p>Tell the business what you need. They’ll reply by call or text.</p>
        </section>
        <form className={styles.inquiryForm} onSubmit={(event) => showPreviewNotice(event, "Inquiry sending is not connected in this preview.")}>
          <FormField
            autoComplete="name"
            containerClassName={styles.fieldGroup}
            fieldClassName={styles.field}
            id="inquiry-name"
            label="Your name"
            labelClassName={styles.fieldLabel}
            placeholder="Full name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <FormField
            autoComplete="tel"
            containerClassName={styles.fieldGroup}
            fieldClassName={styles.field}
            id="inquiry-phone"
            inputMode="tel"
            label="Mobile number"
            labelClassName={styles.fieldLabel}
            placeholder="09XX XXX XXXX"
            required
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="inquiry-service">Service</label>
            <select className={styles.field} id="inquiry-service" required value={service} onChange={(event) => setService(event.target.value)}>
              <option value="">Choose a service</option>
              <option>Classic Haircut</option>
              <option>Haircut &amp; Beard Trim</option>
              <option>Hair Wash &amp; Massage</option>
              <option>Another service</option>
            </select>
          </div>
          <FormField
            as="textarea"
            containerClassName={styles.fieldGroup}
            fieldClassName={styles.field}
            id="inquiry-details"
            label="What do you need?"
            labelClassName={styles.fieldLabel}
            placeholder="Share a few details about your request"
            required
            rows={4}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <fieldset className={styles.preferredTime}>
            <legend>Preferred day and time</legend>
            <div>
              <label htmlFor="preferred-day">Day</label>
              <input className={styles.field} id="preferred-day" type="date" value={preferredDay} onChange={(event) => setPreferredDay(event.target.value)} />
            </div>
            <div>
              <label htmlFor="preferred-time">Time</label>
              <input className={styles.field} id="preferred-time" type="time" value={preferredTime} onChange={(event) => setPreferredTime(event.target.value)} />
            </div>
          </fieldset>
          <button className={styles.primaryButton} type="submit">Send inquiry</button>
        </form>
        <p className={styles.inquiryNotice}>Inquiry only. No booking or payment is taken here.</p>
        {status ? <p className={styles.notice} role="status">{status}</p> : null}
      </PreviewPageFrame>
    );
  }

  return (
    <PreviewPageFrame title="Verify your number" backTo="/delivery-details">
      <section className={styles.intro}><p className={styles.eyebrow}>First order only</p><h2>Verify your number</h2><p>A 6-digit code was sent to your phone.</p></section>
      <form className={styles.form} onSubmit={(event) => {
        event.preventDefault();
        setStatus(/^\d{6}$/.test(verificationCode) ? "Number verification is not connected in this preview." : "Enter all six digits to continue.");
      }}>
        <fieldset className={styles.codeFieldset}>
          <legend>6-digit code</legend>
          <div className={styles.codeInputs} role="group" aria-label="6-digit verification code">
            {Array.from({ length: 6 }, (_, index) => (
              <input
                aria-label={`Digit ${index + 1} of 6`}
                autoComplete={index === 0 ? "one-time-code" : "off"}
                inputMode="numeric"
                key={index}
                maxLength={1}
                onChange={(event) => {
                  const digit = event.target.value.replace(/\D/g, "").slice(-1);
                  setVerificationCode((current) => {
                    const next = current.padEnd(6, " ").split("");
                    next[index] = digit || " ";
                    return next.join("").trimEnd();
                  });
                }}
                type="text"
                value={verificationCode[index] ?? ""}
              />
            ))}
          </div>
        </fieldset>
        <button className={styles.primaryButton} type="submit">Verify and continue</button>
      </form>
      <p className={styles.resendTimer}>Resend code {resendSeconds > 0 ? <>when the timer ends · <strong>00:{String(resendSeconds).padStart(2, "0")}</strong></> : "is available now"}</p>
      <button className={styles.textButton} disabled={resendSeconds > 0} type="button" onClick={() => { setResendSeconds(30); setStatus("A new code cannot be sent in this preview."); }}>Resend code</button>
      {status ? <p className={styles.notice} role="status">{status}</p> : null}
    </PreviewPageFrame>
  );
}
