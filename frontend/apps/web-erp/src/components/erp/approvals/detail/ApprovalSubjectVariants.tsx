import type { ApprovalBankSnapshotDto, ApprovalBillLineDetailDto, ApprovalPoLineDetailDto, ApprovalSubjectDetailsDto } from "@japra/api-contract";
import { ArrowRight, Building2, FileSpreadsheet, Landmark, ReceiptText } from "lucide-react";
import type { ReactNode } from "react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";
import { formatIdr, formatSodPathLabel } from "@/lib/workspace/formatters";
import {
  type ApprovalDetailVariant,
  SubjectCardShell,
  SubjectLinesTable,
} from "./ApprovalSubjectLayout";

export function SubjectMetaGrid({
  items,
  variant = "card",
}: {
  items: Array<{ label: string; value: ReactNode; mono?: boolean }>;
  variant?: ApprovalDetailVariant;
}) {
  const isSheet = variant === "sheet";
  return (
    <dl
      className={cn(
        "grid grid-cols-2",
        isSheet ? "gap-x-6 gap-y-3 text-xs sm:grid-cols-4" : "mt-2 gap-x-3 gap-y-1.5 text-[11px]",
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className={cn("text-muted", isSheet && "text-[11px]")}>{item.label}</dt>
          <dd
            className={cn(
              "break-words text-ink",
              isSheet && "mt-0.5 font-medium",
              item.mono !== false && "font-mono tabular-nums",
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function hasBankSnapshot(bank: ApprovalBankSnapshotDto | null): boolean {
  return Boolean(bank && (bank.bank_code || bank.bank_account_number || bank.bank_account_holder));
}

function formatBankSnapshot(bank: ApprovalBankSnapshotDto | null): string {
  if (!hasBankSnapshot(bank)) return "Not set";
  const code = bank?.bank_code ? `${bank.bank_code} · ` : "";
  const num = bank?.bank_account_number ?? "—";
  const holder = bank?.bank_account_holder ? ` (${bank.bank_account_holder})` : "";
  return `${code}${num}${holder}`;
}

export function SupplierBankChangeSubjectDetails({
  details,
  variant = "card",
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "SUPPLIER_BANK_CHANGE" }>;
  variant?: ApprovalDetailVariant;
}) {
  const missingProposed = details.proposed_bank_missing || !hasBankSnapshot(details.proposed_bank);
  return (
    <SubjectCardShell
      variant={variant}
      icon={Landmark}
      title={
        <>
          Bank Account Verification · {details.supplier_code ?? "Supplier"}{" "}
          {details.supplier_name ? `(${details.supplier_name})` : ""}
        </>
      }
    >
      <div className="mt-2.5 grid gap-2.5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <div className="rounded-xl border border-line bg-bg/50 p-3">
          <p className="text-[10.5px] font-medium text-muted">Current Account</p>
          <p className="mt-1 font-mono text-xs text-ink">{formatBankSnapshot(details.previous_bank)}</p>
        </div>
        <ArrowRight className="hidden size-3.5 text-muted sm:block" aria-hidden />
        <ErpCallout
          tone={missingProposed ? "caution" : "accent"}
          size="sm"
          className={
            missingProposed
              ? "rounded-xl p-3"
              : "rounded-xl bg-accent/5 p-3"
          }
        >
          <p className={`text-[10.5px] font-medium ${missingProposed ? "text-warning-ink" : "text-accent"}`}>
            Proposed Account
          </p>
          <p className="mt-1 font-mono text-xs font-semibold text-ink">
            {missingProposed ? "Unavailable (Legacy Record)" : formatBankSnapshot(details.proposed_bank)}
          </p>
        </ErpCallout>
      </div>
      {missingProposed ? (
        <p className="mt-2 text-[11px] text-muted">
          Legacy approval predates proposed-bank snapshots. Review the summary above for target account details.
        </p>
      ) : null}
    </SubjectCardShell>
  );
}

export function mapProductLines(lines: ApprovalPoLineDetailDto[]) {
  return lines.map((line, idx) => ({
    key: `${line.sku ?? "line"}-${idx}`,
    label: (
      <>
        <span className="font-mono text-accent">{line.sku ?? "—"}</span> {line.product_name ?? ""}
      </>
    ),
    qtyLabel: `${line.ordered_qty} ${line.uom_name}`,
    unitPrice: line.unit_price,
    lineTotal: line.line_total,
  }));
}

function mapBillLines(lines: ApprovalBillLineDetailDto[]) {
  return lines.map((line, idx) => ({
    key: `${line.description}-${idx}`,
    label: line.description,
    qtyLabel: line.qty,
    unitPrice: line.unit_price,
    lineTotal: line.line_total,
  }));
}

export function PoSubjectDetails({
  details,
  variant = "card",
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "PO" }>;
  variant?: ApprovalDetailVariant;
}) {
  return (
    <SubjectCardShell
      variant={variant}
      icon={Building2}
      title={`${details.supplier_code ? `${details.supplier_code} — ` : ""}${details.supplier_name ?? "Supplier"}`}
      headerRight={details.expected_delivery_date ? <span className="font-mono text-[11px] text-muted">ETA: {details.expected_delivery_date}</span> : null}
    >
      {details.notes ? <p className="mt-1.5 text-xs text-muted">Notes: {details.notes}</p> : null}
      <SubjectLinesTable variant={variant} firstColumnLabel="SKU / Item" rows={mapProductLines(details.lines)} />
    </SubjectCardShell>
  );
}

export function SupplierBillSubjectDetails({
  details,
  variant = "card",
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "SUPPLIER_BILL" }>;
  variant?: ApprovalDetailVariant;
}) {
  return (
    <SubjectCardShell
      variant={variant}
      icon={FileSpreadsheet}
      title={details.supplier_name ?? "Supplier"}
      headerRight={details.sod_path ? <ErpStatusBadge tone="surface" mono shape="rounded">{formatSodPathLabel(details.sod_path)}</ErpStatusBadge> : null}
    >
      <SubjectMetaGrid
        variant={variant}
        items={[
          { label: "Linked PO", value: details.po_number ?? "Non-PO" },
          { label: "Due Date", value: details.due_date ?? "—" },
          { label: "Vendor Invoice No.", value: details.vendor_invoice_no ?? "—" },
          { label: "Tax Invoice (Faktur)", value: details.tax_invoice_no ?? "—" },
        ]}
      />
      {details.three_way_match ? (
        <div
          className={cn(
            "mt-3 text-xs",
            variant === "sheet"
              ? "border-t border-line/70 pt-3"
              : "mt-2.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-[11px]",
          )}
        >
          <span className="font-semibold text-ink">
            {details.three_way_match.is_po_linked
              ? details.three_way_match.matched
                ? "3-Way Match: Verified"
                : "3-Way Match: Mismatch"
              : "Direct / Non-PO Bill"}
          </span>
          {details.three_way_match.is_po_linked ? (
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted">
              PO: {formatIdr(details.three_way_match.po_subtotal)} · GRN: {formatIdr(details.three_way_match.grn_received_subtotal)} · Bill DPP:{" "}
              {formatIdr(details.three_way_match.bill_subtotal)} · PPN: {formatIdr(details.three_way_match.bill_tax)}
            </p>
          ) : null}
        </div>
      ) : null}
      <SubjectLinesTable variant={variant} firstColumnLabel="Description" rows={mapBillLines(details.lines)} />
    </SubjectCardShell>
  );
}

export function ApSettlementSubjectDetails({
  details,
  variant = "card",
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "AP_SETTLEMENT" }>;
  variant?: ApprovalDetailVariant;
}) {
  return (
    <SubjectCardShell
      variant={variant}
      icon={ReceiptText}
      title={`${details.bill_number}${details.supplier_name ? ` — ${details.supplier_name}` : ""}`}
      headerRight={<ErpStatusBadge tone="warning" mono shape="rounded">{details.bill_status}</ErpStatusBadge>}
    >
      <SubjectMetaGrid
        variant={variant}
        items={[
          { label: "Bill Total", value: formatIdr(details.bill_total_amount) },
          { label: "Already Paid", value: formatIdr(details.already_paid_amount) },
          { label: "Requested Settlement", value: formatIdr(details.requested_settlement_amount) },
          { label: "Remaining After", value: formatIdr(details.remaining_after_settlement) },
          { label: "Linked PO", value: details.po_number ?? "Non-PO" },
          { label: "Due Date", value: details.due_date ?? "—" },
        ]}
      />
      {details.notes ? <p className="mt-2 text-xs text-muted">Notes: {details.notes}</p> : null}
      <SubjectLinesTable variant={variant} firstColumnLabel="Bill Item" rows={mapBillLines(details.lines)} />
    </SubjectCardShell>
  );
}
