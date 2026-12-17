"use client";

import type {
  BillingCycle,
  PublicPlanDto,
  WorkspaceBillingCheckoutResponseDto,
} from "@japra/api-contract";
import { CheckCircle2, ExternalLink, ReceiptText } from "lucide-react";
import { useMemo, useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatIdr } from "@/lib/workspace/formatters";
import { initiateWorkspaceBillingCheckout } from "@/lib/workspace/workspaceClient";

interface BillingCheckoutCardProps {
  currentTier: string;
  currentStatus: string;
  activeBranches: number;
  plans: PublicPlanDto[];
  annualDiscountPct: number;
  ppnRate: number;
  initialPlan?: string | null;
  initialCycle?: string | null;
  onBeforeAction: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSuccess: (message: string, response: WorkspaceBillingCheckoutResponseDto) => Promise<void> | void;
}

export function BillingCheckoutCard({
  currentTier,
  currentStatus,
  activeBranches,
  plans,
  annualDiscountPct,
  ppnRate,
  initialPlan,
  initialCycle,
  onBeforeAction,
  onError,
  onSuccess,
}: BillingCheckoutCardProps) {
  const defaultPlan = useMemo<"BASIC" | "BUSINESS">(() => {
    const normalized = (initialPlan ?? "").toUpperCase();
    if (normalized === "BASIC" || normalized === "BUSINESS") {
      return normalized;
    }
    return currentTier.toUpperCase() === "BASIC" && currentStatus === "ACTIVE"
      ? "BASIC"
      : "BUSINESS";
  }, [currentStatus, currentTier, initialPlan]);

  const defaultCycle = useMemo<BillingCycle>(() => {
    return (initialCycle ?? "").toUpperCase() === "ANNUAL" ? "ANNUAL" : "MONTHLY";
  }, [initialCycle]);

  const [selectedPlan, setSelectedPlan] = useState<"BASIC" | "BUSINESS">(defaultPlan);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(defaultCycle);
  const [branchCount, setBranchCount] = useState<number>(Math.max(1, activeBranches));
  const [submitting, setSubmitting] = useState(false);
  const [latestCheckout, setLatestCheckout] = useState<WorkspaceBillingCheckoutResponseDto | null>(
    null,
  );

  const selfServePlans = useMemo(() => {
    const filtered = plans.filter((p) => p.code === "BASIC" || p.code === "BUSINESS");
    if (filtered.length > 0) return filtered;
    return [
      {
        id: "basic",
        code: "BASIC",
        name: "Basic",
        monthly_price_per_branch: 299000,
        annual_effective_monthly_per_branch: 254150,
        max_branches: 4,
        max_business_units: 2,
        max_pos_devices_per_branch: 2,
        included_modules: ["POS"],
        self_serve_checkout_enabled: true,
      },
      {
        id: "business",
        code: "BUSINESS",
        name: "Business",
        monthly_price_per_branch: 649000,
        annual_effective_monthly_per_branch: 551650,
        max_branches: 9,
        max_business_units: 3,
        max_pos_devices_per_branch: 5,
        included_modules: [
          "POS",
          "MANUFACTURING_BOM_WO",
          "PROJECTS",
          "CRM",
          "ASSET_MAINTENANCE",
          "SALES_CHANNELS",
        ],
        self_serve_checkout_enabled: true,
      },
    ] satisfies PublicPlanDto[];
  }, [plans]);

  const activePlanObj =
    selfServePlans.find((p) => p.code === selectedPlan) ?? selfServePlans[0];

  const effectiveBranches = Math.max(activeBranches || 1, branchCount);
  const monthlyRate = activePlanObj?.monthly_price_per_branch ?? 649000;
  const subtotal =
    billingCycle === "ANNUAL"
      ? Math.round(monthlyRate * effectiveBranches * 12 * ((100 - annualDiscountPct) / 100))
      : Math.round(monthlyRate * effectiveBranches);
  const taxPpn = Math.round(subtotal * ppnRate);
  const totalAmount = subtotal + taxPpn;

  async function handleCheckoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeAction();
    setSubmitting(true);
    try {
      const res = await initiateWorkspaceBillingCheckout({
        plan_code: selectedPlan,
        billing_cycle: billingCycle,
        branch_count: effectiveBranches,
      });

      if (!res.ok) {
        onError(res.data, "Unable to initiate Xendit subscription checkout.");
        return;
      }

      setLatestCheckout(res.data);
      await onSuccess(
        `Invoice ${res.data.invoice.invoice_number} created. Complete payment via Xendit to activate ${res.data.invoice.plan_code}.`,
        res.data,
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ErpFormSectionCard
      icon={ReceiptText}
      iconClassName="text-accent"
      title="Self-Service Xendit Checkout"
      description="Upgrade from Trial, switch plans, or renew your subscription with automated 11% PPN & instant activation."
      className="flex flex-col justify-between lg:col-span-5"
      actions={
        <ErpStatusBadge tone="mint" className="shrink-0 font-medium">
          Live Xendit
        </ErpStatusBadge>
      }
    >
      <form onSubmit={handleCheckoutSubmit} className="mt-4 flex flex-1 flex-col justify-between space-y-4">
        <div className="space-y-4">
          <div className="inline-flex rounded-xl border border-line bg-surface-2/60 p-1 text-xs">
            <button
              type="button"
              onClick={() => setBillingCycle("MONTHLY")}
              className={`rounded-lg px-3 py-1.5 font-medium transition ${
                billingCycle === "MONTHLY" ? "bg-ink text-canvas" : "text-muted hover:text-ink"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("ANNUAL")}
              className={`rounded-lg px-3 py-1.5 font-medium transition ${
                billingCycle === "ANNUAL" ? "bg-ink text-canvas" : "text-muted hover:text-ink"
              }`}
            >
              Annual (-{annualDiscountPct}%)
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {selfServePlans.map((plan) => {
              const isSelected = selectedPlan === plan.code;
              const price =
                billingCycle === "ANNUAL"
                  ? plan.annual_effective_monthly_per_branch
                  : plan.monthly_price_per_branch;
              return (
                <button
                  key={plan.code}
                  type="button"
                  onClick={() => setSelectedPlan(plan.code as "BASIC" | "BUSINESS")}
                  className={`rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? "border-accent bg-accent/5 ring-1 ring-accent"
                      : "border-line bg-surface-2/40 hover:border-line-strong"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">{plan.name}</span>
                    {isSelected ? (
                      <CheckCircle2 className="size-3.5 text-accent" aria-hidden />
                    ) : null}
                  </div>
                  <p className="mt-1 font-mono text-xs font-semibold text-ink">
                    {formatIdr(price)}
                    <span className="font-normal text-muted">/br/mo</span>
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-muted">
                    Up to {plan.max_branches ?? "∞"} branches
                  </p>
                </button>
              );
            })}
          </div>

          <ErpFormField
            htmlFor="billing-branch-count"
            label={`Billed Branches (min ${Math.max(1, activeBranches)} active)`}
            size="compact"
          >
            <ErpInput
              id="billing-branch-count"
              type="number"
              min={Math.max(1, activeBranches)}
              max={activePlanObj?.max_branches ?? 500}
              value={effectiveBranches}
              onChange={(e) => setBranchCount(Math.max(1, Number(e.target.value) || 1))}
            />
          </ErpFormField>

          <dl className="divide-y divide-line rounded-xl border border-line bg-surface-2/40 text-xs">
            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
              <dt className="text-muted">Subtotal ({billingCycle.toLowerCase()})</dt>
              <dd className="font-mono font-medium text-ink">{formatIdr(subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
              <dt className="text-muted">VAT / PPN ({Math.round(ppnRate * 100)}%)</dt>
              <dd className="font-mono font-medium text-ink">{formatIdr(taxPpn)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <dt className="font-semibold text-ink">Total Payable</dt>
              <dd className="font-mono text-sm font-semibold text-ink">{formatIdr(totalAmount)}</dd>
            </div>
          </dl>

          {latestCheckout?.checkout_url ? (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-3 text-xs text-emerald-950">
              <p className="font-semibold">
                Invoice {latestCheckout.invoice.invoice_number} ready
              </p>
              <a
                href={latestCheckout.checkout_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 font-medium text-canvas"
              >
                <span>Open Xendit Checkout</span>
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </div>
          ) : null}
        </div>

        <div className="border-t border-line pt-4">
          <ErpButton type="submit" disabled={submitting} className="w-full justify-center">
            {submitting
              ? "Creating Xendit Invoice..."
              : currentStatus === "TRIAL"
                ? `Upgrade to ${activePlanObj?.name ?? selectedPlan}`
                : `Pay ${formatIdr(totalAmount)} via Xendit`}
          </ErpButton>
        </div>
      </form>
    </ErpFormSectionCard>
  );
}
