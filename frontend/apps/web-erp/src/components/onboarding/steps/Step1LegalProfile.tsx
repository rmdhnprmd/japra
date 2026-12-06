"use client";

import type { EntityType } from "@japra/api-contract";
import { Eye, EyeOff, Lock, ShieldCheck, Zap } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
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

function slugifyDisplayName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function Step1LegalProfile({
  values,
  isPending,
  onEntityChange,
  onChange,
  onSubmit,
}: Step1LegalProfileProps) {
  const [showOnlinePin, setShowOnlinePin] = useState(false);

  function handleDisplayNameChange(nextDisplay: string) {
    const currentAutoSlug = slugifyDisplayName(values.displayName);
    const shouldSyncSlug = !values.slug || values.slug === currentAutoSlug;
    onChange({
      displayName: nextDisplay,
      ...(shouldSyncSlug ? { slug: slugifyDisplayName(nextDisplay) } : {}),
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3.5">
      {/* Legal Entity & SoD Profile Selector */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-ink">
            Legal entity &amp; approval profile
          </span>
          <span className="font-mono text-[10px] text-muted">
            {values.entityType === "PT"
              ? "PT locks Strict SoD"
              : "Sets your approval workflow"}
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          {ENTITY_TYPE_OPTIONS.map(({ type, label, subtitle, badge, description }) => {
            const selected = values.entityType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => onEntityChange(type)}
                aria-pressed={selected}
                className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                  selected
                    ? "border-accent bg-accent-soft/35 ring-1 ring-accent/25"
                    : "border-line bg-bg/60 hover:border-line-strong hover:bg-surface-2/50"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-display text-[13.5px] font-semibold text-ink">{type}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${
                        selected
                          ? "bg-tint-lavender text-[var(--tint-ink-lavender)]"
                          : "bg-surface-2 text-muted"
                      }`}
                    >
                      {badge}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] font-medium text-ink/90">{label}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted">{description}</p>
                </div>

                <div className="mt-2 flex items-center gap-1.5 border-t border-line/70 pt-1.5 font-mono text-[10px] text-accent">
                  {type === "PT" ? (
                    <Lock className="size-3 shrink-0" aria-hidden />
                  ) : (
                    <ShieldCheck className="size-3 shrink-0" aria-hidden />
                  )}
                  <span>{subtitle}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* UMKM 1-Approver Fast Setup toggle */}
      {values.entityType === "UMKM" ? (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-bg/60 px-3 py-2.5 text-xs transition-colors hover:border-line-strong">
          <input
            type="checkbox"
            checked={values.isSingleApprover}
            onChange={(e) => onChange({ isSingleApprover: e.target.checked })}
            className="mt-0.5 size-4 shrink-0 rounded border-line-strong accent-[var(--accent)]"
          />
          <span className="space-y-0.5">
            <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">
              <span>I approve branch transactions myself (1-Approver Fast Setup)</span>
              <span className="inline-flex items-center gap-1 rounded bg-tint-mint px-1.5 py-0.5 font-mono text-[10px] text-[var(--tint-ink-mint)]">
                <Zap className="size-2.5" aria-hidden />
                Skips Step 5
              </span>
            </span>
            <span className="block text-[11px] leading-snug text-muted">
              Sets a default <span className="font-mono text-ink">IDR 10M</span> manager limit and{" "}
              <span className="font-mono text-ink">IDR 50M</span> hard cap. Uncheck if a Branch
              Manager approves transactions.
            </span>
          </span>
        </label>
      ) : null}

      {/* Company Identity & Workspace Slug */}
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        <OnboardingField label="Legal company name" hint="Registered">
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

        <OnboardingField label="Brand name" hint="On receipts">
          {(id) => (
            <input
              id={id}
              required
              value={values.displayName}
              onChange={(e) => handleDisplayNameChange(e.target.value)}
              placeholder="Kopi Nusantara"
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>

        <div className="sm:col-span-2 md:col-span-1">
          <OnboardingField label="Workspace slug" hint="Staff sign-in">
            {(id) => (
              <div className="flex h-10 overflow-hidden rounded-lg border border-line-strong bg-surface transition-colors focus-within:border-accent">
                <span className="inline-flex shrink-0 items-center border-r border-line bg-surface-2 px-2 font-mono text-[11px] text-muted">
                  japra.com/
                </span>
                <input
                  id={id}
                  required
                  value={values.slug}
                  onChange={(e) =>
                    onChange({
                      slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                    })
                  }
                  placeholder="kopi-nusantara"
                  className="h-full w-full min-w-0 bg-transparent px-2.5 font-mono text-[13px] text-ink placeholder:text-muted/65 focus:outline-none"
                />
              </div>
            )}
          </OnboardingField>
        </div>
      </div>

      {/* Security, Timezone & Optional Details */}
      <div className="grid gap-3 sm:grid-cols-2">
        <OnboardingField label="Default timezone">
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

        <OnboardingField label="Admin Online PIN" hint="6–8 digits">
          {(id) => (
            <div className="relative">
              <input
                id={id}
                required
                type={showOnlinePin ? "text" : "password"}
                inputMode="numeric"
                pattern="\d{6,8}"
                maxLength={8}
                value={values.onlinePin}
                onChange={(e) => onChange({ onlinePin: e.target.value.replace(/\D/g, "") })}
                placeholder="6-digit security PIN"
                className={cn(ONBOARDING_MONO_INPUT_CLASS, "pr-10")}
              />
              <button
                type="button"
                onClick={() => setShowOnlinePin((prev) => !prev)}
                aria-label={showOnlinePin ? "Hide PIN" : "Show PIN"}
                aria-pressed={showOnlinePin}
                className="absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              >
                {showOnlinePin ? (
                  <EyeOff className="size-4" aria-hidden />
                ) : (
                  <Eye className="size-4" aria-hidden />
                )}
              </button>
            </div>
          )}
        </OnboardingField>

        <OnboardingField label="Tax ID (NPWP)" hint="Optional · Tax Vault">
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

        <OnboardingField label="Auditor email" hint="Optional during Trial">
          {(id) => (
            <input
              id={id}
              type="email"
              value={values.auditorEmail}
              onChange={(e) => onChange({ auditorEmail: e.target.value })}
              placeholder="auditor@external-firm.com"
              className={ONBOARDING_INPUT_CLASS}
            />
          )}
        </OnboardingField>
      </div>

      <OnboardingStepFooter isPending={isPending} submitLabel="Save & Continue" />
    </form>
  );
}
