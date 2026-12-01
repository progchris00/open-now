import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

/** Any address with no page (F1). */
export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-5">
      <section className="grid w-full max-w-[38rem] gap-4 rounded-card border border-line bg-surface p-6 md:p-12">
        <h1 className="text-3xl font-bold">Page not found</h1>
        <p className="text-muted">The page you opened does not exist or has moved.</p>
        <Link href="/" className={buttonVariants({ className: "justify-self-start" })}>
          Go home
        </Link>
      </section>
    </main>
  );
}
