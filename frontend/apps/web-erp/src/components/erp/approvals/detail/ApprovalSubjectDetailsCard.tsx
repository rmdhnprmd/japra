import type { ApprovalSubjectDetailsDto } from "@japra/api-contract";
import { BookOpen, FileText, ShoppingCart } from "lucide-react";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";
import { SubjectCardShell, SubjectLinesTable } from "./ApprovalSubjectLayout";
import {
  ApSettlementSubjectDetails,
  mapProductLines,
  PoSubjectDetails,
  SubjectMetaGrid,
  SupplierBankChangeSubjectDetails,
  SupplierBillSubjectDetails,
} from "./ApprovalSubjectVariants";

interface ApprovalSubjectDetailsCardProps {
  details: ApprovalSubjectDetailsDto | null | undefined;
}

function SalesOrderSubjectDetails({
  details,
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "SALES_ORDER" }>;
}) {
  return (
    <SubjectCardShell
      icon={ShoppingCart}
      title={`${details.customer_code ? `${details.customer_code} — ` : ""}${details.customer_name ?? details.so_number}`}
      headerRight={<ErpStatusBadge tone="surface" mono shape="rounded">{details.payment_terms_type}</ErpStatusBadge>}
    >
      <SubjectMetaGrid
        items={[
          { label: "SO Number", value: details.so_number },
          { label: "Order Total", value: formatIdr(details.total_amount) },
          { label: "Order Discount", value: formatIdr(details.discount_amount) },
          { label: "Special Discount", value: details.has_special_discount ? "Flagged" : "Standard", mono: false },
        ]}
      />
      {details.notes ? <p className="mt-1.5 text-[11px] text-muted">Notes: {details.notes}</p> : null}
      <SubjectLinesTable firstColumnLabel="SKU / Item" rows={mapProductLines(details.lines)} />
    </SubjectCardShell>
  );
}

function ManualJournalSubjectDetails({
  details,
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "MANUAL_JOURNAL" }>;
}) {
  return (
    <SubjectCardShell
      icon={BookOpen}
      title={`Manual Journal · ${details.journal_reference}`}
      headerRight={
        details.posting_date ? (
          <span className="font-mono text-[10.5px] text-muted">Posting: {details.posting_date}</span>
        ) : null
      }
    >
      {details.description ? <p className="mt-1.5 text-[11px] text-muted">{details.description}</p> : null}
      <SubjectMetaGrid
        items={[
          { label: "Total Debit", value: formatIdr(details.total_debit) },
          { label: "Total Credit", value: formatIdr(details.total_credit) },
        ]}
      />
      <ErpTableShell
        className="mt-2.5 rounded-lg"
        minWidthClassName="text-[11px]"
        head={
          <tr className="bg-surface-2 text-[10px]">
            <th className="px-2.5 py-1.5">Account (COA)</th>
            <th className="px-2.5 py-1.5 text-right">Debit</th>
            <th className="px-2.5 py-1.5 text-right">Credit</th>
          </tr>
        }
      >
        {details.lines.map((line, idx) => (
          <tr key={`${line.coa_code}-${idx}`}>
            <td className="px-2.5 py-1.5 text-ink">
              <span className="font-mono text-accent">{line.coa_code}</span>
              {line.coa_name ? ` — ${line.coa_name}` : ""}
              {line.memo ? <p className="text-[10px] text-muted">{line.memo}</p> : null}
            </td>
            <td className="px-2.5 py-1.5 text-right font-mono text-ink">
              {line.debit > 0 ? formatIdr(line.debit) : "—"}
            </td>
            <td className="px-2.5 py-1.5 text-right font-mono text-ink">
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
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "GENERIC" }>;
}) {
  return (
    <SubjectCardShell
      icon={FileText}
      title="Submission Metadata"
      headerRight={
        <ErpStatusBadge tone="surface" mono shape="rounded">
          {details.subject_type}
        </ErpStatusBadge>
      }
    >
      <SubjectMetaGrid
        items={[
          { label: "Reference", value: details.subject_reference ?? "—" },
          { label: "Submitted Amount", value: formatIdr(details.amount) },
          ...details.payload_highlights.map((item) => ({ label: item.label, value: item.value })),
        ]}
      />
      {details.subject_summary ? (
        <p className="mt-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] text-ink">
          {details.subject_summary}
        </p>
      ) : null}
      <p className="mt-1.5 text-[10.5px] text-muted">
        Unlinked submission without external document lines; verify reference, summary, and audit timeline before deciding.
      </p>
    </SubjectCardShell>
  );
}

export function ApprovalSubjectDetailsCard({ details }: ApprovalSubjectDetailsCardProps) {
  if (!details) return null;
  if (details.kind === "SUPPLIER_BANK_CHANGE") {
    return <SupplierBankChangeSubjectDetails details={details} />;
  }
  if (details.kind === "PO") {
    return <PoSubjectDetails details={details} />;
  }
  if (details.kind === "SUPPLIER_BILL") {
    return <SupplierBillSubjectDetails details={details} />;
  }
  if (details.kind === "AP_SETTLEMENT") {
    return <ApSettlementSubjectDetails details={details} />;
  }
  if (details.kind === "SALES_ORDER") {
    return <SalesOrderSubjectDetails details={details} />;
  }
  if (details.kind === "MANUAL_JOURNAL") {
    return <ManualJournalSubjectDetails details={details} />;
  }
  return <GenericSubmissionSubjectDetails details={details} />;
}
