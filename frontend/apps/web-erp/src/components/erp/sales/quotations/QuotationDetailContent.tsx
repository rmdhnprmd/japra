"use client";

import type { SalesQuotationDetailDto, SalesQuotationStatus } from "@japra/api-contract";
import {
  AlertCircle,
  ArrowUpRight,
  CalendarClock,
  FileCheck2,
} from "lucide-react";
import Link from "next/link";
import {
  SalesDetailBranchField,
  SalesDetailCustomerIdentityHeader,
  SalesDetailCustomerPicField,
  SalesDetailNotesBlock,
} from "@/components/erp/sales/shared/SalesDetailBlocks";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import { ErpDocumentSignaturesCard } from "@/components/erp/shared/documents/ErpDocumentSignaturesCard";
import { ErpSplitFormSection } from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import {
  ErpStatusBadge,
  type ErpStatusBadgeTone,
} from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

export function resolveQuotationStatusTone(
  status: SalesQuotationStatus,
): ErpStatusBadgeTone {
  switch (status) {
    case "ACCEPTED":
    case "CONVERTED":
      return "mint";
    case "SENT":
      return "sky";
    case "REJECTED":
      return "danger";
    case "EXPIRED":
      return "warning";
    default:
      return "neutral";
  }
}

function getTotalLineQty(quotation: SalesQuotationDetailDto): number {
  return quotation.lines.reduce((sum, line) => sum + line.qty, 0);
}

function buildQuotationAuditEntries(
  quotation: SalesQuotationDetailDto,
): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: quotation.created_by_name ?? "Sales Staff",
      timestamp: quotation.created_at,
    },
    ...(quotation.sent_at
      ? [{ label: "Sent to Customer", actor: "Sales", timestamp: quotation.sent_at }]
      : []),
    ...(quotation.last_emailed_at
      ? [
          {
            label: "Last Emailed",
            actor: quotation.last_emailed_to ?? "Customer",
            timestamp: quotation.last_emailed_at,
          },
        ]
      : []),
    ...(quotation.last_whatsapp_sent_at
      ? [
          {
            label: "Last WhatsApp",
            actor: quotation.last_whatsapp_sent_to ?? "Customer",
            timestamp: quotation.last_whatsapp_sent_at,
          },
        ]
      : []),
  ];
}

export function QuotationDetailOverviewSection({
  quotation,
}: {
  quotation: SalesQuotationDetailDto;
}) {
  return (
    <section aria-label="Customer and quotation overview" className="py-7 first:pt-0">
      <SalesDetailCustomerIdentityHeader
        customerId={quotation.customer_id}
        customerName={quotation.customer_name}
        customerCode={quotation.customer_code}
        customerAvatarDataUrl={quotation.customer_avatar_data_url}
        customerLocationName={quotation.customer_location_name}
        documentNumber={quotation.quotation_number}
        documentNumberLabel="quotation number"
      />

      <ErpDetailFieldGrid className="mt-7">
        <SalesDetailCustomerPicField
          picName={quotation.customer_pic_name}
          email={quotation.customer_email}
          phone={quotation.customer_phone}
        />

        <ErpDetailField
          icon={CalendarClock}
          label="Valid Until"
          mono={Boolean(quotation.valid_until)}
          muted={!quotation.valid_until}
        >
          {quotation.valid_until ?? "No expiry date"}
        </ErpDetailField>

        <SalesDetailBranchField
          branchName={quotation.branch_name}
          branchCode={quotation.branch_code}
        />

        <ErpDetailField
          icon={FileCheck2}
          label="Converted Order"
          muted={!quotation.converted_sales_order_id}
        >
          {quotation.converted_sales_order_id ? (
            <Link
              href={`/sales/orders/${quotation.converted_sales_order_id}`}
              className="inline-flex items-center gap-1 font-medium text-accent transition hover:underline"
            >
              <span>View Sales Order</span>
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            "Not converted yet"
          )}
        </ErpDetailField>
      </ErpDetailFieldGrid>

      {quotation.rejection_reason ? (
        <div className="mt-6 border-t border-line pt-5">
          <ErpGovernanceNote
            icon={AlertCircle}
            tone="danger"
            title="Rejection Reason"
          >
            <p className="whitespace-pre-wrap text-ink">{quotation.rejection_reason}</p>
          </ErpGovernanceNote>
        </div>
      ) : null}
    </section>
  );
}

export function QuotationDetailLinesSection({
  quotation,
}: {
  quotation: SalesQuotationDetailDto;
}) {
  const totalQty = getTotalLineQty(quotation);

  return (
    <ErpSplitFormSection
      title="Quotation Line Items"
      description="Quoted products, quantities, discounts, tax rates, and line totals."
      actions={
        <span className="font-mono text-xs tabular-nums text-muted">
          {quotation.lines.length} {quotation.lines.length === 1 ? "item" : "items"} ·{" "}
          {totalQty} qty
        </span>
      }
    >
      <ErpTableShell
        head={
          <tr>
            <th className="px-4 py-2.5">Product</th>
            <th className="px-4 py-2.5 text-right">Qty</th>
            <th className="px-4 py-2.5 text-right">Unit Price</th>
            <th className="px-4 py-2.5 text-right">Discount</th>
            <th className="px-4 py-2.5 text-right">Tax</th>
            <th className="px-4 py-2.5 text-right">Line Total</th>
          </tr>
        }
      >
        {quotation.lines.map((line) => (
          <tr key={line.id} className="transition-colors hover:bg-surface-2/30">
            <td className="px-4 py-3">
              <div className="font-medium text-ink">
                {line.product_name ?? line.product_id}
              </div>
              {line.sku ? (
                <div className="mt-0.5 font-mono text-[11px] text-muted">
                  {line.sku}
                </div>
              ) : null}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-ink">
              {line.qty} {line.uom_name}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {formatIdr(line.unit_price)}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {line.discount_amount > 0 ? `−${formatIdr(line.discount_amount)}` : "—"}
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono tabular-nums text-muted">
              {Math.round(line.tax_rate * 100)}%
            </td>
            <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold tabular-nums text-ink">
              {formatIdr(line.line_total)}
            </td>
          </tr>
        ))}
      </ErpTableShell>

      <SalesDetailNotesBlock title="Quotation Notes" notes={quotation.notes} />
    </ErpSplitFormSection>
  );
}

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
  const totalQty = getTotalLineQty(quotation);
  const creatorName = quotation.created_by_name?.trim() || "Sales Staff";
  const hasSignaturesOrDispatch = Boolean(
    quotation.creator_signature ||
      quotation.last_emailed_at ||
      quotation.last_whatsapp_sent_at,
  );

  const specRows: ErpDetailSpecRow[] = [
    {
      label: "Quotation No.",
      value: quotation.quotation_number,
      mono: true,
    },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolveQuotationStatusTone(quotation.status)}>
          {formatEnumLabel(quotation.status)}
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
