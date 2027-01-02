"use client";

/** A6: the owner sees the shop's staff and can disable someone at once. */
import { useMe } from "@/api/auth";
import { useDisableStaff, useMyStaff } from "@/api/merchant";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

export function StaffCard() {
  const me = useMe();
  const owner = me.data?.shop_role === "owner";
  const staff = useMyStaff(owner);
  const disable = useDisableStaff();
  const confirm = useConfirm();
  if (!owner) return null;

  const others = staff.data?.filter((member) => member.role !== "owner") ?? [];
  return (
    <Card className="grid gap-3">
      <h2 className="text-xl font-bold">Staff</h2>
      <p className="text-sm text-muted">
        Openow adds staff for you. Each person signs in with their own number. Disable someone
        right away if they leave.
      </p>
      {staff.isPending && <LoadingState />}
      {staff.isError && <ErrorState message="Staff could not be loaded." onRetry={() => void staff.refetch()} />}
      {staff.data && others.length === 0 && <EmptyState title="No staff yet." />}
      <ul className="grid gap-2">
        {others.map((member) => (
          <li key={member.id} className="flex items-center justify-between gap-2">
            <span>
              <span className="font-bold">{member.name}</span>{" "}
              <span className="text-sm text-muted">{member.role}</span>
            </span>
            {member.active ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  const answer = await confirm({
                    title: `Disable ${member.name}?`,
                    body: "They can no longer see or change your shop.",
                    confirmLabel: "Disable",
                    danger: true,
                  });
                  if (answer.ok) disable.mutate(member.id);
                }}
              >
                Disable
              </Button>
            ) : (
              <Badge tone="danger">Disabled</Badge>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
