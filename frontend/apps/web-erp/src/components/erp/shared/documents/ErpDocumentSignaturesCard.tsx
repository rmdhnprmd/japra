"use client";

import { PenLine } from "lucide-react";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatDateTimeId } from "@/lib/workspace/formatters";

interface ErpDocumentSignaturesCardProps {
  title?: string;
  creatorSignature?: string | null;
  creatorSignedAt?: string | null;
  showApprover?: boolean;
  approverSignature?: string | null;
  approvedAt?: string | null;
  lastEmailedAt?: string | null;
  lastWhatsappSentAt?: string | null;
  variant?: "card" | "sheet";
}

function SignatureThumbnail({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="mt-1.5 flex h-16 items-center justify-center rounded-lg border border-line bg-white p-1.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="max-h-12 max-w-full object-contain" />
    </div>
  );
}

/**
 * Reusable detail sidebar card summarizing Creator / Approver digital signatures and dispatch timestamps.
 */
export function ErpDocumentSignaturesCard({
  title,
  creatorSignature,
  creatorSignedAt,
  showApprover = false,
  approverSignature,
  approvedAt,
  lastEmailedAt,
  lastWhatsappSentAt,
  variant = "card",
}: ErpDocumentSignaturesCardProps) {
  const hasDispatch = Boolean(lastEmailedAt || lastWhatsappSentAt);
  const hasContent = Boolean(creatorSignature || approverSignature || hasDispatch);

  if (!hasContent) return null;

  const resolvedTitle = title ?? (hasDispatch ? "Signatures & Dispatch" : "Signatures");

  const body = (
    <dl className={variant === "sheet" ? "mt-3.5 space-y-2.5 text-xs" : "mt-3 space-y-2.5 text-xs"}>
      <div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted">Creator Signature</dt>
          <dd className="font-medium text-ink">{creatorSignature ? "Signed" : "Not signed"}</dd>
        </div>
        {creatorSignature ? (
          <SignatureThumbnail src={creatorSignature} alt="Creator digital signature" />
        ) : null}
      </div>

      {creatorSignedAt ? (
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted">Creator Signed At</dt>
          <dd className="font-mono text-[11px] tabular-nums text-ink">
            {formatDateTimeId(creatorSignedAt)}
          </dd>
        </div>
      ) : null}

      {showApprover || approverSignature !== undefined ? (
        <div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-muted">Approver Signature</dt>
            <dd className="font-medium text-ink">{approverSignature ? "Signed" : "Pending"}</dd>
          </div>
          {approverSignature ? (
            <SignatureThumbnail src={approverSignature} alt="Approver digital signature" />
          ) : null}
        </div>
      ) : null}

      {approvedAt ? (
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted">Approved At</dt>
          <dd className="font-mono text-[11px] tabular-nums text-ink">
            {formatDateTimeId(approvedAt)}
          </dd>
        </div>
      ) : null}

      {lastEmailedAt ? (
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted">Last Emailed</dt>
          <dd className="font-mono text-[11px] tabular-nums text-ink">
            {formatDateTimeId(lastEmailedAt)}
          </dd>
        </div>
      ) : null}

      {lastWhatsappSentAt ? (
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted">Last WhatsApp</dt>
          <dd className="font-mono text-[11px] tabular-nums text-ink">
            {formatDateTimeId(lastWhatsappSentAt)}
          </dd>
        </div>
      ) : null}
    </dl>
  );

  if (variant === "sheet") {
    return (
      <div>
        <h3 className="text-[13px] font-semibold tracking-tight text-ink">
          {resolvedTitle}
        </h3>
        {body}
      </div>
    );
  }

  return (
    <ErpFormSectionCard icon={PenLine} title={resolvedTitle}>
      {body}
    </ErpFormSectionCard>
  );
}
