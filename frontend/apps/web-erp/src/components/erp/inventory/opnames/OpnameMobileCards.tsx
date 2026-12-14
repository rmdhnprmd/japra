"use client";

import type { StockOpnameDto } from "@japra/api-contract";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { formatDateTimeId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { buildOpnameRowActions } from "./buildOpnameRowActions";
import { resolveOpnameStatusTone, summarizeOpname } from "./opnameUtils";

interface OpnameMobileCardsProps {
  opnames: StockOpnameDto[];
  canMutate: boolean;
  submitting: boolean;
  tenantTimezone?: string | null;
  onRequestSubmit: (opname: StockOpnameDto) => void;
  onRequestCancel: (opname: StockOpnameDto) => void;
}

export function OpnameMobileCards({
  opnames,
  canMutate,
  submitting,
  tenantTimezone,
  onRequestSubmit,
  onRequestCancel,
}: OpnameMobileCardsProps) {
  const router = useRouter();
  return (
    <div className="space-y-3 lg:hidden">
      {opnames.map((opname) => {
        const metrics = summarizeOpname(opname);
        const isCancelled = opname.status === "CANCELLED";
        const netLabel =
          metrics.netVarianceValue > 0
            ? `+${formatIdr(metrics.netVarianceValue)}`
            : formatIdr(metrics.netVarianceValue);

        const quickActions = buildOpnameRowActions({
          opname,
          lineCount: metrics.lineCount,
          canMutate,
          submitting,
          onViewDetails: () => router.push(`/inventory/opnames/${opname.id}`),
          onRequestSubmit,
          onRequestCancel,
        });

        return (
          <ErpDocumentCard
            key={opname.id}
            documentNumber={
              <Link
                href={`/inventory/opnames/${opname.id}`}
                className="font-mono text-xs font-semibold text-accent hover:underline"
              >
                {opname.opname_number}
              </Link>
            }
            badges={
              <ErpStatusBadge tone={resolveOpnameStatusTone(opname.status)} mono={false}>
                {formatEnumLabel(opname.status)}
              </ErpStatusBadge>
            }
            subtitle={opname.branch_name ?? "Branch"}
            meta={`Started ${formatDateTimeId(opname.started_at, "—", tenantTimezone)}${
              opname.notes ? ` · ${opname.notes}` : ""
            }`}
            creatorSlot={
              <ErpUserCell
                layout="inline"
                size="xs"
                name={opname.created_by_name ?? "Staff"}
                subtitle={
                  opname.approved_by_name ? `Approved by ${opname.approved_by_name}` : undefined
                }
              />
            }
            totalAmount={netLabel}
            breakdown={`${metrics.lineCount} SKU${metrics.lineCount === 1 ? "" : "s"}`}
            summarySlot={
              <span>
                {metrics.lineCount === 0
                  ? isCancelled
                    ? "Cancelled before count"
                    : "No SKUs counted yet"
                  : metrics.discrepancyCount > 0
                    ? `${metrics.discrepancyCount} SKU variance${metrics.discrepancyCount === 1 ? "" : "s"}`
                    : "All counted SKUs matched"}
              </span>
            }
            quickActions={quickActions}
            quickActionsAriaLabel={`Actions for ${opname.opname_number}`}
          />
        );
      })}
    </div>
  );
}
