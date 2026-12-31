import styles from "./shared-components.module.css";

type QuantityControlProps = {
  value: number;
  min?: number;
  onChange: (nextValue: number) => void;
  label: string;
};

export function QuantityControl({
  value,
  min = 1,
  onChange,
  label,
}: QuantityControlProps) {
  return (
    <div className={styles.quantityControl} role="group" aria-label={label}>
      <button
        className={styles.quantityButton}
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        −
      </button>
      <output className={styles.quantityValue} aria-live="polite">
        {value}
      </output>
      <button
        className={styles.quantityButton}
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}
