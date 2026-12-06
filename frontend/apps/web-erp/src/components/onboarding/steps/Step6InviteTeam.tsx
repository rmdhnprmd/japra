"use client";

import { Eye, KeyRound, Mail, ShieldCheck } from "lucide-react";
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
  const activeRoleMeta =
    BRANCH_ROLE_OPTIONS.find((r) => r.value === values.inviteRole) ?? BRANCH_ROLE_OPTIONS[0];

  function handleRoleChange(nextRole: string) {
    const meta = BRANCH_ROLE_OPTIONS.find((r) => r.value === nextRole);
    const nextAuthMode: InviteAuthMode =
      meta && !meta.nonEmailAllowed ? "email" : values.inviteAuthMode;
    onChange({ inviteRole: nextRole, inviteAuthMode: nextAuthMode });
  }

  return (
    <div className="space-y-3.5">
      {/* Role & Name */}
      <div className="grid gap-3 sm:grid-cols-2">
        <OnboardingField label="Full name" hint="Optional if skipping">
          {(id) => (
            <input
              id={id}
              value={values.inviteName}
              onChange={(e) => onChange({ inviteName: e.target.value })}
              placeholder="Siti Rahmawati"
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <OnboardingField label="Branch role">
          {(id) => (
            <select
              id={id}
              value={values.inviteRole}
              onChange={(e) => handleRoleChange(e.target.value)}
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

      {/* Segmented Login Method Cards */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-ink">Sign-in method</span>
          <span className="font-mono text-[10px] text-muted">{activeRoleMeta.authHint}</span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            disabled={!activeRoleMeta.nonEmailAllowed}
            onClick={() => onChange({ inviteAuthMode: "staff_id" })}
            className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              values.inviteAuthMode === "staff_id"
                ? "border-accent bg-accent-soft/35 ring-1 ring-accent/25"
                : "border-line bg-bg/60 hover:border-line-strong"
            }`}
          >
            <KeyRound className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <div>
              <p className="text-xs font-semibold text-ink">Staff ID + 6-Digit PIN</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                Quick shift sign-in for Cashiers and Warehouse Staff. No email required.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChange({ inviteAuthMode: "email" })}
            className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
              values.inviteAuthMode === "email"
                ? "border-accent bg-accent-soft/35 ring-1 ring-accent/25"
                : "border-line bg-bg/60 hover:border-line-strong"
            }`}
          >
            <Mail className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <div>
              <p className="text-xs font-semibold text-ink">Work Email</p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                Required for Branch Managers and Accountants receiving approval alerts.
              </p>
            </div>
          </button>
        </div>
      </div>

      {values.inviteAuthMode === "email" ? (
        <OnboardingField label="Work email" hint="1 Email = 1 Tenant">
          {(id) => (
            <input
              id={id}
              type="email"
              value={values.inviteEmail}
              onChange={(e) => onChange({ inviteEmail: e.target.value })}
              placeholder="manager@kopinusantara.co.id"
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <OnboardingField label="Staff ID" hint="Paired with workspace slug">
            {(id) => (
              <input
                id={id}
                value={values.inviteStaffId}
                onChange={(e) => onChange({ inviteStaffId: e.target.value.toUpperCase() })}
                placeholder="CASHIER-01"
                className={ONBOARDING_MONO_INPUT_CLASS}
              />
            )}
          </OnboardingField>

          <OnboardingField label="6-digit POS PIN" hint="Changed on first sign-in">
            {(id) => (
              <input
                id={id}
                inputMode="numeric"
                maxLength={6}
                value={values.invitePosPin}
                onChange={(e) => onChange({ invitePosPin: e.target.value.replace(/\D/g, "") })}
                placeholder="123456"
                className={ONBOARDING_MONO_INPUT_CLASS}
              />
            )}
          </OnboardingField>
        </div>
      )}

      {/* Sandbox Role Preview Callout */}
      <div className="flex items-start gap-2.5 rounded-xl border border-line bg-bg/60 px-3.5 py-2.5 text-xs">
        <Eye className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
        <div className="space-y-0.5">
          <p className="font-semibold text-ink">
            Testing solo? Use Sandbox Role Preview
          </p>
          <p className="text-[11px] leading-snug text-muted">
            Click <strong>Skip &amp; Invite Later</strong> to test every branch role—including
            virtual register <code className="font-mono text-ink">SANDBOX-POS-01</code>—from your
            top bar.
          </p>
        </div>
      </div>

      <OnboardingStepFooter
        onBack={onBack}
        isPending={isPending}
        submitType="button"
        submitLabel="Send Invite & Continue"
        onSubmitClick={() => onSubmit(false)}
        secondaryAction={
          <button
            type="button"
            disabled={isPending}
            onClick={() => onSubmit(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-[12.5px] font-medium text-muted transition-colors hover:border-muted hover:text-ink disabled:opacity-50"
          >
            <ShieldCheck className="size-3.5 text-positive" aria-hidden />
            <span>Skip &amp; Invite Later</span>
          </button>
        }
      />
    </div>
  );
}
