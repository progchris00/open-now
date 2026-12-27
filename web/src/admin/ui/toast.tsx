"use client";

/** UI4: a short note after an action, using the action's own verb ("Rider assigned"). */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";

type Toast = { id: number; message: string; tone: "done" | "error" };

const Context = createContext<((message: string, tone?: Toast["tone"]) => void) | null>(null);

export const TOAST_MS = 4_000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((message: string, tone: Toast["tone"] = "done") => {
    setToasts((list) => [...list, { id: Date.now() + Math.random(), message, tone }]);
  }, []);
  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setTimeout(() => setToasts((list) => list.slice(1)), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toasts]);
  return (
    <Context.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="fixed right-4 bottom-4 z-[70] grid gap-2">
        {toasts.map((toast) => (
          <p
            key={toast.id}
            className={
              toast.tone === "error"
                ? "ad-rise rounded-lg bg-ad-red px-4 py-3 font-semibold text-ad-on-fill shadow-lg"
                : "ad-rise rounded-lg bg-ad-ink px-4 py-3 font-semibold text-ad-bg shadow-lg"
            }
          >
            {toast.message}
          </p>
        ))}
      </div>
    </Context.Provider>
  );
}

export function useToast() {
  const show = useContext(Context);
  if (!show) throw new Error("useToast needs ToastProvider");
  return show;
}
