"use client";

import type { AssetMaintenanceScheduleRecord, FixedAssetRecord } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { createMaintenanceTicket } from "@/lib/workspace/client/assetsClient";
import { MAINTENANCE_COA_OPTIONS } from "./assetStatusMeta";

export function CreateTicketModal({
  open,
  onClose,
  assets,
  schedules,
  defaultAssetId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  assets: FixedAssetRecord[];
  schedules: AssetMaintenanceScheduleRecord[];
  defaultAssetId?: string | null;
  onSaved: (msg: string) => Promise<void>;
}) {
  const activeAssets = assets.filter((a) => a.status !== "DISPOSED");
  const [assetId, setAssetId] = useState("");
  const [scheduleId, setScheduleId] = useState("");
  const [title, setTitle] = useState("");
  const [maintenanceType, setMaintenanceType] = useState<"CORRECTIVE" | "PREVENTIVE" | "EMERGENCY">("CORRECTIVE");
  const [scheduledDate, setScheduledDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vendorName, setVendorName] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("750000");
  const [coaCode, setCoaCode] = useState<"2101" | "1102" | "1101">("2101");
  const [issueDescription, setIssueDescription] = useState("");
  const { submitting, errorMessage, runMutation } = useErpMutation();

  const resolvedAssetId = assetId || defaultAssetId || activeAssets[0]?.id || "";
  const assetSchedules = schedules.filter((s) => s.asset_id === resolvedAssetId && s.status === "ACTIVE");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resolvedAssetId) return;
    await runMutation(
      () =>
        createMaintenanceTicket({
          asset_id: resolvedAssetId,
          schedule_id: scheduleId || null,
          title: title.trim(),
          maintenance_type: maintenanceType,
          scheduled_date: scheduledDate,
          vendor_name: vendorName.trim() || null,
          estimated_cost: Number(estimatedCost) || 0,
          settlement_coa_code: coaCode,
          issue_description: issueDescription.trim() || null,
        }),
      {
        errorFallback: "Failed to log maintenance ticket.",
        onSuccess: async (res) => {
          setTitle("");
          setVendorName("");
          setIssueDescription("");
          await onSaved(`Ticket ${res.data.ticket.ticket_number} created.`);
          onClose();
        },
      },
    );
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="create-ticket-modal-title"
      title="Log Repair / Service Ticket"
      subtitle="Marks asset MAINTENANCE_SCHEDULED until service completes"
      panelClassName="w-full max-w-lg"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitLabel={submitting ? "Creating..." : "Create Ticket"}
      submitting={submitting}
    >
      <div className="space-y-3 text-xs">
        <ErpFormField label="Fixed Asset" required>
          <ErpSelect
            value={resolvedAssetId}
            onChange={(e) => {
              setAssetId(e.target.value);
              setScheduleId("");
            }}
            required
          >
            {activeAssets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.asset_code} · {a.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>
        {assetSchedules.length > 0 ? (
          <ErpFormField label="Linked Preventive Schedule (Optional)">
            <ErpSelect value={scheduleId} onChange={(e) => setScheduleId(e.target.value)}>
              <option value="">Ad-hoc / No schedule link</option>
              {assetSchedules.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.schedule_code} · {s.title}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField label="Service Title" required>
            <ErpInput
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Hydraulic Seal Replacement"
            />
          </ErpFormField>
          <ErpFormField label="Maintenance Type" required>
            <ErpSelect
              value={maintenanceType}
              onChange={(e) => setMaintenanceType(e.target.value as typeof maintenanceType)}
            >
              <option value="CORRECTIVE">Corrective Repair</option>
              <option value="PREVENTIVE">Preventive</option>
              <option value="EMERGENCY">Emergency</option>
            </ErpSelect>
          </ErpFormField>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <ErpFormField label="Scheduled Date" required>
            <ErpInput
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              required
            />
          </ErpFormField>
          <ErpFormField label="Estimated Cost (IDR)">
            <ErpInput
              type="number"
              min="0"
              step="1000"
              value={estimatedCost}
              onChange={(e) => setEstimatedCost(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField label="Settlement COA">
            <ErpSelect value={coaCode} onChange={(e) => setCoaCode(e.target.value as typeof coaCode)}>
              {MAINTENANCE_COA_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        </div>
        <ErpFormField label="Service Vendor">
          <ErpInput
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
            placeholder="PT Bengkel Prima"
          />
        </ErpFormField>
        <ErpFormField label="Issue / Work Scope">
          <ErpTextarea
            rows={2}
            value={issueDescription}
            onChange={(e) => setIssueDescription(e.target.value)}
          />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
