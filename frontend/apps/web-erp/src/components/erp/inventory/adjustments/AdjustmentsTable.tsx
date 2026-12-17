"use client";

import type { StockAdjustmentDto } from "@japra/api-contract";
import { Ban, ClipboardEdit, Download, Eye, Plus, Printer, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpRowActionMenu, type ErpRowActionItem } from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { AdjustmentMobileCards } from "./AdjustmentMobileCards";
import { resolveAdjustmentStatusTone } from "./adjustmentUtils";

interface AdjustmentsTableProps {
  adjustments: StockAdjustmentDto[];
  isFiltered: boolean;
  canMutate: boolean;
  submitting: boolean;
  downloadingPdf: boolean;
  onPreviewPrint: (adj: StockAdjustmentDto) => void;
  onDownloadPdf: (adj: StockAdjustmentDto) => void;
  onSubmitDraft: (adj: StockAdjustmentDto) => void;
  onCancelDraft: (adj: StockAdjustmentDto) => void;
}

export function AdjustmentsTable(props: AdjustmentsTableProps) {
  const { adjustments, isFiltered, canMutate, submitting, downloadingPdf } = props;
  const router = useRouter();

  if (adjustments.length === 0) {
    if (isFiltered) {
      return <ErpStatusBox message="No stock adjustments match the current filter." />;
    }
    return (
      <div className="rounded-2xl border border-dashed border-line-strong/70 bg-bg/35 px-6 py-12 text-center">
        <span className="mx-auto inline-flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-accent">
          <ClipboardEdit className="size-4" aria-hidden />
        </span>
        <h2 className="mt-3 text-sm font-semibold tracking-tight text-ink">
          No stock adjustments yet
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
          Record damaged goods, expiry write-offs, internal usage, or found surplus stock with reason codes and governed GL posting.
        </p>
        {canMutate ? (
          <div className="mt-5">
            <Link href="/inventory/adjustments/create">
              <ErpButton type="button" variant="primary" rounded="xl" className="px-4">
                <Plus className="size-3.5" aria-hidden />
                <span>Adjustment</span>
              </ErpButton>
            </Link>
          </div>
        ) : null}
      </div>
    );
  }

  function rowActions(adj: StockAdjustmentDto): ErpRowActionItem[] {
    const isDraft = adj.status === "DRAFT";
    return [
      { id: "view", label: "View Details", icon: Eye, onSelect: () => router.push(`/inventory/adjustments/${adj.id}`) },
      { id: "print", label: "Print Voucher", icon: Printer, onSelect: () => props.onPreviewPrint(adj) },
      { id: "pdf", label: downloadingPdf ? "Downloading..." : "Download PDF", icon: Download, disabled: downloadingPdf, onSelect: () => props.onDownloadPdf(adj) },
      ...(canMutate && isDraft
        ? [
            { id: "submit", label: "Submit for Approval", icon: Send, disabled: submitting, onSelect: () => props.onSubmitDraft(adj) },
            { id: "cancel", label: "Cancel Draft", icon: Ban, tone: "danger" as const, disabled: submitting, onSelect: () => props.onCancelDraft(adj) },
          ]
        : []),
    ];
  }

  return (
    <>
      <AdjustmentMobileCards {...props} />
      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName="min-w-[820px]"
        head={
          <tr>
            <th className="px-4 py-3">Adjustment No</th>
            <th className="px-3 py-3">Date & Branch</th>
            <th className="px-3 py-3">Reason</th>
            <th className="px-3 py-3 text-right">SKUs</th>
            <th className="px-3 py-3 text-right">Value Impact</th>
            <th className="px-3 py-3">Created By</th>
            <th className="px-3 py-3">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        }
      >
        {adjustments.map((adj) => (
          <tr key={adj.id} className="transition-colors hover:bg-bg/40">
            <td className="px-4 py-3 font-mono font-semibold">
              <Link href={`/inventory/adjustments/${adj.id}`} className="text-accent hover:underline">
                {adj.adjustment_number}
              </Link>
            </td>
            <td className="px-3 py-3">
              <div className="font-medium text-ink">{adj.branch_name ?? "Branch"}</div>
              <div className="text-[11px] text-muted">{formatDateId(adj.adjustment_date, "—")}</div>
            </td>
            <td className="px-3 py-3">
              <ErpStatusBadge tone="neutral" mono={false}>
                {formatEnumLabel(adj.reason_code)}
              </ErpStatusBadge>
            </td>
            <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">{adj.lines.length}</td>
            <td className={cn("px-3 py-3 text-right font-mono font-semibold tabular-nums", adj.total_value_impact > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
              {adj.total_value_impact > 0 ? "+" : ""}
              {formatIdr(adj.total_value_impact)}
            </td>
            <td className="px-3 py-3">
              {adj.created_by_name ? <ErpUserCell name={adj.created_by_name} /> : <span className="text-muted">—</span>}
            </td>
            <td className="px-3 py-3">
              <ErpStatusBadge tone={resolveAdjustmentStatusTone(adj.status)} mono={false}>
                {formatEnumLabel(adj.status)}
              </ErpStatusBadge>
            </td>
            <td className="px-4 py-3 text-right">
              <ErpRowActionMenu ariaLabel={`Actions for ${adj.adjustment_number}`} items={rowActions(adj)} />
            </td>
          </tr>
        ))}
      </ErpTableShell>
    </>
  );
}
