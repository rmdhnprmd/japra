"use client";

import type { BatchSourceType, ProductDto, WarehouseBinRecord } from "@japra/api-contract";
import { Boxes, MapPin, PackagePlus, Warehouse } from "lucide-react";
import {
  ErpDossierRail,
  type ErpDossierSpecRow,
} from "@/components/erp/shared/documents/ErpDossierRail";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import {
  formatEnumLabel,
  formatGroupedNumber,
  formatIdr,
} from "@/lib/workspace/formatters";
import type { WarehouseCreateMode } from "./warehouseUtils";

interface WarehouseCreateDossierRailProps {
  mode: WarehouseCreateMode;
  effectiveBranchId: string;
  branchName: string;
  selectedProduct: ProductDto | null;
  selectedBin: WarehouseBinRecord | null;
  batchNumber: string;
  sourceType: BatchSourceType;
  qty: string;
  unitCost: string;
  manufacturedDate: string;
  expiryDate: string;
  binCode: string;
  binName: string;
  zone: string;
  formattedCoordinates: string;
  capacityQty: string;
  submitting: boolean;
}

/**
 * Live architectural summary dossier rail for `/inventory/warehouse/create`.
 */
export function WarehouseCreateDossierRail({
  mode,
  effectiveBranchId,
  branchName,
  selectedProduct,
  selectedBin,
  batchNumber,
  sourceType,
  qty,
  unitCost,
  manufacturedDate,
  expiryDate,
  binCode,
  binName,
  zone,
  formattedCoordinates,
  capacityQty,
  submitting,
}: WarehouseCreateDossierRailProps) {
  if (mode === "batch") {
    const normalizedBatch = batchNumber.trim().toUpperCase();
    const parsedQty = Math.max(0, Number(qty) || 0);
    const parsedCost = Math.max(0, Number(unitCost) || 0);
    const totalValuation = parsedQty * parsedCost;

    const requiredChecks = [
      Boolean(effectiveBranchId),
      Boolean(selectedProduct),
      Boolean(normalizedBatch),
      parsedQty > 0,
    ];
    const completedRequired = requiredChecks.filter(Boolean).length;
    const isReady = completedRequired === requiredChecks.length;

    const rows: ErpDossierSpecRow[] = [
      { label: "Branch", value: branchName || "—" },
      {
        label: "Bin Location",
        value: selectedBin ? `${selectedBin.bin_code} — ${selectedBin.name}` : "Unassigned",
        mono: Boolean(selectedBin),
      },
      { label: "Source Type", value: formatEnumLabel(sourceType) },
      { label: "Manufactured", value: manufacturedDate || "—", mono: true },
      { label: "Expiry Date", value: expiryDate || "Non-expiring", mono: Boolean(expiryDate) },
      { label: "Unit Cost", value: formatIdr(parsedCost), mono: true },
    ];

    return (
      <ErpDossierRail
        leadingVisual={
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
            <PackagePlus className="size-4" aria-hidden />
          </span>
        }
        entityName={normalizedBatch}
        untitledLabel="Untitled Batch / Lot"
        subtitle={
          selectedProduct ? `${selectedProduct.sku} · ${selectedProduct.name}` : "No product selected"
        }
        statusLabel="Receipt Status"
        ready={isReady}
        readyText="Ready to receive"
        completedRequired={completedRequired}
        totalRequired={requiredChecks.length}
        highlight={
          <>
            <p className="text-[11.5px] font-medium text-muted">Batch Stock Valuation</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
              {formatIdr(totalValuation)}
            </p>
            <p className="mt-1.5 text-xs text-muted">
              Qty{" "}
              <span className="font-mono font-medium text-ink">
                {formatGroupedNumber(parsedQty)}
              </span>
              {selectedProduct ? (
                <>
                  {" "}
                  <span className="font-mono text-ink">{selectedProduct.base_uom}</span>
                </>
              ) : null}{" "}
              · {formatIdr(parsedCost)} / unit
            </p>
          </>
        }
        rows={rows}
        governanceNote={{
          icon: Boxes,
          title: "FEFO / FIFO Traceability",
          description:
            "Every received lot is stamped with an immutable receipt timestamp and optional expiry date for automated picking priority.",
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
            <PackagePlus className="size-4" aria-hidden />
            <span>{submitting ? "Receiving Batch..." : "Receive Batch"}</span>
          </ErpButton>
        }
        cancelHref="/inventory/warehouse?tab=batches"
        cancelLabel="Discard & Return to Batches"
      />
    );
  }

  const normalizedCode = binCode.trim().toUpperCase();
  const trimmedName = binName.trim();
  const parsedCapacity = capacityQty.trim() ? Math.max(0, Number(capacityQty) || 0) : null;

  const requiredChecks = [
    Boolean(effectiveBranchId),
    Boolean(normalizedCode),
    Boolean(trimmedName),
  ];
  const completedRequired = requiredChecks.filter(Boolean).length;
  const isReady = completedRequired === requiredChecks.length;

  const rows: ErpDossierSpecRow[] = [
    { label: "Branch", value: branchName || "—" },
    { label: "Bin Code", value: normalizedCode || "—", mono: true },
    { label: "Zone", value: zone.trim().toUpperCase() || "—", mono: true },
    { label: "Coordinates", value: formattedCoordinates, mono: formattedCoordinates !== "—" },
  ];

  return (
    <ErpDossierRail
      leadingVisual={
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          <MapPin className="size-4" aria-hidden />
        </span>
      }
      entityName={trimmedName}
      untitledLabel="Untitled Bin Location"
      subtitle={normalizedCode || "No bin code yet"}
      statusLabel="Location Status"
      ready={isReady}
      readyText="Ready to create"
      completedRequired={completedRequired}
      totalRequired={requiredChecks.length}
      highlight={
        <>
          <p className="text-[11.5px] font-medium text-muted">Storage Capacity</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
            {parsedCapacity !== null ? `${formatGroupedNumber(parsedCapacity)} units` : "Unlimited"}
          </p>
          <p className="mt-1.5 text-xs text-muted">
            {parsedCapacity !== null
              ? "Utilization bar tracks active batches against capacity."
              : "Leave capacity blank for flexible bulk storage bins."}
          </p>
        </>
      }
      rows={rows}
      governanceNote={{
        icon: Warehouse,
        title: "Structured Putaway Control",
        description:
          "Bin codes are unique within each branch and immediately available for batch receipt and inter-bin transfers.",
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
          <MapPin className="size-4" aria-hidden />
          <span>{submitting ? "Creating Bin..." : "Create Bin"}</span>
        </ErpButton>
      }
      cancelHref="/inventory/warehouse?tab=bins"
      cancelLabel="Discard & Return to Bins"
    />
  );
}
