"use client";

/**
 * A6: an admin adds managers and staff to a shop by mobile number. The
 * person signs in with their own number and SMS code; no password is made.
 */
import { useState } from "react";

import { useAddStaff, useChangeStaff, useShopStaff } from "@/api/admin";
import { errorMessage } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Input, Select } from "@/components/ui/field";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { useCanChange } from "@/admin/shell/useRole";

export function StaffPanel({ shopId, shopName }: { shopId: number; shopName: string }) {
  const staff = useShopStaff(shopId);
  const add = useAddStaff(shopId);
  const change = useChangeStaff(shopId);
  const confirm = useConfirm();
  // UI32-1: only Full admins change a shop's staff.
  const canChange = useCanChange();
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"manager" | "staff">("staff");

  return (
    <div className="grid gap-3">
      {staff.isPending && <LoadingState label="Loading staff…" />}
      {staff.isError && <ErrorState message="Staff could not be loaded." onRetry={() => void staff.refetch()} />}
      <ul className="grid gap-2">
        {staff.data?.map((member) => (
          <li key={member.id} className="flex items-center justify-between gap-2 rounded-control border border-line p-2">
            <span>
              <span className="font-bold">{member.name || member.mobile}</span>{" "}
              <span className="text-sm text-muted">{member.mobile}</span>
            </span>
            <span className="flex items-center gap-2">
              <Badge tone={member.active ? "good" : "danger"}>
                {member.active ? member.role : "disabled"}
              </Badge>
              {member.role !== "owner" && canChange && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const answer = await confirm({
                      title: member.active ? `Disable ${member.name}?` : `Enable ${member.name}?`,
                      body: member.active
                        ? `They can no longer work at ${shopName}.`
                        : `They can work at ${shopName} again.`,
                      confirmLabel: member.active ? "Disable" : "Enable",
                      danger: member.active,
                    });
                    if (answer.ok) change.mutate({ member: member.id, active: !member.active });
                  }}
                >
                  {member.active ? "Disable" : "Enable"}
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {canChange && (
      <form
        className="grid gap-2 md:grid-cols-[1fr_1fr_8rem_auto] md:items-end"
        onSubmit={async (event) => {
          event.preventDefault();
          const answer = await confirm({
            title: `Add ${name} to ${shopName}?`,
            body: `${mobile} gets a text and signs in with their own number.`,
            confirmLabel: "Add staff",
          });
          if (!answer.ok) return;
          add.mutate(
            { mobile: mobile.trim(), name: name.trim(), role },
            {
              onSuccess: () => {
                setMobile("");
                setName("");
              },
            },
          );
        }}
      >
        <Field label="Staff mobile number">
          <Input required inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        </Field>
        <Field label="Staff name">
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Role">
          <Select value={role} onChange={(e) => setRole(e.target.value as "manager" | "staff")}>
            <option value="staff">Staff</option>
            <option value="manager">Manager</option>
          </Select>
        </Field>
        <Button type="submit" disabled={add.isPending}>
          Add staff
        </Button>
      </form>
      )}
      {add.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(add.error, "The staff member could not be added.")}
        </p>
      )}
    </div>
  );
}
