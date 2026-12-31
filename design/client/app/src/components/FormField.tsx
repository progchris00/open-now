import type {
  InputHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import styles from "./shared-components.module.css";

type SharedFieldProps = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
};

type FormFieldProps =
  | (SharedFieldProps & {
      as: "textarea";
      inputProps?: never;
    } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">)
  | (SharedFieldProps & {
      as?: "input";
    } & Omit<InputHTMLAttributes<HTMLInputElement>, "id">);

export function FormField({
  id,
  label,
  hint,
  error,
  as = "input",
  ...fieldProps
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={styles.formField}>
      <label className={styles.fieldLabel} htmlFor={id}>
        {label}
      </label>
      {as === "textarea" ? (
        <textarea
          {...(fieldProps as TextareaHTMLAttributes<HTMLTextAreaElement>)}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={`${styles.fieldInput} ${error ? styles.fieldInputError : ""}`}
          id={id}
        />
      ) : (
        <input
          {...(fieldProps as InputHTMLAttributes<HTMLInputElement>)}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={`${styles.fieldInput} ${error ? styles.fieldInputError : ""}`}
          id={id}
        />
      )}
      {hint ? (
        <span className={styles.fieldHint} id={hintId}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className={styles.fieldError} id={errorId}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
