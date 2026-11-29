"use client";

import type { TaxAmendmentRecordDto } from "@japra/api-contract";
import { useState } from "react";
import { ErpButton, ErpInput } from "@/components/erp/shared/ErpFormPrimitives";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ErpStatusBadge";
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
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5 text-xs">
      <div className="space-y-1.5">
        <p className="font-mono font-semibold text-accent">
          {formatEnumLabel(record.tax_type)} · Period {record.original_period_ym}
        </p>
        <p className="text-muted">
          DPP {formatIdr(record.dpp_amount)} · Tax {formatIdr(record.tax_amount)}{" "}
          {record.bpe_number ? `· BPE: ${record.bpe_number}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ErpStatusBadge
          tone={TAX_AMENDMENT_TONES[record.status] ?? "surface"}
          mono={false}
        >
          {formatEnumLabel(record.status)}
        </ErpStatusBadge>
        <a
          href={`/api/finance/tax-amendments/${record.id}/export`}
          className="rounded-xl border border-line-strong px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:bg-surface-2"
        >
          Export CSV
        </a>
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
    </div>
  );
}
