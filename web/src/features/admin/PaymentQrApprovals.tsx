"use client";

/** P1: approve a shop's payment QR only if the account name matches the
 * owner or the business. Until then the old approved QR stays live. */
import { QrCode } from "lucide-react";

import { adminPaymentQrUrl, usePendingPaymentQrs, useReviewPaymentQr } from "@/api/admin";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { useCanChange } from "@/admin/shell/useRole";

export function PaymentQrApprovals() {
  const qrs = usePendingPaymentQrs();
  const review = useReviewPaymentQr();
  const confirm = useConfirm();
  // UI32-1: only Full admins approve payment QRs.
  const canChange = useCanChange();
  if (!qrs.data?.length) return null;
  return (
    <section aria-label={`Payment QRs (${qrs.data.length})`} className="grid gap-3">
      <h2 className="flex items-center gap-2 text-heading">
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-control bg-brand-soft text-brand-strong">
          <QrCode className="size-4" />
        </span>
        Payment QRs <span className="text-muted tabular-nums">({qrs.data.length})</span>
      </h2>
      {qrs.data.map((qr) => (
        <article
          key={qr.id}
          className="grid gap-4 rounded-card border border-line bg-surface p-4 md:grid-cols-[9rem_minmax(0,1fr)] xl:p-5"
        >
          <DocumentViewer documents={[{ src: adminPaymentQrUrl(qr.id), label: `QR of ${qr.shop_name}` }]} />
          <div className="grid gap-1">
            <h3 className="text-heading">{qr.shop_name}</h3>
            <p className="text-sm">
              {qr.provider.toUpperCase()} · {qr.account_name}
              {qr.number_last4 ? ` · ending ${qr.number_last4}` : ""}
            </p>
            <p className="text-sm text-muted">Owner: {qr.owner_name || "not set"}</p>
            {canChange && (
            <div className="flex gap-2">
              <Button size="sm" disabled={review.isPending} onClick={() => review.mutate({ id: qr.id, approve: true })}>
                Approve
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={review.isPending}
                onClick={async () => {
                  const answer = await confirm({
                    title: "Reject this QR?",
                    body: "Say why, for the owner.",
                    confirmLabel: "Reject",
                    reasons: ["Name doesn't match the owner", "QR unreadable", "Other"],
                  });
                  if (answer.ok && answer.reason)
                    review.mutate({ id: qr.id, approve: false, reason: answer.reason });
                }}
              >
                Reject
              </Button>
            </div>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}
