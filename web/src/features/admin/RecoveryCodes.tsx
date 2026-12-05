"use client";

/**
 * A2: the ten recovery codes, shown once. Each signs in once when the
 * authenticator app is lost; only their hashes are kept, so they can't be
 * shown again.
 */
import { useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";

type RecoveryCodesProps = { codes: string[]; onDone: () => void; doneLabel?: string };

export function RecoveryCodes({ codes, onDone, doneLabel = "I saved them" }: RecoveryCodesProps) {
  const [copied, setCopied] = useState(false);
  const text = `Openow admin recovery codes. Each works once.\n\n${codes.join("\n")}\n`;

  return (
    <div className="grid gap-3 rounded-control bg-canvas p-3">
      <h2 className="text-lg font-bold">Save your recovery codes</h2>
      <p className="text-sm text-muted">
        If you lose your authenticator app, each code signs you in once. They are shown only
        now: keep them somewhere safe, not on this phone.
      </p>
      <ol className="grid grid-cols-2 gap-1 font-mono text-base">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => undefined)
          }
        >
          {copied ? "Copied" : "Copy codes"}
        </Button>
        <a
          className={buttonVariants({ variant: "secondary", size: "sm" })}
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
          download="openow-recovery-codes.txt"
        >
          Download .txt
        </a>
      </div>
      <Button onClick={onDone}>{doneLabel}</Button>
    </div>
  );
}
