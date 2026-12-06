"use client";

import type { DashboardMonthlyTargetDto } from "@japra/api-contract";
import { useState } from "react";
import { formatIdr } from "@/lib/workspace/formatters";
import { upsertMonthlySalesTargets } from "@/lib/workspace/workspaceClient";
import { ErpAffixedInput } from "../../shared/forms/ErpFormPrimitives";
import { useErpMutation } from "../../shared/hooks/useErpMutation";
import { ErpModalError, ErpModalFooter, ErpModalFrame } from "../../shared/overlays/ErpModalFrame";
import { ErpModal } from "../../shared/overlays/ErpOverlay";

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
  target,
  onClose,
  onSaved,
}: Omit<MonthlyTargetEditorModalProps, "open">) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    buildInitialValues(target.branches),
  );
  const { submitting: isPending, errorMessage: error, setErrorMessage: setError, clearError, runMutation } =
    useErpMutation();

  const totalPreview = target.branches.reduce((sum, branch) => {
    const parsed = parseTargetAmount(values[branch.branch_id] ?? "");
    return sum + (Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
  }, 0);

  async function handleSubmit(event: React.FormEvent) {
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
    <ErpModalFrame
      title="Set Monthly Sales Target"
      titleId="monthly-target-modal-title"
      subtitle={`${target.month_label} · Gross sales target (POS + B2B) per active branch`}
      onClose={onClose}
      closeDisabled={isPending}
      closeIconOnly
      closeLabel="Close modal"
      className="rounded-[20px] p-5"
    >
      <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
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

        <ErpModalError message={error} />

        <ErpModalFooter
          onCancel={onClose}
          submitLabel={isPending ? "Saving..." : "Save Targets"}
          submitting={isPending}
          submitTone="cta"
          bordered={false}
        />
      </form>
    </ErpModalFrame>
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
    <ErpModal
      open={open}
      onClose={onClose}
      ariaLabelledBy="monthly-target-modal-title"
      panelClassName="w-full max-w-lg"
    >
      <MonthlyTargetEditorForm
        key={formKey}
        target={target}
        onClose={onClose}
        onSaved={onSaved}
      />
    </ErpModal>
  );
}
