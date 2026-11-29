"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <section className="w-full max-w-[38rem] rounded-card border border-line bg-surface p-6 md:p-12">
        <h1 className="text-4xl font-bold">OpenNow system health</h1>
        <div role="alert" className="mt-4 grid justify-items-start gap-3 text-danger">
          <p>The health page could not be loaded.</p>
          <Button variant="dark" onClick={reset}>
            Try again
          </Button>
        </div>
      </section>
    </main>
  );
}
