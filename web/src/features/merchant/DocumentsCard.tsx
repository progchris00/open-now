"use client";

/**
 * M6: the shop's documents. Each is reviewed by an admin; a rejected one
 * shows why. Shown while waiting for approval and on the Profile page.
 */
import { useState } from "react";

import { errorMessage } from "@/api/client";
import {
  type DocumentKind,
  merchantDocumentUrl,
  useShopDocuments,
  useUploadDocument,
} from "@/api/merchant";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DocumentViewer } from "@/components/ui/document-viewer";
import { Field, Input, Select } from "@/components/ui/field";
import { DateInput } from "@/components/ui/date-input";

export const KIND_LABEL: Record<DocumentKind, string> = {
  owner_id: "Owner's government ID",
  business_permit: "Business permit",
  dti: "DTI registration",
  barangay_clearance: "Barangay clearance",
};

const TONE = { pending: "warning", approved: "good", rejected: "danger" } as const;
const STATUS = { pending: "Waiting for review", approved: "Approved", rejected: "Rejected" };

export function DocumentsCard() {
  const docs = useShopDocuments();
  const upload = useUploadDocument();
  const [kind, setKind] = useState<DocumentKind>("business_permit");
  const [expires, setExpires] = useState("");

  return (
    <Card id="documents" className="grid gap-3">
      <h2 className="text-xl font-bold">Documents</h2>
      <p className="text-sm text-muted">
        We need your government ID and one business document (business permit, DTI, or barangay
        clearance). Only Openow admins can see them.
      </p>
      <ul className="grid gap-3">
        {docs.data?.map((doc) => (
          <li key={doc.id} className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3">
            <DocumentViewer
              documents={[{ src: merchantDocumentUrl(doc.id), label: KIND_LABEL[doc.kind] }]}
            />
            <div className="grid gap-1">
              <span className="font-bold">{KIND_LABEL[doc.kind]}</span>
              <Badge tone={TONE[doc.status ?? "pending"]}>{STATUS[doc.status ?? "pending"]}</Badge>
              {doc.status === "rejected" && doc.reason && (
                <span className="text-sm text-danger">Why: {doc.reason}</span>
              )}
              {doc.expires_on && <span className="text-sm text-muted">Expires {doc.expires_on}</span>}
            </div>
          </li>
        ))}
      </ul>
      <div className="grid gap-2 md:grid-cols-3">
        <Field label="Document">
          <Select value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)}>
            {Object.entries(KIND_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Expires on" hint="If the document has an expiry date.">
          <DateInput value={expires} onChange={setExpires} />
        </Field>
        <Field label="Photo of the document">
          <Input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            disabled={upload.isPending}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) upload.mutate({ kind, file, expiresOn: expires || undefined });
              event.target.value = "";
            }}
          />
        </Field>
      </div>
      {upload.isPending && <p role="status">Uploading…</p>}
      {upload.isError && (
        <p role="alert" className="text-danger">
          {errorMessage(upload.error, "The document could not be uploaded. Try again.")}
        </p>
      )}
    </Card>
  );
}
