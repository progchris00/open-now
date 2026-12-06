"use client";

/** C8: Account → Senior/PWD IDs: see and delete saved IDs. */
import { useConfirm } from "@/components/ui/confirm";
import { useDeleteDiscountId, useDiscountIds } from "@/api/account";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function DiscountIdsCard() {
  const confirm = useConfirm();
  const ids = useDiscountIds();
  const remove = useDeleteDiscountId();
  if (!ids.data?.length) return null;
  return (
    <section aria-labelledby="ids-heading" className="grid gap-2">
      <h2 id="ids-heading" className="text-xl font-bold">
        Senior/PWD IDs
      </h2>
      <ul className="grid gap-2">
        {ids.data.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-2 rounded-control border border-line p-2">
            <span>
              {row.kind === "pwd" ? "PWD" : "Senior"} ID of {row.name_on_id}{" "}
              {row.status === "rejected" && <Badge tone="danger">Not accepted</Badge>}
            </span>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Delete the ID of ${row.name_on_id}`}
              onClick={async () => {
                const answer = await confirm({
                  title: "Delete this ID?",
                  body: "You'll need to upload it again to claim the discount.",
                  confirmLabel: "Delete",
                  danger: true,
                });
                if (answer.ok) remove.mutate(row.id);
              }}
            >
              Delete
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
