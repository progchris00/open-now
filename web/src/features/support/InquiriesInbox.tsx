"use client";

/** The merchant's inquiries (S2-18.2): reply by call or SMS. */
import { useMerchantInquiries } from "@/api/support";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/states";

export function InquiriesInbox() {
  const inquiries = useMerchantInquiries();
  if (inquiries.isPending) return <LoadingState />;
  if (inquiries.isError) return <ErrorState message="Inquiries could not be loaded." />;
  return (
    <section aria-labelledby="inquiries-heading" className="grid gap-3">
      <h2 id="inquiries-heading" className="text-xl font-bold">
        Inquiries
      </h2>
      {inquiries.data.length === 0 && <EmptyState title="No inquiries yet." />}
      {inquiries.data.map((item) => (
        <Card key={item.id} className="grid gap-1 p-4">
          <p>{item.message}</p>
          <p className="text-sm text-muted">
            {item.name} ·{" "}
            <a className="font-bold text-brand underline" href={`tel:${item.mobile}`}>
              Call {item.name}
            </a>{" "}
            ·{" "}
            <a className="underline" href={`sms:${item.mobile}`}>
              Text
            </a>
          </p>
        </Card>
      ))}
    </section>
  );
}
