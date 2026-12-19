import { HealthDashboard } from "./health-dashboard";


export default function Page() {
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <section
        aria-labelledby="health-heading"
        className="w-full max-w-[38rem] rounded-card border border-line bg-surface p-6 shadow-xl shadow-ink/5 md:p-12"
      >
        <p className="mb-3 text-sm font-extrabold tracking-widest text-brand uppercase">
          OpenNow.online
        </p>
        <h1
          className="text-4xl leading-none font-bold tracking-tight md:text-6xl"
          id="health-heading"
        >
          OpenNow system health
        </h1>
        <p className="mt-4 mb-8 leading-relaxed text-muted">
          Local development services report their current availability here.
        </p>
        <HealthDashboard />
      </section>
    </main>
  );
}
