"use client";

import type { AssetDisposalReason, FixedAssetRecord } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCodeBadge, ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { requestAssetDisposal } from "@/lib/workspace/client/assetsLifecycleClient";
import { formatIdr } from "@/lib/workspace/formatters";
import { DISPOSAL_SETTLEMENT_COA_OPTIONS } from "./assetStatusMeta";

export function RequestDisposalModal({
  asset,
  onClose,
  onRequested,
}: {
  asset: FixedAssetRecord | null;
  onClose: () => void;
  onRequested: (msg: string) => Promise<void>;
}) {
  const [reason, setReason] = useState<AssetDisposalReason>("SCRAPPED");
  const [disposalDate, setDisposalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [proceeds, setProceeds] = useState("0");
  const [coaCode, setCoaCode] = useState<"1102" | "1101" | "1120">("1102");
  const [notes, setNotes] = useState("");
  const { submitting, errorMessage, runMutation } = useErpMutation();

  if (!asset) return null;
  const proceedsNum = reason === "SOLD" ? Number(proceeds) || 0 : 0;
  const estGainLoss = proceedsNum - asset.net_book_value;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!asset) return;
    await runMutation(
      () =>
        requestAssetDisposal(asset.id, {
          disposal_reason: reason,
          disposal_date: disposalDate,
          disposal_proceeds: reason === "SOLD" ? proceedsNum : 0,
          settlement_coa_code: reason === "SOLD" && proceedsNum > 0 ? coaCode : undefined,
          notes: notes.trim() || null,
        }),
      {
        errorFallback: "Failed to create disposal request.",
        onSuccess: async (res) => {
          setNotes("");
          setProceeds("0");
          await onRequested(
            `Disposal request ${res.data.disposal.disposal_number} submitted for Accountant verification.`,
          );
          onClose();
        },
      },
    );
  }

  return (
    <ErpSheetModal
      open={Boolean(asset)}
      onClose={onClose}
      titleId="request-disposal-modal-title"
      title={`Dispose ${asset.name}`}
      titleBadge={<ErpCodeBadge code={asset.asset_code} />}
      subtitle="Requires Accountant book-value verification, then Manager / Tenant Admin approval"
      panelClassName="w-full max-w-lg"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitLabel={submitting ? "Submitting..." : "Create Disposal Request"}
      submitVariant="danger"
      submitting={submitting}
    >
      <div className="space-y-3 text-xs">
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField label="Disposal Reason" required>
            <ErpSelect value={reason} onChange={(e) => setReason(e.target.value as AssetDisposalReason)}>
              <option value="SCRAPPED">SCRAPPED (Rusak / Afkir)</option>
              <option value="SOLD">SOLD (Dijual)</option>
              <option value="LOST">LOST (Hilang / Write-off)</option>
            </ErpSelect>
          </ErpFormField>
          <ErpFormField label="Disposal Date" required>
            <ErpInput
              type="date"
              value={disposalDate}
              onChange={(e) => setDisposalDate(e.target.value)}
              required
            />
          </ErpFormField>
        </div>

        {reason === "SOLD" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <ErpFormField label="Sale Proceeds (IDR)" required>
              <ErpInput
                type="number"
                min="0"
                step="1000"
                value={proceeds}
                onChange={(e) => setProceeds(e.target.value)}
                required
              />
            </ErpFormField>
            <ErpFormField label="Proceeds COA Account" required>
              <ErpSelect value={coaCode} onChange={(e) => setCoaCode(e.target.value as typeof coaCode)}>
                {DISPOSAL_SETTLEMENT_COA_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-surface-2 p-3">
          <div>
            <p className="text-[10px] text-muted">Current NBV</p>
            <p className="font-mono font-semibold text-ink">{formatIdr(asset.net_book_value)}</p>
          </div>
          <div>
            <p className="text-[10px] text-muted">Proceeds</p>
            <p className="font-mono font-semibold text-ink">{formatIdr(proceedsNum)}</p>
          </div>
          <div>
            <p className="text-[10px] text-muted">Est. Gain / Loss</p>
            <p className={`font-mono font-semibold ${estGainLoss >= 0 ? "text-positive" : "text-danger-ink"}`}>
              {formatIdr(estGainLoss)}
            </p>
          </div>
        </div>

        <ErpFormField label="Justification Notes">
          <ErpTextarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Condition report, buyer reference, or write-off reason..."
          />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
