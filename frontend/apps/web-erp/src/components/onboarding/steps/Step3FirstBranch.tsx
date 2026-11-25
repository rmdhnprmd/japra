"use client";

import { TIMEZONE_OPTIONS } from "../onboardingConstants";
import type { Step3FormState } from "../onboardingTypes";
import {
  ONBOARDING_INPUT_CLASS,
  ONBOARDING_MONO_INPUT_CLASS,
  OnboardingField,
} from "../ui/OnboardingField";
import { OnboardingStepFooter } from "../ui/OnboardingStepFooter";

interface Step3FirstBranchProps {
  values: Step3FormState;
  isPending: boolean;
  onChange: (patch: Partial<Step3FormState>) => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function Step3FirstBranch({
  values,
  isPending,
  onChange,
  onBack,
  onSubmit,
}: Step3FirstBranchProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <OnboardingField label="Nama Cabang Pertama">
          {(id) => (
            <input
              id={id}
              required
              value={values.branchName}
              onChange={(e) => onChange({ branchName: e.target.value })}
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Kode Cabang">
          {(id) => (
            <input
              id={id}
              required
              value={values.branchCode}
              onChange={(e) => onChange({ branchCode: e.target.value.toUpperCase() })}
              className={ONBOARDING_MONO_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Zona Waktu Cabang">
          {(id) => (
            <select
              id={id}
              value={values.branchTimezone}
              onChange={(e) => onChange({ branchTimezone: e.target.value })}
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

        <OnboardingField label="Nomor Telepon Cabang">
          {(id) => (
            <input
              id={id}
              value={values.branchPhone}
              onChange={(e) => onChange({ branchPhone: e.target.value })}
              placeholder="+6221..."
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>
      </div>

      <OnboardingField label="Alamat Cabang">
        {(id) => (
          <input
            id={id}
            value={values.branchAddress}
            onChange={(e) => onChange({ branchAddress: e.target.value })}
            placeholder="Jl. Jend. Sudirman No. 1, Jakarta"
            className={ONBOARDING_INPUT_CLASS}
          />
        )}
      </OnboardingField>

      <label className="flex items-start gap-2.5 rounded-xl border border-line bg-bg/60 p-3.5 text-xs">
        <input
          type="checkbox"
          checked={values.loadSampleData}
          onChange={(e) => onChange({ loadSampleData: e.target.checked })}
          className="mt-0.5"
        />
        <span>
          <strong className="block text-ink">Muat Data Contoh Trial (Sample Data)</strong>
          <span className="text-muted">
            Menambahkan produk, pelanggan, transaksi POS & jurnal contoh bertanda `is_sample_data = true` yang dapat dihapus 1 klik kapan saja selama Trial.
          </span>
        </span>
      </label>

      <OnboardingStepFooter onBack={onBack} isPending={isPending} />
    </form>
  );
}

