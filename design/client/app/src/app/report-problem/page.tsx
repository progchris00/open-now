import { ScreenHeader } from "../../components/ScreenHeader";
import { ProblemReportForm } from "../../features/reporting/ProblemReportForm";
import { submitProblemReport } from "../../services/reporting";
import styles from "../../features/reporting/reporting.module.css";

export const metadata = { title: "Report a problem" };

export default function ReportProblemPage() {
  return (
    <main className={styles.reportPage}>
      <ScreenHeader title="Report a problem" backTo="/" />
      <section className={styles.pageIntro}>
        <p className={styles.eyebrow}>Order support</p>
        <h1>Having an issue with your order?</h1>
        <p>Tell us what went wrong so we can help you.</p>
      </section>
      <ProblemReportForm submitReport={submitProblemReport} />
    </main>
  );
}
