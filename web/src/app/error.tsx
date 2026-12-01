"use client";

/** Any page that crashes lands here (F1): a plain message, never a page name. */
import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";

type ErrorPageProps = { error?: Error & { digest?: string }; reset: () => void };

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <section
        role="alert"
        className="grid w-full max-w-[38rem] gap-4 rounded-card border border-line bg-surface p-6 md:p-12"
      >
        <h1 className="text-3xl font-bold">Something went wrong</h1>
        <p className="text-muted">
          This page could not be shown. Try again; if it keeps happening, tell the Openow team
          {error?.digest ? (
            <>
              {" "}
              and mention code <span className="font-mono">{error.digest}</span>
            </>
          ) : null}
          .
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={reset}>Try again</Button>
          <Link href="/" className={buttonVariants({ variant: "secondary" })}>
            Go home
          </Link>
        </div>
      </section>
    </main>
  );
}
