import type {
  BranchTransferDestinationDto,
  ProductDto,
  WorkspaceContextDto,
} from "@japra/api-contract";
import { resolveBranchStock } from "@/components/erp/shared/line-items/lineItemUtils";

export type TransferScope = "INTERNAL_UNIT" | "INTER_UNIT_REQUISITION" | "EMERGENCY_RELOCATION";

export interface TransferLineState {
  key: string;
  product_id: string;
  requested_qty: string;
  notes: string;
}

export interface TransferDestinationOption {
  id: string;
  code: string;
  name: string;
  unitName: string;
  business_unit_id: string | null;
}

export interface ActiveBranchOption {
  id: string;
  code: string;
  name: string;
  unitName: string;
  business_unit_id: string;
}

export interface TransferSummary {
  selectedSkuCount: number;
  totalQty: number;
  estimatedValue: number;
}

export const TRANSFER_SCOPE_LABELS: Record<TransferScope, string> = {
  INTERNAL_UNIT: "Internal Unit Transfer",
  INTER_UNIT_REQUISITION: "Inter-Unit Requisition (Business+)",
  EMERGENCY_RELOCATION: "Emergency Relocation (+ BAP)",
};

export const MAX_TRANSFER_LINES = 100;

export function buildTransferDestinationOptions(
  destinationBranches: BranchTransferDestinationDto[],
  activeBranches: ActiveBranchOption[],
  businessUnits: WorkspaceContextDto["organization"]["business_units"] | undefined,
  effectiveBranchId: string,
): TransferDestinationOption[] {
  const unitByBranchId = new Map<string, string>();
  for (const unit of businessUnits ?? []) {
    for (const branch of unit.branches) {
      unitByBranchId.set(branch.id, branch.business_unit_id);
    }
  }

  const raw: TransferDestinationOption[] =
    destinationBranches.length > 0
      ? destinationBranches.map((b) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          unitName: b.unit_name,
          business_unit_id: unitByBranchId.get(b.id) ?? null,
        }))
      : activeBranches.map((b) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          unitName: b.unitName,
          business_unit_id: b.business_unit_id,
        }));

  return raw.filter((b) => b.id !== effectiveBranchId);
}

export function computeTransferSummary(
  lines: readonly TransferLineState[],
  productMap: ReadonlyMap<string, ProductDto>,
  effectiveBranchId: string,
): TransferSummary {
  let selectedSkuCount = 0;
  let totalQty = 0;
  let estimatedValue = 0;

  for (const line of lines) {
    if (!line.product_id) continue;
    selectedSkuCount += 1;
    const qty = Math.max(0, Number(line.requested_qty) || 0);
    totalQty += qty;

    const product = productMap.get(line.product_id);
    const originStock = resolveBranchStock(product, effectiveBranchId);
    estimatedValue += qty * (originStock?.avg_unit_cost ?? 0);
  }

  return { selectedSkuCount, totalQty, estimatedValue };
}

export function validateAndBuildTransferPayload(input: {
  effectiveBranchId: string;
  destBranchId: string;
  isCrossUnit: boolean;
  scope: TransferScope;
  bapKey: string;
  notes: string;
  lines: readonly TransferLineState[];
}):
  | { ok: false; error: string }
  | {
      ok: true;
      payload: {
        origin_branch_id: string;
        destination_branch_id: string;
        transfer_scope: TransferScope;
        bap_attachment_key?: string;
        notes?: string;
        lines: Array<{ product_id: string; requested_qty: number; notes?: string }>;
      };
    } {
  if (!input.effectiveBranchId) {
    return { ok: false, error: "Select an origin branch first." };
  }
  if (!input.destBranchId) {
    return { ok: false, error: "Select a destination branch first." };
  }
  if (input.destBranchId === input.effectiveBranchId) {
    return { ok: false, error: "Origin and destination branches must differ." };
  }
  if (input.isCrossUnit && input.scope === "INTERNAL_UNIT") {
    return {
      ok: false,
      error:
        "Cross-business-unit transfers require Inter-Unit Requisition or Emergency Relocation.",
    };
  }
  if (input.scope === "EMERGENCY_RELOCATION" && !input.bapKey.trim()) {
    return {
      ok: false,
      error: "Emergency Relocation requires a BAP Attachment Reference Key.",
    };
  }
  if (
    input.lines.length === 0 ||
    input.lines.some((l) => !l.product_id || !(Number(l.requested_qty) > 0))
  ) {
    return {
      ok: false,
      error: "Select a product SKU and enter a quantity greater than 0 on every transfer line.",
    };
  }

  return {
    ok: true,
    payload: {
      origin_branch_id: input.effectiveBranchId,
      destination_branch_id: input.destBranchId,
      transfer_scope: input.scope,
      bap_attachment_key: input.bapKey.trim() || undefined,
      notes: input.notes.trim() || undefined,
      lines: input.lines.map((l) => ({
        product_id: l.product_id,
        requested_qty: Number(l.requested_qty),
        notes: l.notes.trim() || undefined,
      })),
    },
  };
}
