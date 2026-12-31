import { ProblemReportForm } from "../../../../features/reporting/ProblemReportForm";
import { ReportPageShell } from "../../../../features/reporting/ReportPageShell";
import { submitProblemReport } from "../../../../services/reporting";
import styles from "../../../../features/reporting/reporting.module.css";

export const metadata = { title: "Report an order problem" };

export default async function Page({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  return (
    <ReportPageShell title="Report a problem">
      <section className={styles.pageIntro}>
        <p className={styles.eyebrow}>Order support · #{orderId}</p>
        <h1>Having an issue with your order?</h1>
        <p>Tell us what went wrong so we can help you.</p>
      </section>
      <ProblemReportForm submitReport={submitProblemReport} />
    </ReportPageShell>
  );
}
