import { ProblemReportForm } from "../../features/reporting/ProblemReportForm";
import { ReportPageShell } from "../../features/reporting/ReportPageShell";
import { submitProblemReport } from "../../services/reporting";
import styles from "../../features/reporting/reporting.module.css";

export const metadata = { title: "Report a problem" };

export default function ReportProblemPage() {
  return (
    <ReportPageShell title="Report a problem">
      <section className={styles.pageIntro}>
        <p className={styles.eyebrow}>Order support</p>
        <h1>Having an issue with your order?</h1>
        <p>Tell us what went wrong so we can help you.</p>
      </section>
      <ProblemReportForm submitReport={submitProblemReport} />
    </ReportPageShell>
  );
}
