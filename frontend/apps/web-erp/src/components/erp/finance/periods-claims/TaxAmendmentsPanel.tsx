"use client";

import type { TaxAmendmentRecordDto } from "@japra/api-contract";
import { Plus } from "lucide-react";
import { TaxAmendmentCard } from "@/components/erp/finance/periods-claims/TaxAmendmentCard";
import { ErpLinkButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";

interface TaxAmendmentsPanelProps {
  records: TaxAmendmentRecordDto[];
  canCreate?: boolean;
}

export function TaxAmendmentsPanel({
  records,
  canCreate = false,
}: TaxAmendmentsPanelProps) {
  return (
    <div className="space-y-4">
      {canCreate ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
          <p className="text-xs text-muted">
            Draft a Tax Amendment (SPT Pembetulan) filing for tax periods requiring post-lock correction.
          </p>
          <ErpLinkButton href="/finance/periods/tax-amendments/create" size="sm">
            <Plus className="size-3.5" aria-hidden />
            <span>Create Tax Amendment</span>
          </ErpLinkButton>
        </div>
      ) : null}

      {records.length === 0 ? (
        <ErpStatusBox message="No Tax Amendments drafted in scope." />
      ) : (
        <div className="space-y-3">
          {records.map((record) => (
            <TaxAmendmentCard key={record.id} record={record} />
          ))}
        </div>
      )}
    </div>
  );
}
