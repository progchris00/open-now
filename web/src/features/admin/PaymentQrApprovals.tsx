"use client";

/** P1: approve a shop's payment QR only if the account name matches the
 * owner or the business. Until then the old approved QR stays live. */
import { adminPaymentQrUrl, usePendingPaymentQrs, useReviewPaymentQr } from "@/api/admin";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { DocumentViewer } from "@/components/ui/document-viewer";

export function PaymentQrApprovals() {
  const qrs = usePendingPaymentQrs();
  const review = useReviewPaymentQr();
  const confirm = useConfirm();
  if (!qrs.data?.length) return null;
  return (
    <section aria-label={`Payment QRs (${qrs.data.length})`} className="grid gap-3">
      <h2 className="font-bold">Payment QRs ({qrs.data.length})</h2>
      {qrs.data.map((qr) => (
        <article
          key={qr.id}
          className="grid gap-2 rounded-card border border-line bg-surface p-4 md:grid-cols-[10rem_minmax(0,1fr)]"
        >
          <DocumentViewer documents={[{ src: adminPaymentQrUrl(qr.id), label: `QR of ${qr.shop_name}` }]} />
          <div className="grid gap-1">
            <h3 className="font-bold">{qr.shop_name}</h3>
            <p className="text-sm">
              {qr.provider.toUpperCase()} · {qr.account_name}
              {qr.number_last4 ? ` · ending ${qr.number_last4}` : ""}
            </p>
            <p className="text-sm text-muted">Owner: {qr.owner_name || "not set"}</p>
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
          </div>
        </article>
      ))}
    </section>
  );
}
