import { UnauthorizedOrderForm } from "../../../../../features/reporting/UnauthorizedOrderForm";
import { ReportPageShell } from "../../../../../features/reporting/ReportPageShell";
import { submitUnauthorizedOrderReport } from "../../../../../services/reporting";
import styles from "../../../../../features/reporting/reporting.module.css";

export const metadata = { title: "Report an unauthorized order" };

export default async function Page({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return (
    <ReportPageShell title="Report this order">
      <section className={styles.pageIntro}>
        <p className={styles.eyebrow}>Account security · #{orderId}</p>
        <h1>An order was placed with your number.</h1>
        <p>Confirm whether you placed it and share any details that can help us review it.</p>
      </section>
      <UnauthorizedOrderForm submitReport={submitUnauthorizedOrderReport} />
    </ReportPageShell>
  );
}
