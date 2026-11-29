import type { ApprovalBankSnapshotDto, ApprovalSubjectDetailsDto } from "@japra/api-contract";
import { ArrowRight, Building2, FileSpreadsheet, Landmark } from "lucide-react";
import { ErpStatusBadge } from "@/components/erp/shared/ErpStatusBadge";
import { formatIdr, formatSodPathLabel } from "@/lib/workspace/formatters";
import { SubjectCardShell, SubjectLinesTable } from "./ApprovalSubjectLayout";

function formatBankSnapshot(bank: ApprovalBankSnapshotDto | null): string {
  if (!bank || (!bank.bank_code && !bank.bank_account_number && !bank.bank_account_holder)) {
    return "Not set";
  }
  const code = bank.bank_code ? `${bank.bank_code} · ` : "";
  const num = bank.bank_account_number ?? "—";
  const holder = bank.bank_account_holder ? ` (${bank.bank_account_holder})` : "";
  return `${code}${num}${holder}`;
}

export function SupplierBankChangeSubjectDetails({
  details,
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "SUPPLIER_BANK_CHANGE" }>;
}) {
  return (
    <SubjectCardShell
      icon={Landmark}
      title={
        <>
          Bank Account Verification · {details.supplier_code ?? "Supplier"}{" "}
          {details.supplier_name ? `(${details.supplier_name})` : ""}
        </>
      }
    >
      <div className="mt-2.5 grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <div className="rounded-lg border border-line bg-surface p-2.5">
          <p className="text-[10px] uppercase tracking-wider text-muted">Current Account</p>
          <p className="mt-0.5 font-mono text-[11px] text-ink">
            {formatBankSnapshot(details.previous_bank)}
          </p>
        </div>
        <ArrowRight className="hidden size-3.5 text-muted sm:block" aria-hidden />
        <div className="rounded-lg border border-accent/40 bg-accent/5 p-2.5">
          <p className="text-[10px] uppercase tracking-wider text-accent">Proposed Account</p>
          <p className="mt-0.5 font-mono text-[11px] font-semibold text-ink">
            {formatBankSnapshot(details.proposed_bank)}
          </p>
        </div>
      </div>
    </SubjectCardShell>
  );
}

export function PoSubjectDetails({
  details,
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "PO" }>;
}) {
  return (
    <SubjectCardShell
      icon={Building2}
      title={
        <>
          {details.supplier_code ? `${details.supplier_code} — ` : ""}
          {details.supplier_name ?? "Supplier"}
        </>
      }
      headerRight={
        details.expected_delivery_date ? (
          <span className="font-mono text-[10.5px] text-muted">
            ETA: {details.expected_delivery_date}
          </span>
        ) : null
      }
    >
      {details.notes ? <p className="mt-1.5 text-[11px] text-muted">Notes: {details.notes}</p> : null}
      <SubjectLinesTable
        firstColumnLabel="SKU / Item"
        rows={details.lines.map((line, idx) => ({
          key: `${line.sku ?? "line"}-${idx}`,
          label: (
            <>
              <span className="font-mono text-accent">{line.sku ?? "—"}</span>{" "}
              {line.product_name ?? ""}
            </>
          ),
          qtyLabel: `${line.ordered_qty} ${line.uom_name}`,
          unitPrice: line.unit_price,
          lineTotal: line.line_total,
        }))}
      />
    </SubjectCardShell>
  );
}

export function SupplierBillSubjectDetails({
  details,
}: {
  details: Exclude<ApprovalSubjectDetailsDto, { kind: "SUPPLIER_BANK_CHANGE" | "PO" }>;
}) {
  return (
    <SubjectCardShell
      icon={FileSpreadsheet}
      title={details.supplier_name ?? "Supplier"}
      headerRight={
        details.sod_path ? (
          <ErpStatusBadge tone="surface" mono shape="rounded">
            {formatSodPathLabel(details.sod_path)}
          </ErpStatusBadge>
        ) : null
      }
    >
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        <div>
          <dt className="text-muted">Linked PO</dt>
          <dd className="font-mono text-ink">{details.po_number ?? "Non-PO"}</dd>
        </div>
        <div>
          <dt className="text-muted">Due Date</dt>
          <dd className="font-mono text-ink">{details.due_date ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-muted">Vendor Invoice No.</dt>
          <dd className="font-mono text-ink">{details.vendor_invoice_no ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-muted">Tax Invoice (Faktur)</dt>
          <dd className="font-mono text-ink">{details.tax_invoice_no ?? "—"}</dd>
        </div>
      </dl>
      {details.three_way_match ? (
        <div className="mt-2.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-[11px]">
          <span className="font-semibold text-ink">
            {details.three_way_match.is_po_linked
              ? details.three_way_match.matched
                ? "3-Way Match: Verified"
                : "3-Way Match: Mismatch"
              : "Direct / Non-PO Bill"}
          </span>
          {details.three_way_match.is_po_linked ? (
            <p className="mt-0.5 font-mono text-[10.5px] text-muted">
              PO: {formatIdr(details.three_way_match.po_subtotal)} · GRN:{" "}
              {formatIdr(details.three_way_match.grn_received_subtotal)} · Bill DPP:{" "}
              {formatIdr(details.three_way_match.bill_subtotal)} · PPN:{" "}
              {formatIdr(details.three_way_match.bill_tax)}
            </p>
          ) : null}
        </div>
      ) : null}
      <SubjectLinesTable
        firstColumnLabel="Description"
        rows={details.lines.map((line, idx) => ({
          key: `${line.description}-${idx}`,
          label: line.description,
          qtyLabel: line.qty,
          unitPrice: line.unit_price,
          lineTotal: line.line_total,
        }))}
      />
    </SubjectCardShell>
  );
}
