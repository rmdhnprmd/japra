import type { ApprovalSubjectDetailsDto } from "@japra/api-contract";
import { BookOpen, FileText, ShoppingCart } from "lucide-react";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { cn } from "@/lib/utils";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  type ApprovalDetailVariant,
  SubjectCardShell,
  SubjectLinesTable,
} from "./ApprovalSubjectLayout";
import {
  ApSettlementSubjectDetails,
  ArVerificationSubjectDetails,
  CustomerRefundSubjectDetails,
  mapProductLines,
  PoSubjectDetails,
  SubjectMetaGrid,
  SupplierBankChangeSubjectDetails,
  SupplierBillSubjectDetails,
} from "./ApprovalSubjectVariants";

interface ApprovalSubjectDetailsCardProps {
  details: ApprovalSubjectDetailsDto | null | undefined;
  variant?: ApprovalDetailVariant;
}

function SalesOrderSubjectDetails({
  details,
  variant = "card",
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "SALES_ORDER" }>;
  variant?: ApprovalDetailVariant;
}) {
  return (
    <SubjectCardShell
      variant={variant}
      icon={ShoppingCart}
      title={details.customer_name ?? details.so_number}
      headerRight={
        <ErpStatusBadge tone="surface" mono shape="rounded">
          {details.payment_terms_type}
        </ErpStatusBadge>
      }
    >
      <SubjectMetaGrid
        variant={variant}
        items={[
          { label: "SO Number", value: details.so_number },
          { label: "Order Total", value: formatIdr(details.total_amount) },
          { label: "Order Discount", value: formatIdr(details.discount_amount) },
          {
            label: "Special Discount",
            value: details.has_special_discount ? "Flagged" : "Standard",
            mono: false,
          },
        ]}
      />
      {details.notes ? (
        <p className="mt-2 text-xs text-muted">Notes: {details.notes}</p>
      ) : null}
      <SubjectLinesTable
        variant={variant}
        firstColumnLabel="SKU / Item"
        rows={mapProductLines(details.lines)}
      />
    </SubjectCardShell>
  );
}

function ManualJournalSubjectDetails({
  details,
  variant = "card",
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "MANUAL_JOURNAL" }>;
  variant?: ApprovalDetailVariant;
}) {
  const isSheet = variant === "sheet";
  return (
    <SubjectCardShell
      variant={variant}
      icon={BookOpen}
      title={`Manual Journal · ${details.journal_reference}`}
      headerRight={
        details.posting_date ? (
          <span className="font-mono text-[11px] tabular-nums text-muted">
            Posting: {details.posting_date}
          </span>
        ) : null
      }
    >
      {details.description ? (
        <p className="mb-2.5 text-xs text-muted">{details.description}</p>
      ) : null}
      <SubjectMetaGrid
        variant={variant}
        items={[
          { label: "Total Debit", value: formatIdr(details.total_debit) },
          { label: "Total Credit", value: formatIdr(details.total_credit) },
        ]}
      />
      <ErpTableShell
        className={cn("mt-3", isSheet ? "rounded-xl" : "mt-2.5 rounded-lg")}
        minWidthClassName={isSheet ? "text-xs" : "text-[11px]"}
        head={
          <tr className={cn("bg-surface-2", isSheet ? "text-[10.5px]" : "text-[10px]")}>
            <th className={isSheet ? "px-3 py-2" : "px-2.5 py-1.5"}>Account (COA)</th>
            <th className={cn("text-right", isSheet ? "px-3 py-2" : "px-2.5 py-1.5")}>Debit</th>
            <th className={cn("text-right", isSheet ? "px-3 py-2" : "px-2.5 py-1.5")}>Credit</th>
          </tr>
        }
      >
        {details.lines.map((line, idx) => (
          <tr key={`${line.coa_code}-${idx}`}>
            <td className={cn("text-ink", isSheet ? "px-3 py-2" : "px-2.5 py-1.5")}>
              <span className="font-mono text-accent">{line.coa_code}</span>
              {line.coa_name ? ` — ${line.coa_name}` : ""}
              {line.memo ? <p className="text-[10.5px] text-muted">{line.memo}</p> : null}
            </td>
            <td
              className={cn(
                "text-right font-mono tabular-nums text-ink",
                isSheet ? "px-3 py-2" : "px-2.5 py-1.5",
              )}
            >
              {line.debit > 0 ? formatIdr(line.debit) : "—"}
            </td>
            <td
              className={cn(
                "text-right font-mono tabular-nums text-ink",
                isSheet ? "px-3 py-2" : "px-2.5 py-1.5",
              )}
            >
              {line.credit > 0 ? formatIdr(line.credit) : "—"}
            </td>
          </tr>
        ))}
      </ErpTableShell>
    </SubjectCardShell>
  );
}

function GenericSubmissionSubjectDetails({
  details,
  variant = "card",
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "GENERIC" }>;
  variant?: ApprovalDetailVariant;
}) {
  return (
    <SubjectCardShell
      variant={variant}
      icon={FileText}
      title="Submission Metadata"
      headerRight={
        <ErpStatusBadge tone="surface" mono shape="rounded">
          {details.subject_type}
        </ErpStatusBadge>
      }
    >
      <SubjectMetaGrid
        variant={variant}
        items={[
          { label: "Reference", value: details.subject_reference ?? "—" },
          { label: "Submitted Amount", value: formatIdr(details.amount) },
          ...details.payload_highlights.map((item) => ({ label: item.label, value: item.value })),
        ]}
      />
      {details.subject_summary ? (
        <p
          className={cn(
            "mt-2.5 text-xs text-ink",
            variant === "sheet"
              ? "border-l border-line-strong pl-3 leading-relaxed text-muted"
              : "rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px]",
          )}
        >
          {details.subject_summary}
        </p>
      ) : null}
      <p className="mt-2 text-[11px] text-muted">
        Unlinked submission without external document lines; verify reference, summary, and audit timeline before deciding.
      </p>
    </SubjectCardShell>
  );
}

export function ApprovalSubjectDetailsCard({
  details,
  variant = "card",
}: ApprovalSubjectDetailsCardProps) {
  if (!details) return null;
  if (details.kind === "SUPPLIER_BANK_CHANGE") {
    return <SupplierBankChangeSubjectDetails details={details} variant={variant} />;
  }
  if (details.kind === "PO") {
    return <PoSubjectDetails details={details} variant={variant} />;
  }
  if (details.kind === "SUPPLIER_BILL") {
    return <SupplierBillSubjectDetails details={details} variant={variant} />;
  }
  if (details.kind === "AP_SETTLEMENT") {
    return <ApSettlementSubjectDetails details={details} variant={variant} />;
  }
  if (details.kind === "AR_VERIFICATION") {
    return <ArVerificationSubjectDetails details={details} variant={variant} />;
  }
  if (details.kind === "CUSTOMER_REFUND") {
    return <CustomerRefundSubjectDetails details={details} variant={variant} />;
  }
  if (details.kind === "SALES_ORDER") {
    return <SalesOrderSubjectDetails details={details} variant={variant} />;
  }
  if (details.kind === "MANUAL_JOURNAL") {
    return <ManualJournalSubjectDetails details={details} variant={variant} />;
  }
  return <GenericSubmissionSubjectDetails details={details} variant={variant} />;
}
