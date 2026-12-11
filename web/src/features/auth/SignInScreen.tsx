"use client";

/**
 * Sign in (S1-10.2). Phone: full width. Tablet: a centered 480 px card.
 * Desktop: the card beside a short welcome panel.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Card } from "@/components/ui/card";
import { customerModeOn } from "@/lib/customer-mode";

import { CodeForm } from "./CodeForm";
import { homeFor, safeNext } from "./routes";

export function SignInScreen({ next }: { next?: string }) {
  const router = useRouter();
  return (
    <div className="mx-auto grid w-full gap-8 md:max-w-[30rem] xl:max-w-5xl xl:grid-cols-2 xl:items-center">
      <div className="hidden xl:grid xl:gap-3">
        <p className="text-sm font-extrabold tracking-widest text-brand uppercase">
          Openow
        </p>
        <p className="text-4xl font-bold">No password needed.</p>
        <p className="text-muted">
          Sign in with your mobile number and the code we text you. You stay
          signed in on this phone.
        </p>
      </div>
      <Card className="grid gap-4">
        <h1 className="text-2xl font-bold">Sign in</h1>
        <CodeForm
          onSignedIn={(account) =>
            router.replace(safeNext(next) ?? (customerModeOn() ? "/" : homeFor(account.role, account.shop_role)))
          }
        />
        <p className="text-sm text-muted">
          By signing in you agree to how we use your data:{" "}
          <Link href="/privacy" className="text-brand underline">
            privacy notice
          </Link>
          .
        </p>
      </Card>
    </div>
  );
}
