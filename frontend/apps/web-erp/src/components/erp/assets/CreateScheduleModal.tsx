"use client";

import type { FixedAssetRecord } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { createAssetSchedule } from "@/lib/workspace/client/assetsClient";

interface CreateScheduleModalProps {
  open: boolean;
  onClose: () => void;
  assets: FixedAssetRecord[];
  defaultAssetId?: string | null;
  onSaved: (msg: string) => Promise<void>;
}

export function CreateScheduleModal({
  open,
  onClose,
  assets,
  defaultAssetId,
  onSaved,
}: CreateScheduleModalProps) {
  const activeAssets = assets.filter((a) => a.status !== "DISPOSED");
  const [assetId, setAssetId] = useState("");
  const [title, setTitle] = useState("");
  const [maintenanceType, setMaintenanceType] = useState<"PREVENTIVE" | "INSPECTION" | "CALIBRATION">("PREVENTIVE");
  const [intervalDays, setIntervalDays] = useState("90");
  const [nextDueDate, setNextDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [estimatedCost, setEstimatedCost] = useState("500000");
  const [vendorName, setVendorName] = useState("");
  const [notes, setNotes] = useState("");
  const { submitting, errorMessage, runMutation } = useErpMutation();

  const resolvedAssetId = assetId || defaultAssetId || activeAssets[0]?.id || "";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resolvedAssetId) return;
    await runMutation(
      () =>
        createAssetSchedule({
          asset_id: resolvedAssetId,
          title: title.trim(),
          maintenance_type: maintenanceType,
          interval_days: Math.max(1, Number(intervalDays) || 30),
          next_due_date: nextDueDate,
          estimated_cost: Number(estimatedCost) || 0,
          vendor_name: vendorName.trim() || null,
          notes: notes.trim() || null,
        }),
      {
        errorFallback: "Failed to create schedule.",
        onSuccess: async (res) => {
          setTitle("");
          setVendorName("");
          setNotes("");
          await onSaved(
            `Preventive maintenance schedule ${res.data.schedule.schedule_code} created.`,
          );
          onClose();
        },
      },
    );
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="create-schedule-modal-title"
      title="New Maintenance Schedule"
      subtitle="Configure recurring inspection or service cadence"
      panelClassName="w-full max-w-lg"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitLabel={submitting ? "Saving..." : "Save Schedule"}
      submitting={submitting}
    >
      <div className="space-y-3 text-xs">
        <ErpFormField label="Fixed Asset" required>
          <ErpSelect value={resolvedAssetId} onChange={(e) => setAssetId(e.target.value)} required>
            {activeAssets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.asset_code} · {a.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField label="Schedule Title" required>
            <ErpInput
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Quarterly Oil & Belt Check"
            />
          </ErpFormField>
          <ErpFormField label="Type" required>
            <ErpSelect
              value={maintenanceType}
              onChange={(e) => setMaintenanceType(e.target.value as typeof maintenanceType)}
            >
              <option value="PREVENTIVE">Preventive</option>
              <option value="INSPECTION">Inspection</option>
              <option value="CALIBRATION">Calibration</option>
            </ErpSelect>
          </ErpFormField>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <ErpFormField label="Interval (Days)" required>
            <ErpInput
              type="number"
              min="1"
              max="3650"
              value={intervalDays}
              onChange={(e) => setIntervalDays(e.target.value)}
              required
            />
          </ErpFormField>
          <ErpFormField label="Next Due Date" required>
            <ErpInput
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              required
            />
          </ErpFormField>
          <ErpFormField label="Est. Cost (IDR)">
            <ErpInput
              type="number"
              min="0"
              step="1000"
              value={estimatedCost}
              onChange={(e) => setEstimatedCost(e.target.value)}
            />
          </ErpFormField>
        </div>
        <ErpFormField label="Preferred Vendor">
          <ErpInput
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
            placeholder="Authorized service vendor..."
          />
        </ErpFormField>
        <ErpFormField label="Notes">
          <ErpTextarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
