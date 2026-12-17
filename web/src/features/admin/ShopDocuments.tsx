"use client";

/** M6: an admin reviews each shop document; rejecting needs a reason. */
import {
  adminDocumentUrl,
  type AdminShop,
  useAdminShopDocuments,
  useDecideShopName,
  useReviewDocument,
} from "@/api/admin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { useCanChange } from "@/admin/shell/useRole";

const LABEL = {
  owner_id: "Owner's government ID",
  business_permit: "Business permit",
  dti: "DTI registration",
  barangay_clearance: "Barangay clearance",
} as const;

const TONE = { pending: "warning", approved: "good", rejected: "danger" } as const;

const REASONS = [
  "Blurry or unreadable",
  "Expired",
  "Name doesn't match the shop or owner",
  "Not a valid document",
];

export function ShopDocuments({ shop }: { shop: AdminShop }) {
  const docs = useAdminShopDocuments(shop.id);
  const review = useReviewDocument(shop.id);
  const name = useDecideShopName();
  const confirm = useConfirm();
  // UI32-1: only Full admins decide on names and documents.
  const canChange = useCanChange();

  return (
    <div className="grid gap-2">
      {shop.pending_name && (
        <div className="flex flex-wrap items-center gap-2 rounded-control bg-warning-soft p-2 text-warning">
          <span>
            Wants to rename to <strong>{shop.pending_name}</strong>
          </span>
          {canChange && (
          <>
          <Button size="sm" onClick={() => name.mutate({ id: shop.id, approve: true })}>
            Allow name
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => name.mutate({ id: shop.id, approve: false })}
          >
            Keep old name
          </Button>
          </>
          )}
        </div>
      )}
      {docs.data?.length === 0 && <p className="text-sm text-muted">No documents yet.</p>}
      <ul className="grid gap-2">
        {docs.data?.map((doc) => (
          <li
            key={doc.id}
            aria-label={LABEL[doc.kind]}
            className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3"
          >
            <DocumentViewer
              documents={[{ src: adminDocumentUrl(doc.id), label: `${LABEL[doc.kind]} of ${shop.name}` }]}
            />
            <div className="grid gap-1">
              <span className="font-bold">{LABEL[doc.kind]}</span>
              <Badge tone={TONE[doc.status ?? "pending"]}>{doc.status}</Badge>
              {doc.reason && <span className="text-sm text-danger">{doc.reason}</span>}
              {doc.status !== "approved" && canChange && (
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => review.mutate({ id: doc.id, approve: true })}>
                    Approve document
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const answer = await confirm({
                        title: `Reject the ${LABEL[doc.kind].toLowerCase()}?`,
                        body: "The shop sees the reason and can upload a new one.",
                        confirmLabel: "Reject",
                        danger: true,
                        reasons: REASONS,
                      });
                      if (answer.ok) {
                        review.mutate({ id: doc.id, approve: false, reason: answer.reason });
                      }
                    }}
                  >
                    Reject
                  </Button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
