"use client";

import type { CashBankAccountDto, EmployeeShortageClaimDto } from "@japra/api-contract";
import { useState } from "react";
import { formatIdr } from "@/lib/workspace/formatters";

interface ShortageClaimsPanelProps {
  claims: EmployeeShortageClaimDto[];
  accounts: CashBankAccountDto[];
  submitting: boolean;
  onCashSettlement: (claimId: string, accountId: string, amount: number) => Promise<void>;
  onPayrollDeduction: (claimId: string, grossSalary: number, autoCap: boolean) => Promise<void>;
  onRequestWriteOff: (claimId: string, reason: string) => Promise<void>;
}

export function ShortageClaimsPanel({
  claims,
  accounts,
  submitting,
  onCashSettlement,
  onPayrollDeduction,
  onRequestWriteOff,
}: ShortageClaimsPanelProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState("");
  const [cashAmount, setCashAmount] = useState("");
  const [grossSalary, setGrossSalary] = useState("4000000");
  const [writeOffReason, setWriteOffReason] = useState("");

  if (claims.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-8 text-center text-xs text-muted">
        No Employee Shortage Claims recorded in scope.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {claims.map((claim) => {
        const isOpen = ["OPEN", "PARTIALLY_SETTLED"].includes(claim.status);
        const branchAccounts = accounts.filter((a) => a.branch_id === claim.branch_id);
        return (
          <div key={claim.id} className="rounded-2xl border border-line bg-surface p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">{claim.employee_name ?? "Employee"} · {claim.source_type}</p>
                <p className="font-mono text-[11px] text-muted">
                  Total: {formatIdr(claim.total_claim_amount)} · Deducted: {formatIdr(claim.deducted_amount)} · Remaining: {formatIdr(claim.remaining_balance)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink">{claim.status}</span>
                {isOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(activeId === claim.id ? null : claim.id);
                      setCashAmount(String(claim.remaining_balance));
                      setAccountId(branchAccounts[0]?.id ?? "");
                    }}
                    className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
                  >
                    Resolve Claim
                  </button>
                ) : null}
              </div>
            </div>
            {activeId === claim.id ? (
              <div className="mt-3 grid gap-3 rounded-xl border border-line bg-bg/60 p-3 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <p className="font-semibold text-ink">1. Cash Settlement</p>
                  <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="w-full rounded border border-line-strong bg-surface px-2 py-1.5 text-xs">
                    {branchAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  <input type="number" value={cashAmount} onChange={(e) => setCashAmount(e.target.value)} className="w-full rounded border border-line-strong bg-surface px-2 py-1.5 text-xs" />
                  <button type="button" disabled={submitting || !accountId} onClick={() => onCashSettlement(claim.id, accountId, Number(cashAmount) || 0)} className="w-full rounded bg-accent px-2.5 py-1.5 text-xs font-semibold text-accent-ink">
                    Record Cash Settlement
                  </button>
                </div>

                <div className="space-y-1.5">
                  <p className="font-semibold text-ink">2. Payroll Deduction (PP 36/2021 50% Cap)</p>
                  <input type="number" value={grossSalary} onChange={(e) => setGrossSalary(e.target.value)} placeholder="Monthly Gross Salary" className="w-full rounded border border-line-strong bg-surface px-2 py-1.5 text-xs" />
                  <button type="button" disabled={submitting} onClick={() => onPayrollDeduction(claim.id, Number(grossSalary) || 0, true)} className="w-full rounded bg-ink px-2.5 py-1.5 text-xs font-semibold text-bg">
                    Deduct (Auto Cap &lt;= 50%)
                  </button>
                </div>

                <div className="space-y-1.5">
                  <p className="font-semibold text-ink">3. Write-Off (TA Approval Only)</p>
                  <input value={writeOffReason} onChange={(e) => setWriteOffReason(e.target.value)} placeholder="Write-off justification (min 5 chars)" className="w-full rounded border border-line-strong bg-surface px-2 py-1.5 text-xs" />
                  <button type="button" disabled={submitting || writeOffReason.trim().length < 5} onClick={() => onRequestWriteOff(claim.id, writeOffReason.trim())} className="w-full rounded border border-line-strong bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink">
                    Escalate Write-Off to TA
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

