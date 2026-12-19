"use client";

/**
 * UI4-11: the ten recovery codes, shown once. Each signs in once when the
 * authenticator app is lost; only their hashes are kept, so they can't be
 * shown again. Done waits until the admin says they saved them.
 */
import { useState } from "react";

import { adButton, Button } from "../ui/button";

type Props = { codes: string[]; onDone: () => void; doneLabel?: string };

export function codesText(codes: string[]): string {
  return `Openow admin recovery codes. Each works once.\n\n${codes.join("\n")}\n`;
}

export function RecoveryCodesPanel({ codes, onDone, doneLabel = "I saved them" }: Props) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const text = codesText(codes);
  return (
    <section aria-labelledby="codes-title" className="grid gap-4 rounded-xl border-2 border-ad-amber bg-ad-amber-soft p-4">
      <h2 id="codes-title" className="text-[19px] font-bold">
        Save your recovery codes
      </h2>
      <p>
        If you lose your authenticator app, each code signs you in once. They are shown only now. Keep them on paper or in a
        password manager, not on the phone with the app.
      </p>
      <ol aria-label="Recovery codes" className="ad-num grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-ad-surface p-3 text-lg font-semibold tracking-wider">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => undefined)}
        >
          {copied ? "Copied" : "Copy codes"}
        </Button>
        <a
          className={adButton({ variant: "secondary", size: "sm" })}
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
          download="openow-recovery-codes.txt"
        >
          Download .txt
        </a>
      </div>
      <label className="flex min-h-9 items-center gap-2 font-semibold">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        I&apos;ve put them somewhere safe
      </label>
      <Button disabled={!saved} onClick={onDone}>
        {doneLabel}
      </Button>
    </section>
  );
}
