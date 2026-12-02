import type { GrnDetailDto } from "@japra/api-contract";
import { AlertTriangle, FileText, Package } from "lucide-react";
import Link from "next/link";
import type { ErpDocumentMetaItem } from "@/components/erp/shared/documents/ErpDocumentDetailShell";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";

export interface GrnDetailTotals {
  received: number;
  damaged: number;
  value: number;
}

export function buildGrnMetadataItems(grn: GrnDetailDto): ErpDocumentMetaItem[] {
  return [
    {
      label: "Linked PO",
      value: grn.purchase_order_id ? (
        <Link
          href={`/purchasing/orders/${grn.purchase_order_id}`}
          className="text-accent hover:underline"
        >
          {grn.po_number ?? grn.purchase_order_id}
        </Link>
      ) : (
        "—"
      ),
      mono: true,
    },
    {
      label: "Supplier & Branch",
      value: grn.supplier_name ?? "—",
      subvalue: grn.branch_name ?? undefined,
    },
    {
      label: "Vendor Delivery No",
      value: grn.vendor_delivery_no ?? "Not recorded",
      mono: Boolean(grn.vendor_delivery_no),
    },
    {
      label: "Received By",
      value: grn.received_by_name ?? "Warehouse",
      subvalue: formatDateTimeId(grn.received_at),
    },
  ];
}

export function GrnDetailSidebar({
  lineCount,
  totals,
}: {
  lineCount: number;
  totals: GrnDetailTotals;
}) {
  return (
    <ErpFormSectionCard icon={FileText} title="Receipt Summary">
      <dl className="mt-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted">Line Items</dt>
          <dd className="font-mono font-semibold text-ink">{lineCount}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted">Good Qty Received</dt>
          <dd className="font-mono font-semibold text-ink">{totals.received}</dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-muted">Damaged / RTV Qty</dt>
          <dd className="font-mono font-semibold text-amber-600 dark:text-amber-400">
            {totals.damaged}
          </dd>
        </div>
        <div className="flex items-center justify-between border-t border-line pt-2.5 text-sm font-semibold text-ink">
          <dt>Total Receipt Value</dt>
          <dd className="font-mono">{formatIdr(totals.value)}</dd>
        </div>
      </dl>
    </ErpFormSectionCard>
  );
}

export function GrnDetailBody({ grn }: { grn: GrnDetailDto }) {
  const isReversed = grn.status === "REVERSED";

  return (
    <>
      {isReversed ? (
        <ErpCallout
          tone="danger"
          size="sm"
          icon={<AlertTriangle className="size-4 shrink-0" aria-hidden />}
        >
          <div>
            <p className="font-semibold">
              Reversed by {grn.reversed_by_name ?? "Staff"} on{" "}
              {formatDateTimeId(grn.reversed_at ?? null)}
            </p>
            {grn.reversal_reason ? (
              <p className="mt-0.5 text-xs">Reason: {grn.reversal_reason}</p>
            ) : null}
          </div>
        </ErpCallout>
      ) : null}

      <ErpFormSectionCard
        icon={Package}
        title={`Received Items (${grn.lines.length})`}
        description="Physical inspection quantities and unit cost valuation posted to inventory."
        headerBorder={false}
      >
        <div className="mt-3">
          <ErpTableShell
            head={
              <tr>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5 text-right">Good Qty</th>
                <th className="px-4 py-2.5 text-right">Damaged / RTV</th>
                <th className="px-4 py-2.5 text-right">Unit Cost</th>
                <th className="px-4 py-2.5 text-right">Line Value</th>
              </tr>
            }
          >
            {grn.lines.map((line) => (
              <tr key={line.id} className="hover:bg-surface-2/30">
                <td className="px-4 py-3">
                  <p className="font-medium text-ink">{line.product_name ?? "Product"}</p>
                  {line.sku ? (
                    <p className="font-mono text-[10.5px] text-accent">{line.sku}</p>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-ink">
                  {line.received_qty} {line.uom_name}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {line.damaged_qty}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                  {formatIdr(line.unit_cost)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-ink">
                  {formatIdr(line.line_total)}
                </td>
              </tr>
            ))}
          </ErpTableShell>
        </div>
      </ErpFormSectionCard>

      {grn.notes ? (
        <ErpCallout tone="neutral" size="sm">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Inspection Notes
            </p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{grn.notes}</p>
          </div>
        </ErpCallout>
      ) : null}
    </>
  );
}
