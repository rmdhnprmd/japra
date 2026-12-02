"use client";

import type { TaxAmendmentRecordDto } from "@japra/api-contract";
import { useState } from "react";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import {
  ErpButton,
  ErpExternalLinkButton,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

const TAX_AMENDMENT_TONES: Record<string, ErpStatusBadgeTone> = {
  AMENDMENT_FILED: "mint",
  DRAFT: "warning",
};

interface TaxAmendmentCardProps {
  record: TaxAmendmentRecordDto;
  submitting: boolean;
  onFile: (recordId: string, bpeNumber: string) => Promise<void>;
}

export function TaxAmendmentCard({
  record,
  submitting,
  onFile,
}: TaxAmendmentCardProps) {
  const [bpeNumber, setBpeNumber] = useState("");

  return (
    <ErpDocumentCard
      className="text-xs"
      documentNumber={`${formatEnumLabel(record.tax_type)} · Period ${record.original_period_ym}`}
      meta={
        <>
          DPP {formatIdr(record.dpp_amount)} · Tax {formatIdr(record.tax_amount)}
          {record.bpe_number ? ` · BPE: ${record.bpe_number}` : ""}
        </>
      }
      headerRight={
        <div className="flex flex-wrap items-center gap-2">
          <ErpStatusBadge
            tone={TAX_AMENDMENT_TONES[record.status] ?? "surface"}
            mono={false}
          >
            {formatEnumLabel(record.status)}
          </ErpStatusBadge>
          <ErpExternalLinkButton
            href={`/api/finance/tax-amendments/${record.id}/export`}
            variant="secondary"
            size="xs"
            rounded="xl"
            className="py-1"
          >
            Export CSV
          </ErpExternalLinkButton>
          {record.status !== "AMENDMENT_FILED" ? (
            <div className="flex items-center gap-1.5">
              <ErpInput
                noMargin
                mono
                sizeVariant="compact"
                aria-label="BPE Receipt Number"
                value={bpeNumber}
                onChange={(e) => setBpeNumber(e.target.value)}
                placeholder="BPE Receipt No."
                className="w-32"
              />
              <ErpButton
                variant="cta"
                size="sm"
                disabled={submitting || !bpeNumber.trim()}
                onClick={() => onFile(record.id, bpeNumber.trim())}
                className="px-2.5 py-1 text-[11px]"
              >
                Mark Filed
              </ErpButton>
            </div>
          ) : null}
        </div>
      }
    />
  );
}
