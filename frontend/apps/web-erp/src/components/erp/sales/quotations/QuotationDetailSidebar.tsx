"use client";

import type { SalesQuotationDetailDto } from "@japra/api-contract";
import { ErpDocumentAuditCard } from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import { ErpDocumentSignaturesCard } from "@/components/erp/shared/documents/ErpDocumentSignaturesCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import {
  buildQuotationAuditEntries,
  getTotalQuotationLineQty,
  resolveQuotationStatusTone,
} from "./quotationDetailUtils";
import { resolveQuotationDisplayStatus } from "./quotationsWorkspaceUtils";

export function QuotationDetailSidebar({
  quotation,
  subtotal,
  discountTotal,
  taxAmount,
}: {
  quotation: SalesQuotationDetailDto;
  subtotal: number;
  discountTotal: number;
  taxAmount: number;
}) {
  const totalQty = getTotalQuotationLineQty(quotation);
  const creatorName = quotation.created_by_name?.trim() || "Sales Staff";
  const hasSignaturesOrDispatch = Boolean(
    quotation.creator_signature ||
      quotation.last_emailed_at ||
      quotation.last_whatsapp_sent_at,
  );

  const displayStatus = resolveQuotationDisplayStatus(quotation);
  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Quotation No.",
      value: quotation.quotation_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveQuotationStatusTone(displayStatus)}>
          {formatEnumLabel(displayStatus)}
        </ErpStatusBadge>
      ),
    },
    {
      label: "Created By",
      value: creatorName,
      avatar: {
        src: quotation.created_by_avatar_data_url,
        name: creatorName,
      },
    },
    ...(quotation.customer_payment_terms_days != null
      ? [
          {
            label: "Payment Terms",
            value:
              quotation.customer_payment_terms_days === 0
                ? "Cash / COD"
                : `NET ${quotation.customer_payment_terms_days}`,
            mono: true,
          },
        ]
      : []),
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Grand Total"
          total={quotation.total_amount}
          summaryText={`${quotation.lines.length} line ${quotation.lines.length === 1 ? "item" : "items"} · ${totalQty} total qty`}
          subtotal={subtotal}
          discount={discountTotal}
          tax={taxAmount}
          taxLabel="Tax (PPN)"
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildQuotationAuditEntries(quotation)}
        />
      </ErpDetailRailSection>

      {hasSignaturesOrDispatch ? (
        <ErpDetailRailSection>
          <ErpDocumentSignaturesCard
            variant="sheet"
            title="Signatures & Dispatch"
            creatorSignature={quotation.creator_signature}
            creatorSignedAt={quotation.creator_signed_at}
            lastEmailedAt={quotation.last_emailed_at}
            lastWhatsappSentAt={quotation.last_whatsapp_sent_at}
          />
        </ErpDetailRailSection>
      ) : null}
    </ErpDetailRail>
  );
}
