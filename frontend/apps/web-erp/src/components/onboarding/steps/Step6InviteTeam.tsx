"use client";

import { BRANCH_ROLE_OPTIONS } from "../onboardingConstants";
import type { InviteAuthMode, Step6FormState } from "../onboardingTypes";
import {
  ONBOARDING_INPUT_CLASS,
  ONBOARDING_MONO_INPUT_CLASS,
  OnboardingField,
} from "../ui/OnboardingField";
import { OnboardingStepFooter } from "../ui/OnboardingStepFooter";

interface Step6InviteTeamProps {
  values: Step6FormState;
  isPending: boolean;
  onChange: (patch: Partial<Step6FormState>) => void;
  onBack: () => void;
  onSubmit: (skip: boolean) => void;
}

export function Step6InviteTeam({
  values,
  isPending,
  onChange,
  onBack,
  onSubmit,
}: Step6InviteTeamProps) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <OnboardingField label="Nama Staf (Opsional)">
          {(id) => (
            <input
              id={id}
              value={values.inviteName}
              onChange={(e) => onChange({ inviteName: e.target.value })}
              placeholder="Siti Kasir"
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Metode Login">
          {(id) => (
            <select
              id={id}
              value={values.inviteAuthMode}
              onChange={(e) => onChange({ inviteAuthMode: e.target.value as InviteAuthMode })}
              className={ONBOARDING_INPUT_CLASS}
            >
              <option value="staff_id">Staff ID / PIN (Kasir & Gudang)</option>
              <option value="email">Work Email (Manajer / Back-Office)</option>
            </select>
          )}
        </OnboardingField>

        {values.inviteAuthMode === "email" ? (
          <OnboardingField label="Work Email">
            {(id) => (
              <input
                id={id}
                type="email"
                value={values.inviteEmail}
                onChange={(e) => onChange({ inviteEmail: e.target.value })}
                placeholder="manajer@kopinusantara.co.id"
                className={ONBOARDING_INPUT_CLASS}
              />
            )}
          </OnboardingField>
        ) : (
          <>
            <OnboardingField label="Staff ID">
              {(id) => (
                <input
                  id={id}
                  value={values.inviteStaffId}
                  onChange={(e) => onChange({ inviteStaffId: e.target.value.toUpperCase() })}
                  className={ONBOARDING_MONO_INPUT_CLASS}
                />
              )}
            </OnboardingField>

            <OnboardingField label="PIN POS (6 Digit)">
              {(id) => (
                <input
                  id={id}
                  value={values.invitePosPin}
                  onChange={(e) => onChange({ invitePosPin: e.target.value })}
                  className={ONBOARDING_MONO_INPUT_CLASS}
                />
              )}
            </OnboardingField>
          </>
        )}

        <OnboardingField label="Peran Cabang">
          {(id) => (
            <select
              id={id}
              value={values.inviteRole}
              onChange={(e) => onChange({ inviteRole: e.target.value })}
              className={ONBOARDING_INPUT_CLASS}
            >
              {BRANCH_ROLE_OPTIONS.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </select>
          )}
        </OnboardingField>
      </div>

      <OnboardingStepFooter
        onBack={onBack}
        isPending={isPending}
        submitType="button"
        submitLabel="Save & Continue"
        onSubmitClick={() => onSubmit(false)}
        secondaryAction={
          <button
            type="button"
            disabled={isPending}
            onClick={() => onSubmit(true)}
            className="inline-flex min-h-10 items-center rounded-lg border border-line-strong px-4 text-xs font-medium text-muted hover:text-ink"
          >
            Skip & Invite Later
          </button>
        }
      />
    </div>
  );
}

