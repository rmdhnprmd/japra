"use client";

import type { AssetApprovalDecision, AssetDisposalRecord } from "@japra/api-contract";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpSlaBadge } from "@/components/erp/shared/sla/ErpSlaBadge";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatIdr } from "@/lib/workspace/formatters";
import { DISPOSAL_STATUS_META } from "./assetStatusMeta";

interface AssetDisposalTabProps {
  disposals: AssetDisposalRecord[];
  branchHasAccountant: boolean;
  canManage: boolean;
  canVerifyDep: boolean;
  isTrialTa: boolean;
  canApproveTier1: boolean;
  canApproveTier2: boolean;
  currentUserId?: string;
  submitting: boolean;
  onOpenVerifyModal: (disposal: AssetDisposalRecord) => void;
  onEscalateDisposal: (disposal: AssetDisposalRecord) => void;
  onDecideDisposal: (disposal: AssetDisposalRecord, decision: AssetApprovalDecision) => void;
}

export function AssetDisposalTab({
  disposals,
  branchHasAccountant,
  canManage,
  canVerifyDep,
  isTrialTa,
  canApproveTier1,
  canApproveTier2,
  currentUserId,
  submitting,
  onOpenVerifyModal,
  onEscalateDisposal,
  onDecideDisposal,
}: AssetDisposalTabProps) {
  return (
    <div className="space-y-4">
      <ErpCallout tone="accent" size="md" icon={<ShieldCheck className="size-4 shrink-0" aria-hidden />}>
        <strong>Multi-Stage Asset Disposal SoD:</strong> (1) Warehouse / BM raises request &rarr; (2) Accountant
        (&ne; requester) verifies Net Book Value &rarr; (3) Branch Manager (&le; Limit) or Tenant Admin (&gt; Limit / BM Maker / 0-Accountant) approves &amp; posts disposal journal (1502, Proceeds, 4206/6109 vs 1501).
      </ErpCallout>

      {!branchHasAccountant && !isTrialTa ? (
        <ErpCallout tone="warning" size="md" icon={<AlertTriangle className="size-4 shrink-0" aria-hidden />}>
          Branch has <strong>0 active Accountants</strong> (`SOD_NO_INDEPENDENT_CHECKER`). Draft disposal requests must be escalated directly to Tenant Admin Tier 2.
        </ErpCallout>
      ) : null}

      <ErpTableShell
        minWidthClassName="min-w-[860px]"
        head={
          <tr>
            <th className="px-4 py-2.5">Disposal #</th>
            <th className="px-4 py-2.5">Asset / Reason</th>
            <th className="px-4 py-2.5 text-right">Verified NBV</th>
            <th className="px-4 py-2.5 text-right">Proceeds / G-L</th>
            <th className="px-4 py-2.5">Verification &amp; Approval</th>
            <th className="px-4 py-2.5 text-right">Actions</th>
          </tr>
        }
      >
        {disposals.length === 0 ? (
          <ErpTableEmptyRow colSpan={6} message="No asset disposal requests recorded yet." />
        ) : (
          disposals.map((d) => {
            const meta = DISPOSAL_STATUS_META[d.status];
            const canVerifyRow =
              d.status === "DRAFT" &&
              ((branchHasAccountant && canVerifyDep) || isTrialTa) &&
              (isTrialTa || d.requested_by !== currentUserId);
            const canEscalateZeroAcc = d.status === "DRAFT" && !branchHasAccountant && canManage;
            const canDecideRow =
              d.status === "PENDING_APPROVAL" &&
              ((d.approval_tier_level === 2 && canApproveTier2) ||
                (d.approval_tier_level !== 2 && canApproveTier1));

            return (
              <tr key={d.id} className="hover:bg-bg/70">
                <td className="px-4 py-3">
                  <p className="font-mono font-semibold text-accent">{d.disposal_number}</p>
                  <p className="text-[11px] text-muted">{formatDateId(d.disposal_date)}</p>
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium text-ink">
                    <span className="font-mono">{d.asset_code}</span> · {d.asset_name}
                  </p>
                  <p className="text-[11px] text-muted">
                    {d.disposal_reason} · Requested by {d.requester_name ?? "—"}
                  </p>
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-ink">
                  {formatIdr(d.book_value_at_disposal)}
                </td>
                <td className="px-4 py-3 text-right font-mono">
                  <p className="text-ink">{formatIdr(d.disposal_proceeds)}</p>
                  <p className={`text-[11px] ${d.gain_loss_amount >= 0 ? "text-positive" : "text-danger-ink"}`}>
                    {d.gain_loss_amount >= 0 ? "Gain " : "Loss "}
                    {formatIdr(Math.abs(d.gain_loss_amount))}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <ErpStatusBadge tone={meta.tone}>{meta.label}</ErpStatusBadge>
                  {d.approval_sla ? (
                    <div className="mt-1">
                      <ErpSlaBadge sla={d.approval_sla} showDueDate />
                    </div>
                  ) : null}
                  {d.verifier_name ? (
                    <p className="mt-1 text-[10.5px] text-muted">NBV checked: {d.verifier_name}</p>
                  ) : null}
                  {d.approval_rule_code ? (
                    <p className="font-mono text-[10px] text-muted">
                      T{d.approval_tier_level ?? 1} · {d.approval_rule_code}
                    </p>
                  ) : null}
                  {d.journal_number ? (
                    <p className="font-mono text-[10px] text-accent">{d.journal_number}</p>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {canVerifyRow ? (
                      <ErpButton type="button" size="sm" variant="primary" disabled={submitting} onClick={() => onOpenVerifyModal(d)}>
                        Verify NBV
                      </ErpButton>
                    ) : null}
                    {canEscalateZeroAcc ? (
                      <ErpButton type="button" size="sm" variant="warning" disabled={submitting} onClick={() => onEscalateDisposal(d)}>
                        Escalate TA
                      </ErpButton>
                    ) : null}
                    {canDecideRow ? (
                      <>
                        <ErpButton type="button" size="sm" variant="positive" disabled={submitting} onClick={() => onDecideDisposal(d, "APPROVE")}>
                          Approve
                        </ErpButton>
                        <ErpButton type="button" size="sm" variant="danger" disabled={submitting} onClick={() => onDecideDisposal(d, "REJECT")}>
                          Reject
                        </ErpButton>
                      </>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })
        )}
      </ErpTableShell>
    </div>
  );
}
