"use client";

import { CreditCard, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { ErpRouteGuard } from "@/components/erp/shared/ErpRouteGuard";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";

function WorkspaceBillingContent() {
  const { context } = useWorkspaceContext();
  if (!context || !context.tenant) return null;

  const { tenant } = context;
  const quotas = tenant.quotas;

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-wider text-accent">Workspace · Billing &amp; Plan</p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-ink">Subscription &amp; Account Recovery</h1>
        <p className="mt-1 text-xs text-muted">
          Active plan status, entity quotas, and account recovery when in Hard Suspended mode.
        </p>
      </div>

      {tenant.status === "HARD_SUSPENDED" ? (
        <div className="flex items-start gap-3 rounded-2xl border border-danger-border bg-danger-soft p-5 text-xs text-danger-ink">
          <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">Account Hard Suspended</p>
            <p className="mt-1">
              Branch operations are paused. Complete your subscription payment to restore all branches automatically
              with zero data loss.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center gap-2 text-accent">
            <CreditCard className="size-4" aria-hidden />
            <h2 className="font-display text-sm font-semibold text-ink">Current Plan</h2>
          </div>
          <p className="mt-3 font-display text-3xl font-semibold text-ink">{tenant.subscription_tier}</p>
          <p className="mt-1 font-mono text-xs text-muted">
            Status: {tenant.status}
            {tenant.trial_days_left !== null ? ` · Trial: ${tenant.trial_days_left}d remaining` : ""}
          </p>
          <dl className="mt-4 space-y-1.5 border-t border-line pt-3 text-xs">
            <div className="flex justify-between">
              <dt className="text-muted">Business Units</dt>
              <dd className="font-mono text-ink">
                {quotas?.active_business_units ?? 0} / {quotas?.max_business_units ?? "∞"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Active Branches</dt>
              <dd className="font-mono text-ink">
                {quotas?.active_branches ?? 0} / {quotas?.max_branches ?? "∞"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Custom Roles</dt>
              <dd className="font-mono text-ink">{quotas?.can_create_custom_roles ? "Available" : "Locked (Business+)"}</dd>
            </div>
          </dl>
        </section>

        <section className="flex flex-col justify-between rounded-2xl border border-dashed border-line-strong bg-surface/60 p-5 text-xs text-muted">
          <div>
            <h2 className="font-display text-sm font-semibold text-ink">Xendit Checkout &amp; Proration</h2>
            <p className="mt-2 leading-relaxed">
              Automated SaaS invoice payments, plan upgrades, proration with 11% VAT (PPN), and e-Faktur downloads via
              Xendit are coming soon. This page serves as your account recovery route.
            </p>
          </div>
          <div className="mt-4 flex gap-2">
            <Link
              href="/workspace/units"
              className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-bg px-3.5 text-xs font-medium text-ink"
            >
              Manage Units &amp; Branches
            </Link>
            <Link
              href="/profile/security"
              className="inline-flex min-h-9 items-center rounded-lg border border-line-strong bg-bg px-3.5 text-xs font-medium text-ink"
            >
              Account Security
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function WorkspaceBillingPage() {
  return (
    <ErpRouteGuard
      requireTenantAdmin
      deniedMessage="Only Tenant Admins and Co-Admins can access Billing & Plan."
    >
      <WorkspaceBillingContent />
    </ErpRouteGuard>
  );
}

