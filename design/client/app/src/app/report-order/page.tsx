import { ScreenHeader } from "../../components/ScreenHeader";
import { UnauthorizedOrderForm } from "../../features/reporting/UnauthorizedOrderForm";
import { submitUnauthorizedOrderReport } from "../../services/reporting";
import styles from "../../features/reporting/reporting.module.css";

export const metadata = { title: "Report this order" };

export default function ReportOrderPage() {
  return (
    <main className={styles.reportPage}>
      <ScreenHeader title="Report this order" backTo="/" />
      <section className={styles.pageIntro}>
        <p className={styles.eyebrow}>Account security</p>
        <h1>An order was placed with your number.</h1>
        <p>Confirm whether you placed it and share any details that can help us review it.</p>
      </section>
      <UnauthorizedOrderForm submitReport={submitUnauthorizedOrderReport} />
    </main>
  );
}
