"use client";

import { useState, type FormEvent } from "react";
import { FormField } from "../../components/FormField";
import type { ProblemReportPayload, ReportSubmitter } from "../../services/reporting";
import styles from "./reporting.module.css";

const issueTypes = [
  ["missing", "Missing item", "−"],
  ["wrong", "Wrong item", "↔"],
  ["damaged", "Damaged item", "◇"],
  ["late", "Late delivery", "◷"],
  ["other", "Other", "…"],
] as const;

type SubmissionState = "idle" | "pending" | "success" | "error";

type ProblemReportFormProps = {
  submitReport: ReportSubmitter<ProblemReportPayload>;
};

export function ProblemReportForm({ submitReport }: ProblemReportFormProps) {
  const [issue, setIssue] = useState("missing");
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [state, setState] = useState<SubmissionState>("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("pending");
    setMessage("");
    try {
      await submitReport({ issue, description: description.trim(), photo });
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
      <fieldset className={styles.issueFieldset}>
        <legend>What went wrong?</legend>
        <div className={styles.issueGrid}>
          {issueTypes.map(([value, label, icon]) => (
            <label
              className={`${styles.issueOption} ${issue === value ? styles.issueSelected : ""}`}
              key={value}
            >
              <input
                checked={issue === value}
                name="issue"
                type="radio"
                value={value}
                onChange={() => {
                  setIssue(value);
                  setState("idle");
                  setMessage("");
                }}
              />
              <span className={styles.issueIcon} aria-hidden="true">{icon}</span>
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <FormField
        as="textarea"
        id="problem-description"
        label="Tell us more (optional)"
        maxLength={500}
        placeholder="Describe the issue in detail..."
        value={description}
        onChange={(event) => {
          setDescription(event.target.value);
          setState("idle");
          setMessage("");
        }}
      />
      <p className={styles.characterCount} aria-live="polite">
        {description.length} / 500 characters
      </p>

      <div className={styles.photoField}>
        <label className={styles.photoLabel} htmlFor="problem-photo">
          Add a photo <span>(optional)</span>
        </label>
        <input
          accept="image/*"
          id="problem-photo"
          name="photo"
          type="file"
          onChange={(event) => {
            setPhoto(event.target.files?.[0] ?? null);
            setState("idle");
            setMessage("");
          }}
        />
        {photo ? <p className={styles.fileName}>Selected: {photo.name}</p> : null}
      </div>

      {message ? (
        <p className={state === "error" ? styles.errorMessage : styles.successMessage} role={state === "error" ? "alert" : "status"}>
          {message}
        </p>
      ) : null}
      <button className={styles.submitButton} disabled={state === "pending"} type="submit">
        {state === "pending" ? "Sending…" : "Send report"}
      </button>
    </form>
  );
}
