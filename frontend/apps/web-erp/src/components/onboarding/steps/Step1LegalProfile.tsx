"use client";

import type { EntityType } from "@japra/api-contract";
import { ENTITY_TYPE_OPTIONS, TIMEZONE_OPTIONS } from "../onboardingConstants";
import type { Step1FormState } from "../onboardingTypes";
import {
  ONBOARDING_INPUT_CLASS,
  ONBOARDING_MONO_INPUT_CLASS,
  OnboardingField,
} from "../ui/OnboardingField";
import { OnboardingStepFooter } from "../ui/OnboardingStepFooter";

interface Step1LegalProfileProps {
  values: Step1FormState;
  isPending: boolean;
  onEntityChange: (nextEntity: EntityType) => void;
  onChange: (patch: Partial<Step1FormState>) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function Step1LegalProfile({
  values,
  isPending,
  onEntityChange,
  onChange,
  onSubmit,
}: Step1LegalProfileProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {ENTITY_TYPE_OPTIONS.map(({ type, subtitle }) => (
          <button
            key={type}
            type="button"
            onClick={() => onEntityChange(type)}
            className={`rounded-xl border p-3.5 text-left transition-colors ${
              values.entityType === type
                ? "border-accent bg-accent/10"
                : "border-line bg-bg/60 hover:border-line-strong"
            }`}
          >
            <p className="font-display text-sm font-semibold text-ink">{type}</p>
            <p className="mt-1 text-[11px] text-muted">{subtitle}</p>
          </button>
        ))}
      </div>

      {values.entityType === "UMKM" ? (
        <label className="flex items-start gap-2.5 rounded-xl border border-line bg-bg/60 p-3.5 text-xs">
          <input
            type="checkbox"
            checked={values.isSingleApprover}
            onChange={(e) => onChange({ isSingleApprover: e.target.checked })}
            className="mt-0.5"
          />
          <span>
            <strong className="block text-ink">
              Saya mengelola transaksi cabang sendiri (1-Approver Fast Setup)
            </strong>
            <span className="text-muted">
              Melewati Step 5 otomatis dengan Batas Manajer Rp 10.000.000 & Hard Cap Rp 50.000.000.
            </span>
          </span>
        </label>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <OnboardingField label="Legal Company Name">
          {(id) => (
            <input
              id={id}
              required
              value={values.legalName}
              onChange={(e) => onChange({ legalName: e.target.value })}
              placeholder="PT Kopi Nusantara Sejahtera"
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Brand / Display Name">
          {(id) => (
            <input
              id={id}
              required
              value={values.displayName}
              onChange={(e) => onChange({ displayName: e.target.value })}
              placeholder="Kopi Nusantara"
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Workspace URL Slug">
          {(id) => (
            <input
              id={id}
              required
              value={values.slug}
              onChange={(e) => onChange({ slug: e.target.value.toLowerCase() })}
              placeholder="kopi-nusantara"
              className={ONBOARDING_MONO_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Default Timezone">
          {(id) => (
            <select
              id={id}
              value={values.defaultTimezone}
              onChange={(e) => onChange({ defaultTimezone: e.target.value })}
              className={ONBOARDING_INPUT_CLASS}
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          )}
        </OnboardingField>

        <OnboardingField label="Tenant Admin Online PIN (min. 6 digits)">
          {(id) => (
            <input
              id={id}
              required
              type="password"
              inputMode="numeric"
              pattern="\d{6,8}"
              value={values.onlinePin}
              onChange={(e) => onChange({ onlinePin: e.target.value })}
              placeholder="6 digit numerik"
              className={ONBOARDING_MONO_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Auditor Email (Opsional saat Trial)">
          {(id) => (
            <input
              id={id}
              type="email"
              value={values.auditorEmail}
              onChange={(e) => onChange({ auditorEmail: e.target.value })}
              placeholder="auditor@eksternal.co.id"
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>
      </div>

      <OnboardingField label="NPWP (Opsional, dienkripsi di Tax Vault)">
        {(id) => (
          <input
            id={id}
            value={values.npwp}
            onChange={(e) => onChange({ npwp: e.target.value })}
            placeholder="01.234.567.8-901.000"
            className={ONBOARDING_MONO_INPUT_CLASS}
          />
        )}
      </OnboardingField>

      <OnboardingStepFooter isPending={isPending} />
    </form>
  );
}

