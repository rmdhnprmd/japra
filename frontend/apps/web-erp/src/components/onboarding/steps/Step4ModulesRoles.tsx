"use client";

import type { BusinessUnitType } from "@japra/api-contract";
import type { Step4FormState } from "../onboardingTypes";
import { OnboardingStepFooter } from "../ui/OnboardingStepFooter";

interface Step4ModulesRolesProps {
  unitType: BusinessUnitType;
  values: Step4FormState;
  totalSteps: number;
  isPending: boolean;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function Step4ModulesRoles({
  unitType,
  values,
  totalSteps,
  isPending,
  onBack,
  onSubmit,
}: Step4ModulesRolesProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="rounded-xl border border-line bg-bg/60 p-4 text-xs">
        <p className="font-semibold text-ink">Modul & Peran Aktif untuk {unitType}</p>
        <p className="mt-1 text-muted">
          Add-on aktif:{" "}
          <span className="font-mono text-ink">{values.enabledAddons.join(", ") || "None"}</span>
        </p>
        <p className="mt-1 text-muted">
          Peran cabang aktif:{" "}
          <span className="font-mono text-ink">{values.activeRoles.join(", ")}</span>
        </p>
      </div>

      <OnboardingStepFooter
        onBack={onBack}
        isPending={isPending}
        submitLabel={totalSteps === 6 ? "Continue (Auto-Skip Step 5)" : "Continue"}
      />
    </form>
  );
}

