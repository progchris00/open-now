import type {
  InputHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import styles from "./shared-components.module.css";

type SharedFieldProps = {
  id: string;
  label: React.ReactNode;
  hint?: string;
  error?: string;
  containerClassName?: string;
  labelClassName?: string;
  fieldClassName?: string;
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
  containerClassName,
  labelClassName,
  fieldClassName,
  as = "input",
  ...fieldProps
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const inputClassName = [
    styles.fieldInput,
    error ? styles.fieldInputError : "",
    fieldClassName ?? "",
  ].filter(Boolean).join(" ");

  return (
    <div className={[styles.formField, containerClassName].filter(Boolean).join(" ")}>
      <label className={[styles.fieldLabel, labelClassName].filter(Boolean).join(" ")} htmlFor={id}>
        {label}
      </label>
      {as === "textarea" ? (
        <textarea
          {...(fieldProps as TextareaHTMLAttributes<HTMLTextAreaElement>)}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={inputClassName}
          id={id}
        />
      ) : (
        <input
          {...(fieldProps as InputHTMLAttributes<HTMLInputElement>)}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={inputClassName}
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
