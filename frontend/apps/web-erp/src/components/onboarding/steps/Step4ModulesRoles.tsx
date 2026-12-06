"use client";

import type { BusinessUnitType } from "@japra/api-contract";
import { Check, Lock, Sparkles, Users } from "lucide-react";
import { BUSINESS_UNIT_OPTIONS, UNIT_CATALOG_MAP } from "../onboardingConstants";
import type { Step4FormState } from "../onboardingTypes";
import { OnboardingStepFooter } from "../ui/OnboardingStepFooter";

interface Step4ModulesRolesProps {
  unitType: BusinessUnitType;
  values: Step4FormState;
  totalSteps: number;
  isPending: boolean;
  onChange: (patch: Partial<Step4FormState>) => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function Step4ModulesRoles({
  unitType,
  values,
  totalSteps,
  isPending,
  onChange,
  onBack,
  onSubmit,
}: Step4ModulesRolesProps) {
  const catalog = UNIT_CATALOG_MAP[unitType] ?? UNIT_CATALOG_MAP.RETAIL;
  const unitMeta =
    BUSINESS_UNIT_OPTIONS.find((u) => u.code === unitType) ?? BUSINESS_UNIT_OPTIONS[0];
  const allAddons = [...catalog.defaultAddons, ...catalog.optionalAddons];

  function toggleAddon(code: string) {
    const exists = values.enabledAddons.includes(code);
    const nextAddons = exists
      ? values.enabledAddons.filter((item) => item !== code)
      : [...values.enabledAddons, code];

    let nextRoles = values.activeRoles;
    if (code === "POS" && !exists && !nextRoles.includes("CASHIER")) {
      nextRoles = [...nextRoles, "CASHIER"];
    }

    onChange({ enabledAddons: nextAddons, activeRoles: nextRoles });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3.5">
      {/* Core ERP Modules & Active Branch Roles side-by-side */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-bg/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-ink">
              Core modules · {unitMeta.title}
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-positive">
              <Lock className="size-2.5" aria-hidden />
              Always On ({catalog.coreModules.length})
            </span>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {catalog.coreModules.map((mod) => (
              <span
                key={mod.code}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2 py-1 text-[11.5px] font-medium text-ink"
              >
                <Check className="size-3 text-positive" aria-hidden />
                <span>{mod.label}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-bg/60 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink">
              <Users className="size-3.5 text-accent" aria-hidden />
              <span>Active branch roles ({values.activeRoles.length})</span>
            </span>
            <span className="font-mono text-[10px] text-muted">RBAC &amp; SoD ready</span>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {catalog.defaultRoles.map((role) => (
              <span
                key={role.code}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2 py-1 text-[11.5px] font-medium text-ink"
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: role.colorVar }}
                  aria-hidden
                />
                <span>{role.label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Add-on Modules */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-semibold text-ink">
            Add-on modules
          </span>
          <span className="font-mono text-[10px] text-muted">
            Click to toggle
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {allAddons.map((addon) => {
            const enabled = values.enabledAddons.includes(addon.code);
            const isDefault = catalog.defaultAddons.some((d) => d.code === addon.code);
            return (
              <button
                key={addon.code}
                type="button"
                aria-pressed={enabled}
                onClick={() => toggleAddon(addon.code)}
                className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                  enabled
                    ? "border-accent bg-accent-soft/35 ring-1 ring-accent/25"
                    : "border-line bg-bg/60 hover:border-line-strong"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-[13px] font-semibold text-ink">
                    {addon.label}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                      enabled
                        ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                        : "bg-surface-2 text-muted"
                    }`}
                  >
                    {enabled ? "ACTIVE" : isDefault ? "DEFAULT" : "OPTIONAL"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-muted">{addon.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {totalSteps === 6 ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent/35 bg-tint-lavender/45 px-3 py-2 text-[11.5px] text-[var(--tint-ink-lavender)]">
          <Sparkles className="size-3.5 shrink-0 text-accent" aria-hidden />
          <span>
            <strong>1-Approver Fast Setup:</strong> Skips Step 5 and sets default IDR 10M / IDR 50M
            approval limits automatically.
          </span>
        </div>
      ) : null}

      <OnboardingStepFooter
        onBack={onBack}
        isPending={isPending}
        submitLabel="Save & Continue"
      />
    </form>
  );
}
