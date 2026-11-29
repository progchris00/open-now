"use client";

/** A7 Complaints and blocks (S4-12.2). Desktop: complaints beside the blocks. */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import {
  type Complaint,
  useAdminComplaints,
  useBlockNumber,
  useBlocks,
  useResolveComplaint,
  useUnblock,
} from "@/api/support";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

function ComplaintCard({ complaint }: { complaint: Complaint }) {
  const resolve = useResolveComplaint();
  const [resolution, setResolution] = useState("");
  return (
    <article className="grid gap-2 rounded-card border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold">
          Order #{complaint.order} · {complaint.type}
        </h3>
        <Badge tone={complaint.status === "open" ? "warning" : "good"}>{complaint.status}</Badge>
      </div>
      <p>{complaint.details}</p>
      {complaint.status === "open" ? (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            resolve.mutate({ id: complaint.id, resolution: resolution.trim() });
          }}
        >
          <Field label="Resolution" className="flex-1">
            <Input required value={resolution} onChange={(e) => setResolution(e.target.value)} />
          </Field>
          <Button type="submit" size="sm" disabled={resolve.isPending}>
            Resolve
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted">{complaint.resolution}</p>
      )}
    </article>
  );
}

function Blocks() {
  const blocks = useBlocks();
  const blockNumber = useBlockNumber();
  const unblock = useUnblock();
  const [mobile, setMobile] = useState("");
  const [reason, setReason] = useState("");
  return (
    <Card className="grid gap-3">
      <h2 className="text-xl font-bold">Blocked numbers</h2>
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          blockNumber.mutate({ mobile: mobile.trim(), reason: reason.trim() });
        }}
      >
        <Field label="Number to block">
          <Input required inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        </Field>
        <Field label="Why">
          <Input required value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {blockNumber.isError && (
          <p role="alert" className="text-danger">
            {errorMessage(blockNumber.error, "The number could not be blocked.")}
          </p>
        )}
        <Button type="submit" variant="danger" disabled={blockNumber.isPending}>
          Block
        </Button>
      </form>
      <ul className="grid gap-2">
        {blocks.data?.map((entry) => (
          <li key={entry.id} className="flex items-center justify-between gap-2 text-sm">
            <span>
              {entry.mobile} · {entry.reason}
            </span>
            {entry.active ? (
              <Button size="sm" variant="secondary" onClick={() => unblock.mutate(entry.id)}>
                Unblock
              </Button>
            ) : (
              <span className="text-muted">Unblocked</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function ComplaintsScreen() {
  const complaints = useAdminComplaints();
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
      <section aria-labelledby="complaints-heading" className="grid gap-3">
        <h1 id="complaints-heading" className="text-2xl font-bold">
          Complaints
        </h1>
        {complaints.isPending && <LoadingState />}
        {complaints.isError && <ErrorState message="Complaints could not be loaded." />}
        {complaints.data?.length === 0 && <EmptyState title="No complaints." />}
        {complaints.data?.map((complaint) => (
          <ComplaintCard key={complaint.id} complaint={complaint} />
        ))}
      </section>
      <Blocks />
    </div>
  );
}
