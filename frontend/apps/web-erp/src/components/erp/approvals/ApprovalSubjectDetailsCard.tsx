import type { ApprovalBankSnapshotDto, ApprovalSubjectDetailsDto } from "@japra/api-contract";
import { ArrowRight, Building2, FileSpreadsheet, Landmark } from "lucide-react";
import { formatIdr } from "@/lib/workspace/formatters";

interface ApprovalSubjectDetailsCardProps {
  details: ApprovalSubjectDetailsDto | null | undefined;
}

function formatBankSnapshot(bank: ApprovalBankSnapshotDto | null): string {
  if (!bank || (!bank.bank_code && !bank.bank_account_number && !bank.bank_account_holder)) {
    return "Not set";
  }
  const code = bank.bank_code ? `${bank.bank_code} · ` : "";
  const num = bank.bank_account_number ?? "—";
  const holder = bank.bank_account_holder ? ` (${bank.bank_account_holder})` : "";
  return `${code}${num}${holder}`;
}

export function ApprovalSubjectDetailsCard({ details }: ApprovalSubjectDetailsCardProps) {
  if (!details) return null;

  if (details.kind === "SUPPLIER_BANK_CHANGE") {
    return (
      <div className="rounded-xl border border-line bg-bg/60 p-3.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
          <Landmark className="size-3.5 text-accent" aria-hidden />
          <span>
            Bank Account Verification · {details.supplier_code ?? "Supplier"}{" "}
            {details.supplier_name ? `(${details.supplier_name})` : ""}
          </span>
        </div>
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
      </div>
    );
  }

  if (details.kind === "PO") {
    return (
      <div className="rounded-xl border border-line bg-bg/60 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
            <Building2 className="size-3.5 text-accent" aria-hidden />
            <span>
              {details.supplier_code ? `${details.supplier_code} — ` : ""}
              {details.supplier_name ?? "Supplier"}
            </span>
          </div>
          {details.expected_delivery_date ? (
            <span className="font-mono text-[10.5px] text-muted">
              ETA: {details.expected_delivery_date}
            </span>
          ) : null}
        </div>
        {details.notes ? <p className="mt-1.5 text-[11px] text-muted">Notes: {details.notes}</p> : null}
        {details.lines.length > 0 ? (
          <div className="mt-2.5 overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-line bg-surface-2 text-[10px] uppercase text-muted">
                <tr>
                  <th className="px-2.5 py-1.5">SKU / Item</th>
                  <th className="px-2.5 py-1.5 text-right">Qty</th>
                  <th className="px-2.5 py-1.5 text-right">Unit Price</th>
                  <th className="px-2.5 py-1.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {details.lines.map((line, idx) => (
                  <tr key={`${line.sku ?? "line"}-${idx}`}>
                    <td className="px-2.5 py-1.5 text-ink">
                      <span className="font-mono text-accent">{line.sku ?? "—"}</span>{" "}
                      {line.product_name ?? ""}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono text-ink">
                      {line.ordered_qty} {line.uom_name}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono text-muted">
                      {formatIdr(line.unit_price)}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-mono font-medium text-ink">
                      {formatIdr(line.line_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line bg-bg/60 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
          <FileSpreadsheet className="size-3.5 text-accent" aria-hidden />
          <span>{details.supplier_name ?? "Supplier"}</span>
        </div>
        {details.sod_path ? (
          <span className="rounded bg-surface px-2 py-0.5 font-mono text-[10px] text-muted">
            {details.sod_path}
          </span>
        ) : null}
      </div>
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
      {details.lines.length > 0 ? (
        <div className="mt-2.5 overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-line bg-surface-2 text-[10px] uppercase text-muted">
              <tr>
                <th className="px-2.5 py-1.5">Description</th>
                <th className="px-2.5 py-1.5 text-right">Qty</th>
                <th className="px-2.5 py-1.5 text-right">Unit Price</th>
                <th className="px-2.5 py-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {details.lines.map((line, idx) => (
                <tr key={`${line.description}-${idx}`}>
                  <td className="px-2.5 py-1.5 text-ink">{line.description}</td>
                  <td className="px-2.5 py-1.5 text-right font-mono text-ink">{line.qty}</td>
                  <td className="px-2.5 py-1.5 text-right font-mono text-muted">
                    {formatIdr(line.unit_price)}
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono font-medium text-ink">
                    {formatIdr(line.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
