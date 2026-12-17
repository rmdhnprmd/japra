"use client";

import type { DashboardMonthlyTargetDto } from "@japra/api-contract";
import { useState } from "react";
import { formatIdr } from "@/lib/workspace/formatters";
import { upsertMonthlySalesTargets } from "@/lib/workspace/workspaceClient";
import { ErpAffixedInput } from "../../shared/forms/ErpFormPrimitives";
import { useErpMutation } from "../../shared/hooks/useErpMutation";
import { ErpSheetModal } from "../../shared/overlays/ErpSheetModal";

interface MonthlyTargetEditorModalProps {
  open: boolean;
  target: DashboardMonthlyTargetDto;
  onClose: () => void;
  onSaved: () => void;
}

function buildInitialValues(branches: DashboardMonthlyTargetDto["branches"]): Record<string, string> {
  const initial: Record<string, string> = {};
  for (const branch of branches) {
    initial[branch.branch_id] = branch.target_amount > 0 ? String(Math.round(branch.target_amount)) : "";
  }
  return initial;
}

function parseTargetAmount(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === "") return 0;
  return Number(trimmed);
}

function MonthlyTargetEditorForm({
  open,
  target,
  onClose,
  onSaved,
}: MonthlyTargetEditorModalProps) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    buildInitialValues(target.branches),
  );
  const { submitting: isPending, errorMessage: error, setErrorMessage: setError, clearError, runMutation } =
    useErpMutation();

  const totalPreview = target.branches.reduce((sum, branch) => {
    const parsed = parseTargetAmount(values[branch.branch_id] ?? "");
    return sum + (Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
  }, 0);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearError();

    const payloadTargets: Array<{ branch_id: string; target_amount: number }> = [];
    for (const branch of target.branches) {
      const parsed = parseTargetAmount(values[branch.branch_id] ?? "");
      if (!Number.isFinite(parsed) || parsed < 0) {
        setError(`Target for ${branch.branch_name} must be 0 or greater.`);
        return;
      }
      payloadTargets.push({
        branch_id: branch.branch_id,
        target_amount: parsed,
      });
    }

    await runMutation(
      () =>
        upsertMonthlySalesTargets({
          year_month: target.year_month,
          targets: payloadTargets,
        }),
      {
        errorFallback: "Failed to save monthly sales targets.",
        onSuccess: () => {
          onSaved();
          onClose();
        },
      },
    );
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="monthly-target-modal-title"
      title="Set Monthly Sales Target"
      subtitle={`${target.month_label} · Gross sales target (POS + B2B) per active branch`}
      closeDisabled={isPending}
      panelClassName="w-full max-w-lg"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={error}
      onSubmit={handleSubmit}
      submitLabel={isPending ? "Saving..." : "Save Targets"}
      submitVariant="cta"
      submitting={isPending}
    >
      <div className="space-y-4">
        <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
          {target.branches.map((branch) => {
            const inputId = `monthly-target-${branch.branch_id}`;
            return (
              <div
                key={branch.branch_id}
                className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface-2/50 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <label htmlFor={inputId} className="block truncate text-xs font-medium text-ink">
                    {branch.branch_name}
                  </label>
                  <p className="font-mono text-[11px] text-muted">
                    {branch.branch_code} · MTD {formatIdr(branch.achieved_amount)}
                  </p>
                </div>
                <ErpAffixedInput
                  id={inputId}
                  name={`target_${branch.branch_id}`}
                  aria-label={`Monthly sales target for ${branch.branch_name} (${branch.branch_code})`}
                  type="number"
                  min={0}
                  step="100000"
                  inputMode="numeric"
                  placeholder="0"
                  prefix="Rp"
                  containerClassName="gap-1.5 sm:w-48"
                  inputClassName="text-right"
                  value={values[branch.branch_id] ?? ""}
                  onChange={(event) =>
                    setValues((prev) => ({
                      ...prev,
                      [branch.branch_id]: event.target.value,
                    }))
                  }
                />
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between rounded-xl bg-surface-2/70 px-3.5 py-2.5 text-xs">
          <span className="text-muted">Combined target ({target.month_label})</span>
          <span className="font-mono font-semibold tabular-nums text-ink">
            {formatIdr(totalPreview)}
          </span>
        </div>
      </div>
    </ErpSheetModal>
  );
}

export function MonthlyTargetEditorModal({
  open,
  target,
  onClose,
  onSaved,
}: MonthlyTargetEditorModalProps) {
  const formKey = `${target.year_month}:${target.branches
    .map((branch) => `${branch.branch_id}=${branch.target_amount}`)
    .join(",")}`;

  return (
    <MonthlyTargetEditorForm
      key={formKey}
      open={open}
      target={target}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}
