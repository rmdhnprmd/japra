"use client";

import type { CoaAccountType } from "@japra/api-contract";
import { Building2, Layers, Plus } from "lucide-react";
import {
  ErpDocumentSummarySidebar,
  ErpFormAsideNotice,
} from "@/components/erp/shared/documents/ErpDocumentSummary";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatEnumLabel } from "@/lib/workspace/formatters";

interface CoaAccountSummarySidebarProps {
  code: string;
  name: string;
  accountType: CoaAccountType;
  branchScoped: boolean;
  branchName?: string;
  isClearing: boolean;
  submitting: boolean;
}

export function CoaAccountSummarySidebar({
  code,
  name,
  accountType,
  branchScoped,
  branchName,
  isClearing,
  submitting,
}: CoaAccountSummarySidebarProps) {
  return (
    <ErpDocumentSummarySidebar
      icon={Layers}
      title="Account Summary"
      rows={[
        {
          label: "Code",
          mono: true,
          value: code.trim() || "—",
        },
        {
          label: "Name",
          value: name.trim() || "—",
        },
        {
          label: "Type",
          value: accountType === "COGS" ? "COGS" : formatEnumLabel(accountType),
        },
        {
          label: "Scope",
          value: branchScoped ? (branchName ?? "Active Branch") : "Tenant-wide",
        },
        {
          label: "Inter-Branch Clearing",
          value: isClearing ? "Yes (Auto-eliminated)" : "No",
        },
      ]}
      cancelHref="/finance/coa"
      actions={
        <ErpButton
          type="submit"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting}
          className="gap-2"
        >
          <Plus className="size-3.5" aria-hidden />
          <span>{submitting ? "Creating Account..." : "Create Account"}</span>
        </ErpButton>
      }
      asideNotice={
        <ErpFormAsideNotice icon={Building2} title="Tenant vs Branch Scope">
          Tenant-wide accounts are shared across all branches. Branch-scoped
          sub-accounts isolate branch-specific cash registers or ledgers while
          rolling up into financial reports.
        </ErpFormAsideNotice>
      }
    />
  );
}
