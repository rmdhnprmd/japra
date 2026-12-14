"use client";

import type { CashBankAccountDto } from "@japra/api-contract";
import { Paperclip, X } from "lucide-react";
import { useState } from "react";
import { ErpButton, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface ShortageClaimResolutionPanelProps {
  claimId: string;
  remainingBalance: number;
  branchAccounts: CashBankAccountDto[];
  isTenantAdmin?: boolean;
  submitting: boolean;
  onCashSettlement: (
    claimId: string,
    accountId: string,
    amount: number,
    receiptFile?: File | null,
  ) => Promise<void>;
  onPayrollDeduction: (claimId: string, grossSalary: number, autoCap: boolean) => Promise<void>;
  onRequestWriteOff: (claimId: string, reason: string) => Promise<void>;
}

/**
 * Three-option settlement drawer (cash, payroll deduction cap, or write-off escalation) for an open shortage claim.
 */
export function ShortageClaimResolutionPanel({
  claimId,
  remainingBalance,
  branchAccounts,
  isTenantAdmin = false,
  submitting,
  onCashSettlement,
  onPayrollDeduction,
  onRequestWriteOff,
}: ShortageClaimResolutionPanelProps) {
  const [accountId, setAccountId] = useState(() => branchAccounts[0]?.id ?? "");
  const [cashAmount, setCashAmount] = useState(() => String(remainingBalance));
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [grossSalary, setGrossSalary] = useState("4000000");
  const [writeOffReason, setWriteOffReason] = useState("");

  const resolvedAccountId = accountId || branchAccounts[0]?.id || "";

  return (
    <div className="mt-4 grid gap-3.5 rounded-xl border border-line bg-bg/60 p-4 lg:grid-cols-3">
      <div className="space-y-2">
        <p className="font-semibold text-ink">1. Cash Settlement</p>
        <ErpSelect
          id={`claim-${claimId}-account`}
          name="cash_bank_account_id"
          noMargin
          sizeVariant="compact"
          aria-label="Settlement account"
          value={resolvedAccountId}
          onChange={(e) => setAccountId(e.target.value)}
          className="bg-surface text-xs"
        >
          {branchAccounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </ErpSelect>
        <ErpInput
          id={`claim-${claimId}-amount`}
          name="amount"
          noMargin
          sizeVariant="compact"
          type="number"
          mono
          aria-label="Settlement amount"
          value={cashAmount}
          onChange={(e) => setCashAmount(e.target.value)}
          className="bg-surface text-xs"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <label
            htmlFor={`claim-${claimId}-receipt`}
            className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-ink transition-colors hover:bg-surface-2"
          >
            <Paperclip className="size-3 shrink-0 text-muted" aria-hidden />
            <span className="truncate">
              {receiptFile ? receiptFile.name : "Attach Receipt (Optional)"}
            </span>
          </label>
          <input
            id={`claim-${claimId}-receipt`}
            name="receipt_file"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            disabled={submitting}
            className="sr-only"
            onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
          />
          {receiptFile ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => setReceiptFile(null)}
              aria-label="Clear selected receipt"
              className="inline-flex items-center rounded p-1 text-muted hover:bg-surface-2 hover:text-ink"
            >
              <X className="size-3" aria-hidden />
            </button>
          ) : null}
        </div>
        <ErpButton
          size="sm"
          fullWidth
          disabled={submitting || !resolvedAccountId}
          onClick={() =>
            onCashSettlement(claimId, resolvedAccountId, Number(cashAmount) || 0, receiptFile)
          }
        >
          Record Cash Settlement
        </ErpButton>
      </div>

      <div className="space-y-2">
        <p className="font-semibold text-ink">2. Payroll Deduction (PP 36/2021 50% Cap)</p>
        <ErpInput
          id={`claim-${claimId}-salary`}
          name="monthly_gross_salary"
          noMargin
          sizeVariant="compact"
          type="number"
          mono
          aria-label="Monthly gross salary"
          value={grossSalary}
          onChange={(e) => setGrossSalary(e.target.value)}
          placeholder="Monthly Gross Salary"
          className="bg-surface text-xs"
        />
        <ErpButton
          variant="cta"
          size="sm"
          fullWidth
          disabled={submitting}
          onClick={() => onPayrollDeduction(claimId, Number(grossSalary) || 0, true)}
        >
          Deduct (Auto Cap &lt;= 50%)
        </ErpButton>
      </div>

      <div className="space-y-2">
        <p className="font-semibold text-ink">3. Write-Off (TA Approval Only)</p>
        <ErpInput
          id={`claim-${claimId}-writeoff-reason`}
          name="write_off_reason"
          noMargin
          sizeVariant="compact"
          aria-label="Write-off justification"
          value={writeOffReason}
          onChange={(e) => setWriteOffReason(e.target.value)}
          placeholder="Write-off justification (min 5 chars)"
          className="bg-surface text-xs"
        />
        <ErpButton
          variant="secondary"
          size="sm"
          fullWidth
          disabled={submitting || writeOffReason.trim().length < 5}
          onClick={() => onRequestWriteOff(claimId, writeOffReason.trim())}
          className="bg-surface font-semibold"
        >
          {isTenantAdmin ? "Record TA Write-Off" : "Escalate Write-Off to TA"}
        </ErpButton>
      </div>
    </div>
  );
}
