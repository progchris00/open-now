import Link from "next/link";
import styles from "./shared-components.module.css";

type ScreenHeaderProps = {
  title: string;
  backTo?: string;
  rightAction?: React.ReactNode;
};

export function ScreenHeader({ title, backTo, rightAction }: ScreenHeaderProps) {
  return (
    <header className={styles.screenHeader}>
      <div className={styles.headerSide}>
        {backTo ? (
          <Link className={styles.backLink} href={backTo} aria-label="Go back">
            <span aria-hidden="true">←</span>
          </Link>
        ) : null}
      </div>
      <h1 className={styles.headerTitle}>{title}</h1>
      <div className={`${styles.headerSide} ${styles.headerActions}`}>
        {rightAction}
      </div>
    </header>
  );
}
