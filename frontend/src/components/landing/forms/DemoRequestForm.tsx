"use client";

import { DEMO_FORM_OPTIONS } from "../content/ctaContent";
import { SweepPillCta } from "../primitives/SweepPillCta";
import { SelectField, TextField } from "./FormField";
import { FormStatusBanner } from "./FormStatusBanner";
import { PlanInterestField } from "./PlanInterestField";
import { useDemoRequestForm } from "./useDemoRequestForm";

export function DemoRequestForm() {
  const { values, errors, status, busy, honeyRef, set, onSubmit } = useDemoRequestForm();

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5 sm:grid-cols-2">
      <TextField
        id="full_name"
        label="Full name"
        autoComplete="name"
        value={values.full_name}
        error={errors.full_name}
        onChange={(e) => set("full_name", e.target.value)}
      />
      <TextField
        id="company_name"
        label="Company name"
        autoComplete="organization"
        value={values.company_name}
        error={errors.company_name}
        onChange={(e) => set("company_name", e.target.value)}
      />
      <TextField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        value={values.email}
        error={errors.email}
        onChange={(e) => set("email", e.target.value)}
      />
      <TextField
        id="whatsapp"
        label="WhatsApp / Phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="+62 812-xxxx-xxxx"
        value={values.whatsapp}
        error={errors.whatsapp}
        onChange={(e) => set("whatsapp", e.target.value)}
      />
      <SelectField
        id="branch_count_tier"
        label="Branch count"
        options={DEMO_FORM_OPTIONS.branchCount}
        value={values.branch_count_tier}
        error={errors.branch_count_tier}
        onChange={(e) => set("branch_count_tier", e.target.value)}
      />
      <PlanInterestField
        value={values.plan_interest}
        onChange={(plan) => set("plan_interest", plan)}
      />

      {/* Honeypot */}
      <div aria-hidden inert className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input ref={honeyRef} tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      <div className="flex flex-col gap-4 border-t border-dotted border-line pt-4 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-md font-mono text-[11px] leading-relaxed text-muted">
          By submitting, you agree to our Privacy Policy (UU PDP / GDPR).
        </p>
        <SweepPillCta
          type="submit"
          disabled={busy}
          busy={busy}
          label="Schedule Demo"
          busyLabel="Sending…"
          size="base"
          className="shrink-0"
        />
      </div>

      <FormStatusBanner status={status} />
    </form>
  );
}
