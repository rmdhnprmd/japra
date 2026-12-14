"use client";

import type { CoaAccountDto } from "@japra/api-contract";
import { ShieldAlert, Trash2 } from "lucide-react";
import {
  COA_ACCOUNT_TYPE_META,
  resolveCoaBranchLabel,
} from "@/components/erp/finance/coa/coaAccountFormUtils";
import {
  ErpCodeBadge,
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import type { ActiveModuleBranch } from "@/components/erp/shared/utils/moduleBranchScope";

interface CoaDeleteModalProps {
  open: boolean;
  account: CoaAccountDto | null;
  activeBranches: ActiveModuleBranch[];
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (account: CoaAccountDto) => Promise<void> | void;
}

/**
 * Quiet-luxury destructive confirmation sheet for permanently deleting an
 * unused custom Chart of Accounts record.
 */
export function CoaDeleteModal({
  open,
  account,
  activeBranches,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: CoaDeleteModalProps) {
  const typeMeta = account ? COA_ACCOUNT_TYPE_META[account.account_type] : null;

  const titleBadge = account ? (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <ErpCodeBadge code={account.code} title="Account code" />
      {!account.is_active ? (
        <ErpStatusBadge tone="neutral" mono={false}>
          Archived
        </ErpStatusBadge>
      ) : null}
    </span>
  ) : undefined;

  return (
    <ErpSheetConfirmModal
      open={open && Boolean(account)}
      onClose={onClose}
      onExited={onExited}
      title="Delete COA Account"
      titleId="delete-coa-modal-title"
      titleBadge={titleBadge}
      subtitle={account?.name}
      panelClassName="w-full max-w-md"
      submitting={submitting}
      cancelLabel="Cancel"
      confirmLabel={submitting ? "Deleting..." : "Delete Account"}
      confirmIcon={<Trash2 className="size-3.5" aria-hidden />}
      confirmVariant="danger"
      footerNote="Irreversible action"
      errorTitle="Unable to Delete"
      errorMessage={errorMessage}
      onConfirm={() => {
        if (account) return onConfirm(account);
      }}
    >
      {account && typeMeta ? (
        <section className="pb-5">
          <ErpSheetSummaryStrip
            items={[
              {
                label: "Classification",
                value: `${typeMeta.label} · ${typeMeta.normalBalance === "DEBIT" ? "Dr" : "Cr"}`,
              },
              {
                label: "Operating Scope",
                value: resolveCoaBranchLabel(account.branch_id, activeBranches),
                tone: account.branch_id ? "default" : "muted",
              },
            ]}
          />
        </section>
      ) : null}

      <section className="py-5 first:pt-0">
        <p className="text-[13px] leading-relaxed text-muted">
          This unused custom account will be permanently removed from your Chart
          of Accounts and can no longer be referenced in journals, opening
          balances, or cash/bank mappings.
        </p>
      </section>

      <section className="pt-5">
        <ErpGovernanceNote
          icon={ShieldAlert}
          tone="danger"
          title="Permanent Removal"
        >
          This action cannot be undone. Accounts with existing ledger activity
          or linked records are automatically protected from deletion.
        </ErpGovernanceNote>
      </section>
    </ErpSheetConfirmModal>
  );
}
