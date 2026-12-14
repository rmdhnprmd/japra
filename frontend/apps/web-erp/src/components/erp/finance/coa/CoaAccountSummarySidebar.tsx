"use client";

import type { CoaAccountType } from "@japra/api-contract";
import {
  Building2,
  Landmark,
  Package,
  PieChart,
  Plus,
  Receipt,
  Scale,
  TrendingUp,
} from "lucide-react";
import {
  COA_ACCOUNT_TYPE_META,
  type CoaAccountFormValues,
  type CoaAccountReadiness,
} from "@/components/erp/finance/coa/coaAccountFormUtils";
import { COA_ROUTES } from "@/components/erp/finance/coa/coaUtils";
import {
  ErpDossierRail,
  type ErpDossierSpecRow,
} from "@/components/erp/shared/documents/ErpDossierRail";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { cn } from "@/lib/utils";

const COA_TYPE_ICON: Record<CoaAccountType, typeof Landmark> = {
  ASSET: Landmark,
  LIABILITY: Scale,
  EQUITY: PieChart,
  REVENUE: TrendingUp,
  COGS: Package,
  EXPENSE: Receipt,
};

interface CoaAccountSummarySidebarProps {
  values: CoaAccountFormValues;
  branchLabel?: string;
  readiness: CoaAccountReadiness;
  submitting: boolean;
}

/**
 * Live sticky dossier rail previewing the Chart of Accounts classification,
 * code, operating scope, and registration readiness before creation.
 */
export function CoaAccountSummarySidebar({
  values,
  branchLabel,
  readiness,
  submitting,
}: CoaAccountSummarySidebarProps) {
  const typeMeta = COA_ACCOUNT_TYPE_META[values.accountType];
  const TypeIcon = COA_TYPE_ICON[values.accountType];

  const trimmedCode = values.code.trim();
  const subtitle = [trimmedCode || "No code", typeMeta.label].join(" · ");

  const rows: ErpDossierSpecRow[] = [
    {
      label: "Account Code",
      value: trimmedCode || "—",
      mono: true,
    },
    {
      label: "Account Type",
      value: typeMeta.label,
    },
    {
      label: "Normal Balance",
      value: typeMeta.normalBalanceLabel,
    },
    {
      label: "Scope",
      value: values.branchScoped
        ? branchLabel || "Active Branch"
        : "Tenant-wide",
    },
    {
      label: "Inter-Branch Clearing",
      value: values.isClearing ? "Yes (Auto-eliminated)" : "No",
    },
  ];

  return (
    <ErpDossierRail
      leadingVisual={
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          <TypeIcon className="size-4" strokeWidth={1.75} aria-hidden />
        </span>
      }
      entityName={values.name}
      untitledLabel="Untitled Account"
      subtitle={subtitle}
      statusLabel="Registration Status"
      ready={readiness.isReady}
      readyText="Ready to create"
      completedRequired={readiness.completedRequired}
      totalRequired={readiness.totalRequired}
      highlight={
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11.5px] font-medium text-muted">
              Ledger Classification
            </p>
            <ErpStatusBadge
              tone={typeMeta.normalBalance === "DEBIT" ? "sky" : "mint"}
              mono={false}
              className="px-2 py-0.5 text-[10px]"
            >
              {typeMeta.normalBalanceLabel}
            </ErpStatusBadge>
          </div>
          <p
            className={cn(
              "mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums",
              trimmedCode ? "text-ink" : "text-muted",
            )}
          >
            {trimmedCode || typeMeta.codePrefix}
          </p>
          <p className="mt-1.5 text-xs text-muted">
            {typeMeta.statementLabel} · {typeMeta.groupLabel}
          </p>
        </>
      }
      rows={rows}
      governanceNote={{
        icon: Building2,
        title: "Tenant vs Branch Scope",
        description:
          "Tenant-wide accounts are shared across all branches. Branch-scoped sub-accounts isolate branch-specific cash registers or ledgers while rolling up into financial reports.",
      }}
      submitAction={
        <ErpButton
          type="submit"
          variant="primary"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting}
          className="gap-2"
        >
          <Plus className="size-4" aria-hidden />
          <span>{submitting ? "Creating Account..." : "Create Account"}</span>
        </ErpButton>
      }
      cancelHref={COA_ROUTES.list}
      cancelLabel="Discard & Return to Chart of Accounts"
    />
  );
}
