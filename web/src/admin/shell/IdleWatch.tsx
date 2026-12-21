"use client";

/**
 * UI36-2: sign the admin out after `minutes` without activity (any tab),
 * with a warning a minute before. The server enforces it too
 * (accounts/admin_idle.py); this keeps the screen honest and polite.
 */
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/api/client";

import { Button } from "../ui/button";
import { lastActive, markActive, setIdleHandler } from "./activity";

export { backgroundHeader, markActive } from "./activity";

const WARN_MS = 60_000;
const EVENTS = ["keydown", "pointerdown", "wheel", "touchstart", "scroll"] as const;

export function IdleWatch({ minutes }: { minutes: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [warning, setWarning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const gone = useRef(false);
  const leaving = useRef(false);

  const toSignIn = useCallback(() => {
    if (gone.current) return;
    gone.current = true;
    const mins = minutes === 30 ? "" : `&mins=${minutes}`;
    router.replace(`/admin/login?next=${encodeURIComponent(pathname)}&why=idle${mins}`);
  }, [minutes, pathname, router]);

  useEffect(() => {
    setIdleHandler(toSignIn);
    return () => setIdleHandler(null);
  }, [toSignIn]);

  useEffect(() => {
    const onActivity = () => {
      if (!warning) markActive();
    };
    for (const name of EVENTS) document.addEventListener(name, onActivity, { passive: true, capture: true });
    const tick = () => {
      const left = minutes * 60_000 - (Date.now() - lastActive());
      if (left <= 0) {
        if (leaving.current) return;
        leaving.current = true;
        setWarning(false);
        void api.POST("/api/auth/logout", {}).finally(toSignIn);
        return;
      }
      setWarning(left <= WARN_MS);
      setSecondsLeft(Math.max(1, Math.ceil(left / 1000)));
    };
    const timer = setInterval(tick, 1_000);
    return () => {
      clearInterval(timer);
      for (const name of EVENTS) document.removeEventListener(name, onActivity, { capture: true });
    };
  }, [minutes, toSignIn, warning]);

  if (!warning) return null;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="idle-title"
        aria-describedby="idle-body"
        className="grid w-full max-w-sm gap-4 rounded-2xl bg-ad-surface p-6 text-ad-ink shadow-2xl"
      >
        <h2 id="idle-title" className="text-xl font-bold">
          Still there?
        </h2>
        <p id="idle-body" className="text-ad-muted">
          You&apos;ll be signed out in {secondsLeft >= 60 ? "60" : secondsLeft} seconds because there&apos;s been no activity. Anything not saved
          will be lost.
        </p>
        <div className="flex justify-end">
          <Button
            autoFocus
            onClick={() => {
              markActive();
              setWarning(false);
              void api.GET("/api/auth/me");
            }}
          >
            Stay signed in
          </Button>
        </div>
      </div>
    </div>
  );
}
