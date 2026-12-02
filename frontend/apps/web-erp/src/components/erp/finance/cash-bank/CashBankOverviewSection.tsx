import type { BankReconciliationDto, CashBankAccountDto } from "@japra/api-contract";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpStatusBadge, type ErpStatusBadgeTone } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

const REC_STATUS_TONES: Record<string, ErpStatusBadgeTone> = {
  RECONCILED: "mint",
  DRAFT: "warning",
  PENDING_ADJUSTMENT_APPROVAL: "sky",
};

interface CashBankOverviewSectionProps {
  accounts: CashBankAccountDto[];
  reconciliations: BankReconciliationDto[];
  canMutate: boolean;
  submitting: boolean;
  onCompleteMatch: (rec: BankReconciliationDto) => Promise<void>;
}

export function CashBankOverviewSection({
  accounts,
  reconciliations,
  canMutate,
  submitting,
  onCompleteMatch,
}: CashBankOverviewSectionProps) {
  if (accounts.length === 0 && reconciliations.length === 0) {
    return (
      <ErpCallout tone="neutral" size="md">
        No Cash registers, Bank accounts, or Bank Reconciliations are configured in the active
        branch scope yet.
      </ErpCallout>
    );
  }

  return (
    <div className="space-y-5">
      {accounts.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((a) => (
            <ErpStatCard
              key={a.id}
              label={`${formatEnumLabel(a.account_type)} · COA ${a.coa_code}`}
              value={
                <>
                  <p className="text-sm font-semibold text-ink">{a.name}</p>
                  <p className="mt-2 font-mono text-lg font-bold text-accent">
                    {formatIdr(a.balance)}
                  </p>
                </>
              }
              footer={a.branch_name}
              className="p-5"
            />
          ))}
        </div>
      ) : null}

      {reconciliations.length > 0 ? (
        <div className="space-y-3">
          {reconciliations.map((rec) => (
            <ErpDocumentCard
              key={rec.id}
              className="text-xs"
              documentNumber={`${rec.reconciliation_number} · ${rec.account_name}`}
              meta={
                <>
                  Statement: {formatIdr(rec.statement_ending_balance)} vs Book:{" "}
                  {formatIdr(rec.book_balance_snapshot)} · Diff:{" "}
                  {formatIdr(rec.difference_amount)}
                </>
              }
              headerRight={
                <div className="flex items-center gap-2">
                  <ErpStatusBadge
                    tone={REC_STATUS_TONES[rec.status] ?? "surface"}
                    mono={false}
                  >
                    {formatEnumLabel(rec.status)}
                  </ErpStatusBadge>
                  {canMutate && rec.status === "DRAFT" ? (
                    <ErpButton
                      size="sm"
                      disabled={submitting}
                      onClick={() => void onCompleteMatch(rec)}
                    >
                      {Math.abs(rec.difference_amount) >= 0.01 ? "Match & Escalate Adj" : "Reconcile"}
                    </ErpButton>
                  ) : null}
                </div>
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
