/**
 * UI41-2: a delivery in five steps. The rider always sees which step,
 * its name as the page heading, and what comes next.
 */
import type { Task } from "@/api/rider";
import { cn } from "@/lib/cn";

export const STEPS = ["Go to the shop", "Wait for the shop", "Take a photo of the order", "Go to the customer", "Finish the delivery"] as const;

/** Step index (0-4) from the task and what this phone already recorded. */
export function currentStep(order: Pick<Task, "status" | "has_pickup_photo">, done: { paid: boolean; collected: boolean }): number {
  if (order.status === "ready") return done.paid ? 1 : 0;
  if (order.has_pickup_photo === false) return 2;
  return done.collected ? 4 : 3;
}

export function StepHeader({ current }: { current: number }) {
  const next = STEPS[current + 1];
  return (
    <header className="grid gap-3">
      <div className="grid gap-1">
        <p className="text-sm font-bold text-brand-strong">
          Step {current + 1} of {STEPS.length}
        </p>
        <h1 className="text-[1.625rem] leading-tight font-extrabold">{STEPS[current]}</h1>
      </div>
      <ol aria-label="Delivery steps" className="grid grid-cols-5 gap-1.5">
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={index === current ? "step" : undefined}
            className={cn("h-1.5 rounded-full", index < current ? "bg-brand" : index === current ? "bg-sodium" : "bg-line")}
          >
            <span className="sr-only">
              {label}
              {index < current ? " (done)" : ""}
            </span>
          </li>
        ))}
      </ol>
      {next && <p className="text-sm font-semibold text-muted">Next: {next}</p>}
    </header>
  );
}
