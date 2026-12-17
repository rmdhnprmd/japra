import type { ApprovalSubjectDetailsDto } from "@japra/api-contract";
import { AlertTriangle, Landmark, ReceiptText } from "lucide-react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatIdr } from "@/lib/workspace/formatters";
import { mapBillLines } from "./ApprovalPurchasingSubjectDetails";
import {
  type ApprovalDetailVariant,
  SubjectCardShell,
  SubjectLinesTable,
} from "./ApprovalSubjectLayout";
import { SubjectMetaGrid } from "./ApprovalSubjectMetaGrid";

export function ArVerificationSubjectDetails({
  details,
  variant = "card",
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "AR_VERIFICATION" }>;
  variant?: ApprovalDetailVariant;
}) {
  return (
    <SubjectCardShell
      variant={variant}
      icon={Landmark}
      title={`${details.invoice_number}${details.customer_name ? ` — ${details.customer_name}` : ""}`}
      headerRight={
        <ErpStatusBadge
          tone={resolveErpStatusTone(details.invoice_status, undefined, "warning")}
          mono
          shape="rounded"
        >
          {details.invoice_status}
        </ErpStatusBadge>
      }
    >
      <SubjectMetaGrid
        variant={variant}
        items={[
          { label: "Invoice Total", value: formatIdr(details.invoice_total_amount) },
          { label: "Paid Amount", value: formatIdr(details.paid_amount) },
          { label: "Credited (CN)", value: formatIdr(details.credited_amount) },
          { label: "Current Open AR", value: formatIdr(details.current_open_balance) },
          { label: "Submitted Transfer", value: formatIdr(details.requested_amount) },
          {
            label: "Bank Account",
            value: details.cash_bank_account_name ?? "Tenant Admin chooses",
            mono: false,
          },
          { label: "Transfer Ref", value: details.transfer_reference ?? "—" },
          { label: "Payment Date", value: details.payment_date ?? "—" },
        ]}
      />

      {details.active_unposted_credit_notes_total > 0 ? (
        <ErpCallout
          tone="caution"
          size="sm"
          icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          className="mt-3"
        >
          <p className="font-semibold">
            Active Unposted Credit Notes:{" "}
            {formatIdr(details.active_unposted_credit_notes_total)}
          </p>
          <p className="mt-0.5 text-muted">
            Posting those Credit Notes will reduce the remaining open AR balance on{" "}
            {details.invoice_number}.
          </p>
        </ErpCallout>
      ) : null}

      {details.overpayment_amount > 0 ? (
        <ErpCallout
          tone="warning"
          size="sm"
          icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          className="mt-3"
        >
          <p className="font-semibold">Overpayment Split Preview (2115 Liability)</p>
          <p className="mt-0.5 leading-relaxed">
            Submitted transfer ({formatIdr(details.requested_amount)}) exceeds current open AR (
            {formatIdr(details.current_open_balance)}). Approving will post:
          </p>
          <dl className="mt-2 grid grid-cols-1 gap-1.5 font-mono text-[11px] tabular-nums sm:grid-cols-3">
            <div className="rounded-lg border border-warning/30 bg-surface/60 px-2.5 py-1.5">
              <dt className="font-sans text-[10px] text-muted">Bank Receipt</dt>
              <dd className="font-semibold text-ink">
                {formatIdr(details.requested_amount)}
              </dd>
            </div>
            <div className="rounded-lg border border-warning/30 bg-surface/60 px-2.5 py-1.5">
              <dt className="font-sans text-[10px] text-muted">Allocate AR (1120)</dt>
              <dd className="font-semibold text-ink">
                {formatIdr(details.will_allocate_to_ar)}
              </dd>
            </div>
            <div className="rounded-lg border border-warning/30 bg-surface/60 px-2.5 py-1.5">
              <dt className="font-sans text-[10px] text-muted">Overpayment (2115)</dt>
              <dd className="font-semibold text-ink">
                {formatIdr(details.overpayment_amount)}
              </dd>
            </div>
          </dl>
        </ErpCallout>
      ) : null}

      {details.credit_notes.length > 0 ? (
        <div className="mt-3 rounded-xl border border-line bg-bg/50 px-3 py-2">
          <p className="text-[10.5px] font-medium text-muted">Linked Credit Notes</p>
          <ul className="mt-1.5 space-y-1 text-xs">
            {details.credit_notes.map((cn) => (
              <li
                key={cn.id}
                className="flex items-center justify-between gap-2 font-mono text-[11px]"
              >
                <span className="text-ink">
                  {cn.cn_number} <span className="text-muted">({cn.status})</span>
                </span>
                <span className="tabular-nums text-ink">
                  {formatIdr(cn.total_amount)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {details.lines.length > 0 ? (
        <SubjectLinesTable
          variant={variant}
          firstColumnLabel="Invoice Item"
          rows={mapBillLines(details.lines)}
        />
      ) : null}
    </SubjectCardShell>
  );
}

export function CustomerRefundSubjectDetails({
  details,
  variant = "card",
}: {
  details: Extract<ApprovalSubjectDetailsDto, { kind: "CUSTOMER_REFUND" }>;
  variant?: ApprovalDetailVariant;
}) {
  const insufficientCash =
    details.cash_bank_balance !== null &&
    details.cash_bank_balance + 0.0001 < details.amount;

  return (
    <SubjectCardShell
      variant={variant}
      icon={Landmark}
      title={`${details.refund_number}${details.customer_name ? ` — ${details.customer_name}` : ""}`}
      headerRight={
        <ErpStatusBadge
          tone={resolveErpStatusTone(details.refund_status, undefined, "warning")}
          mono
          shape="rounded"
        >
          {details.refund_status}
        </ErpStatusBadge>
      }
    >
      <SubjectMetaGrid
        variant={variant}
        items={[
          { label: "Refund Amount", value: formatIdr(details.amount) },
          { label: "Branch", value: details.branch_name ?? "—", mono: false },
          {
            label: "Cash / Bank",
            value: details.cash_bank_account_name ?? "—",
            mono: false,
          },
          {
            label: "Account Balance",
            value:
              details.cash_bank_balance !== null
                ? formatIdr(details.cash_bank_balance)
                : "—",
          },
          { label: "Gross Credit (2115)", value: formatIdr(details.live_gross_credit) },
          {
            label: "Pending Refunds Hold",
            value: formatIdr(details.live_reserved_credit),
          },
          { label: "Refund Date", value: details.refund_date ?? "—" },
          { label: "Transfer Ref", value: details.transfer_reference ?? "—" },
        ]}
      />

      <div className="mt-3 rounded-xl border border-line bg-bg/50 px-3 py-2 text-xs">
        <p className="text-[10.5px] font-medium text-muted">Refund Reason</p>
        <p className="mt-0.5 text-ink">{details.reason}</p>
        {details.notes ? (
          <p className="mt-1 text-[11px] text-muted">{details.notes}</p>
        ) : null}
      </div>

      {insufficientCash ? (
        <ErpCallout
          tone="danger"
          size="sm"
          icon={<AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          className="mt-3"
        >
          <p className="font-semibold">Insufficient Cash / Bank Balance</p>
          <p className="mt-0.5 text-muted">
            {details.cash_bank_account_name ?? "Selected account"} currently holds{" "}
            {formatIdr(details.cash_bank_balance ?? 0)}, which is below{" "}
            {formatIdr(details.amount)}.
          </p>
        </ErpCallout>
      ) : (
        <ErpCallout
          tone="accent"
          size="sm"
          icon={<ReceiptText className="mt-0.5 size-4 shrink-0" aria-hidden />}
          className="mt-3"
        >
          <p className="font-semibold">GL Disbursement Preview</p>
          <p className="mt-0.5 text-muted">
            Approving posts{" "}
            <span className="font-mono text-ink">
              DR 2115 ({formatIdr(details.amount)}) / CR{" "}
              {details.cash_bank_account_name ?? "Cash/Bank"}
            </span>{" "}
            and deducts 2115 credit sources in FIFO order.
          </p>
        </ErpCallout>
      )}
    </SubjectCardShell>
  );
}
