"use client";

/**
 * UI69: rider sign-up starts on its own page. The number and code are taken
 * here; a number that already has a rider account gets the warning right
 * here, not over the rider app. Anyone else goes on to the details form.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useMe } from "@/api/auth";
import { LoadingState } from "@/components/ui/states";
import { AuthSplit } from "@/features/auth/AuthSplit";
import { CodeForm } from "@/features/auth/CodeForm";

import { AlreadyRegistered } from "./AlreadyRegistered";

export function JoinRider() {
  const me = useMe();
  const router = useRouter();
  const [form, setForm] = useState(0);
  const role = me.data?.role;

  // Signed in, not a rider yet: straight on to the details.
  useEffect(() => {
    if (role && role !== "rider") router.replace("/rider/sign-up");
  }, [role, router]);

  if (me.isPending || (role && role !== "rider")) return <LoadingState />;
  return (
    // UI86-1: the split entry frame with the rider photo and the rider's three benefits.
    <AuthSplit
      photo="/bg/card-rider.webp"
      focus="object-[60%_35%]"
      line="Deliver in your town, on your own time."
      facts={["Keep your whole delivery fee", "Go online only when you want", "No end-of-day cash handover"]}
    >
      <section className="grid w-full gap-5 text-ink">
        <div className="grid gap-1.5">
          <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight">Become an Openow rider</h1>
          <p className="text-muted">Enter your mobile number. We text you a 6-digit code, then ask for your area and name.</p>
        </div>
        <CodeForm
          key={form}
          onSignedIn={(account) => {
            if (account.role !== "rider") router.replace("/rider/sign-up");
          }}
        />
        <p className="text-center text-[0.9375rem]">
          Already a rider?{" "}
          <Link href="/sign-in?next=/rider" className="font-semibold text-brand underline underline-offset-2">
            Sign in
          </Link>
        </p>
        {/* UI69: the number already has a rider account: say so here. */}
        {role === "rider" && <AlreadyRegistered mobile={me.data?.mobile} onSignedOut={() => setForm((n) => n + 1)} />}
      </section>
    </AuthSplit>
  );
}
