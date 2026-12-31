import { ScreenHeader } from "../../components/ScreenHeader";
import styles from "./reporting.module.css";

type ReportPageShellProps = {
  title: string;
  children: React.ReactNode;
};

export function ReportPageShell({ title, children }: ReportPageShellProps) {
  return (
    <main className={styles.reportPage}>
      <ScreenHeader title={title} backTo="/" />
      {children}
    </main>
  );
}
