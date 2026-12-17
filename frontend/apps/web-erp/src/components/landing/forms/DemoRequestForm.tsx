"use client";

import { TurnstileWidget } from "@/components/shared/TurnstileWidget";
import { DEMO_FORM_OPTIONS } from "../content/ctaContent";
import { SweepPillCta } from "../primitives/SweepPillCta";
import {
  BRANCH_COUNT_NODES,
  DEMO_TEXT_FIELDS,
  LEFT_CELL_BORDERS,
  RIGHT_CELL_BORDERS,
  RIGHT_CELL_NODES,
} from "./demoFormConfig";
import { SelectField, TextField } from "./FormField";
import { FormStatusBanner } from "./FormStatusBanner";
import { PlanInterestField } from "./PlanInterestField";
import { useDemoRequestForm } from "./useDemoRequestForm";

export function DemoRequestForm() {
  const { values, errors, status, busy, honeyRef, set, handleTurnstileToken, onSubmit } =
    useDemoRequestForm();

  return (
    <form onSubmit={onSubmit} noValidate className="flex h-full flex-col lg:contents">
      <div className="grid flex-1 sm:grid-cols-2 lg:row-start-1 lg:row-span-2">
        {DEMO_TEXT_FIELDS.map(({ id, ...field }) => (
          <TextField
            key={id}
            id={id}
            {...field}
            value={values[id]}
            error={errors[id]}
            onChange={(e) => set(id, e.target.value)}
          />
        ))}
        <SelectField
          id="branch_count_tier"
          label="Branch count"
          options={DEMO_FORM_OPTIONS.branchCount}
          cellClassName={LEFT_CELL_BORDERS}
          nodes={BRANCH_COUNT_NODES}
          value={values.branch_count_tier}
          error={errors.branch_count_tier}
          onChange={(e) => set("branch_count_tier", e.target.value)}
        />
        <PlanInterestField
          value={values.plan_interest}
          onChange={(plan) => set("plan_interest", plan)}
          cellClassName={RIGHT_CELL_BORDERS}
          nodes={RIGHT_CELL_NODES}
        />
      </div>

      {/* Honeypot */}
      <div aria-hidden inert className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input ref={honeyRef} tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      <div className="space-y-4 px-5 py-4 sm:px-6 sm:py-5 lg:row-start-3">
        <div>
          <TurnstileWidget disabled={busy} onTokenChange={handleTurnstileToken} />
          {errors.turnstile_token ? (
            <p className="mt-1.5 font-mono text-[11px] text-[var(--tint-ink-peach)]">
              {errors.turnstile_token}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-md font-mono text-[11px] leading-relaxed text-[var(--nc-muted)]">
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
      </div>
    </form>
  );
}
