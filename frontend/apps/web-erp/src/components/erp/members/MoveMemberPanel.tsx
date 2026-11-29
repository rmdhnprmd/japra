"use client";

import type { MoveMemberPreviewDto } from "@japra/api-contract";
import { ArrowRightLeft } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ErpCallout } from "@/components/erp/shared/ErpCallout";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpPinInput,
  ErpSelect,
} from "@/components/erp/shared/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/useErpMutation";
import { executeMoveMember } from "@/lib/workspace/workspaceClient";
import type { ActiveBranchOption } from "./types";

interface MoveMemberPanelProps {
  preview: MoveMemberPreviewDto;
  branches: ActiveBranchOption[];
  onClose: () => void;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onMoved: () => Promise<void> | void;
}

export function MoveMemberPanel({
  preview,
  branches,
  onClose,
  onBeforeSubmit,
  onError,
  onMoved,
}: MoveMemberPanelProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [destBranchId, setDestBranchId] = useState(
    () => branches.find((b) => b.id !== preview.member.origin_branch_id)?.id ?? "",
  );
  const [onlinePin, setOnlinePin] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runMutation(
      () =>
        executeMoveMember(preview.member.id, {
          destination_branch_id: destBranchId,
          online_pin: onlinePin,
        }),
      {
        errorFallback: "Branch transfer rejected.",
        onError: (res) => onError(res.data, "Branch transfer rejected."),
        onSuccess: onMoved,
      },
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard
        title={`Transfer Branch: ${preview.member.full_name}`}
        headerBorder={false}
        className="space-y-4 border-accent/60"
        actions={
          <ErpButton type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </ErpButton>
        }
      >
        {!preview.can_move ? (
          <ErpCallout tone="danger" size="md" role="alert" className="space-y-2 text-xs">
            <p className="font-semibold">Pre-Check Guard Blocked Transfer:</p>
            {preview.blockers.map((b, i) => (
              <p key={i}>
                <span className="font-mono font-semibold">{b.code}</span> — {b.message}
              </p>
            ))}
          </ErpCallout>
        ) : (
          <>
            <div className="rounded-xl border border-line bg-bg/60 p-3.5 text-xs text-muted">
              <p>
                Origin branch:{" "}
                <strong className="text-ink">{preview.member.origin_branch_name ?? "HQ"}</strong>
              </p>
              <p className="mt-1">
                Pending drafts and submissions ({preview.reassignment_preview.pending_submissions_count}{" "}
                items) transfer to{" "}
                <span className="font-mono text-ink">
                  {preview.reassignment_preview.reassigned_to}
                </span>
                . Previous user sessions revoke automatically.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <ErpFormField
                htmlFor="move-member-dest-branch"
                label="Destination Branch"
                size="compact"
                labelTone="muted"
              >
                <ErpSelect
                  id="move-member-dest-branch"
                  required
                  value={destBranchId}
                  onChange={(e) => setDestBranchId(e.target.value)}
                >
                  <option value="">Select destination branch...</option>
                  {branches
                    .filter((b) => b.id !== preview.member.origin_branch_id)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.unitName} &gt; {b.name} ({b.code})
                      </option>
                    ))}
                </ErpSelect>
              </ErpFormField>
              <ErpFormField
                htmlFor="move-member-online-pin"
                label="Confirm Tenant Admin Online PIN"
                size="compact"
                labelTone="muted"
              >
                <ErpPinInput
                  id="move-member-online-pin"
                  required
                  value={onlinePin}
                  onValueChange={setOnlinePin}
                  placeholder="6-digit PIN"
                />
              </ErpFormField>
            </div>
            <ErpButton
              type="submit"
              variant="cta"
              disabled={isPending || !destBranchId || onlinePin.length < 6}
              className="min-h-9"
            >
              <ArrowRightLeft className="size-3.5" aria-hidden />
              <span>Confirm Branch Transfer</span>
            </ErpButton>
          </>
        )}
      </ErpFormSectionCard>
    </form>
  );
}
