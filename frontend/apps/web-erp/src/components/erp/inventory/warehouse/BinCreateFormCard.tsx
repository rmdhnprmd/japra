"use client";

import { MapPin, Plus } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { createWarehouseBin } from "@/lib/workspace/client/warehouseAdvancedClient";

interface BinCreateFormCardProps {
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  onRefresh: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

/**
 * Form card for creating warehouse bin/rack storage locations with capacity limits.
 */
export function BinCreateFormCard({
  branches,
  defaultBranchId,
  onRefresh,
  onError,
}: BinCreateFormCardProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [binCode, setBinCode] = useState("");
  const [name, setName] = useState("");
  const [zone, setZone] = useState("");
  const [aisle, setAisle] = useState("");
  const [rack, setRack] = useState("");
  const [level, setLevel] = useState("");
  const [capacityQty, setCapacityQty] = useState("");
  const { submitting: saving, runAction } = useErpAsyncAction(onError);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId || !binCode.trim() || !name.trim()) return;
    await runAction(
      () =>
        createWarehouseBin({
          branch_id: branchId,
          bin_code: binCode.trim().toUpperCase(),
          name: name.trim(),
          zone: zone.trim() || undefined,
          aisle: aisle.trim() || undefined,
          rack: rack.trim() || undefined,
          level: level.trim() || undefined,
          capacity_qty: capacityQty ? Number(capacityQty) : undefined,
        }),
      {
        errorFallback: "Failed to create bin.",
        onSuccess: async () => {
          setBinCode("");
          setName("");
          setZone("");
          setAisle("");
          setRack("");
          setLevel("");
          setCapacityQty("");
          await onRefresh("Warehouse bin created.");
        },
      },
    );
  };

  return (
    <ErpFormSectionCard
      icon={MapPin}
      title="Create Bin / Rack Location"
      description="Define warehouse zones, aisles, racks, levels, and optional unit storage capacity."
      className="space-y-4"
    >
      <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <ErpFormField htmlFor="wh-bin-branch" label="Branch" size="compact" required>
          <ErpSelect
            id="wh-bin-branch"
            name="branch_id"
            sizeVariant="compact"
            required
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            <option value="">Select branch...</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>

        <ErpFormField htmlFor="wh-bin-code" label="Bin Code" size="compact" required>
          <ErpInput
            id="wh-bin-code"
            name="bin_code"
            sizeVariant="compact"
            mono
            required
            placeholder="A1-R2-L1"
            value={binCode}
            onChange={(e) => setBinCode(e.target.value)}
            className="uppercase"
          />
        </ErpFormField>

        <ErpFormField htmlFor="wh-bin-name" label="Location Name" size="compact" required>
          <ErpInput
            id="wh-bin-name"
            name="name"
            sizeVariant="compact"
            required
            placeholder="Cold Storage Rack 2"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="wh-bin-zone" label="Zone" size="compact">
          <ErpInput
            id="wh-bin-zone"
            name="zone"
            sizeVariant="compact"
            mono
            placeholder="COLD, DRY"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            className="uppercase"
          />
        </ErpFormField>

        <ErpFormField htmlFor="wh-bin-aisle" label="Aisle" size="compact">
          <ErpInput
            id="wh-bin-aisle"
            name="aisle"
            sizeVariant="compact"
            placeholder="A1"
            value={aisle}
            onChange={(e) => setAisle(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="wh-bin-rack" label="Rack" size="compact">
          <ErpInput
            id="wh-bin-rack"
            name="rack"
            sizeVariant="compact"
            placeholder="R2"
            value={rack}
            onChange={(e) => setRack(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="wh-bin-level" label="Level" size="compact">
          <ErpInput
            id="wh-bin-level"
            name="level"
            sizeVariant="compact"
            placeholder="L1"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
          />
        </ErpFormField>

        <div className="flex items-end gap-2">
          <ErpFormField
            htmlFor="wh-bin-capacity"
            label="Capacity"
            size="compact"
            className="min-w-0 flex-1"
          >
            <ErpInput
              id="wh-bin-capacity"
              name="capacity_qty"
              type="number"
              min="0"
              sizeVariant="compact"
              mono
              placeholder="Optional"
              value={capacityQty}
              onChange={(e) => setCapacityQty(e.target.value)}
            />
          </ErpFormField>
          <ErpButton type="submit" size="sm" disabled={saving} className="shrink-0">
            <Plus className="size-3.5" aria-hidden />
            <span>{saving ? "Saving..." : "Add Bin"}</span>
          </ErpButton>
        </div>
      </form>
    </ErpFormSectionCard>
  );
}
