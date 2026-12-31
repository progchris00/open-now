"use client";

import { useState, type FormEvent } from "react";
import { FormField } from "../../components/FormField";
import type {
  ReportSubmitter,
  UnauthorizedOrderPayload,
} from "../../services/reporting";
import styles from "./reporting.module.css";

type SubmissionState = "idle" | "pending" | "success" | "error";

type UnauthorizedOrderFormProps = {
  submitReport: ReportSubmitter<UnauthorizedOrderPayload>;
};

export function UnauthorizedOrderForm({ submitReport }: UnauthorizedOrderFormProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [description, setDescription] = useState("");
  const [state, setState] = useState<SubmissionState>("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmed) {
      setState("error");
      setMessage("Confirm that you did not place this order before continuing.");
      return;
    }

    setState("pending");
    setMessage("");
    try {
      await submitReport({
        confirmsUnauthorized: confirmed,
        description: description.trim(),
      });
      setState("success");
      setMessage("Your report was sent. Our team will review it.");
    } catch (error) {
      setState("error");
      setMessage(
        error instanceof Error ? error.message : "We could not send your report.",
      );
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <section className={styles.orderSummary} aria-labelledby="order-details-title">
        <span className={styles.orderMark} aria-hidden="true">#</span>
        <div>
          <h2 id="order-details-title">Order details</h2>
          <p>Shop, time, items, total</p>
        </div>
      </section>

      <label className={styles.confirmOption}>
        <input
          checked={confirmed}
          name="unauthorized-order"
          type="checkbox"
          onChange={(event) => {
            setConfirmed(event.target.checked);
            setState("idle");
            setMessage("");
          }}
        />
        <span>I didn’t place this order</span>
      </label>

      <FormField
        as="textarea"
        fieldClassName={styles.textarea}
        id="unauthorized-description"
        label={
          <>
            Additional information{" "}
            <span className={styles.optionalLabel}>(optional)</span>
          </>
        }
        maxLength={500}
        placeholder="Anything else?"
        value={description}
        onChange={(event) => {
          setDescription(event.target.value);
          setState("idle");
          setMessage("");
        }}
      />
      <p className={styles.characterCount}>
        {description.length} / 500 characters
      </p>

      {message ? (
        <p className={state === "error" ? styles.errorMessage : styles.successMessage} role={state === "error" ? "alert" : "status"}>
          {message}
        </p>
      ) : null}
      <button className={styles.submitButton} disabled={state === "pending"} type="submit">
        {state === "pending" ? "Sending…" : "Report this order"}
      </button>
    </form>
  );
}
