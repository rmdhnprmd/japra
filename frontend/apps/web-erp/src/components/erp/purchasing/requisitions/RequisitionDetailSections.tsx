"use client";

import type { PurchaseRequisitionDetailDto } from "@japra/api-contract";
import { Building2, CalendarClock, Flag, UserRound } from "lucide-react";
import {
  PurchasingDetailBranchField,
  PurchasingDetailNotesBlock,
} from "@/components/erp/purchasing/shared/PurchasingDetailBlocks";
import {
  ErpDetailField,
  ErpDetailFieldGrid,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpSectionHeader } from "@/components/erp/shared/ui/ErpSectionHeader";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { resolvePrPriorityTone } from "./prUtils";

export function RequisitionDetailSections({
  requisition,
}: {
  requisition: PurchaseRequisitionDetailDto;
}) {
  return (
    <>
      <section aria-label="Requisition header" className="py-7 first:pt-0">
        <ErpDetailFieldGrid>
          <ErpDetailField icon={UserRound} label="Requested By">
            <span className="font-medium text-ink">
              {requisition.requested_by_name ?? "Staff"}
            </span>
          </ErpDetailField>

          <ErpDetailField
            icon={Building2}
            label="Department / Cost Center"
            muted={!requisition.department_or_cost_center}
          >
            {requisition.department_or_cost_center || "General Procurement"}
          </ErpDetailField>

          <PurchasingDetailBranchField
            branchName={requisition.branch_name}
            branchCode={requisition.branch_code}
            label="Requesting Branch"
          />

          <ErpDetailField
            icon={CalendarClock}
            label="Needed By"
            mono={Boolean(requisition.needed_by_date)}
            muted={!requisition.needed_by_date}
          >
            {requisition.needed_by_date
              ? formatDateId(requisition.needed_by_date)
              : "Not specified"}
          </ErpDetailField>

          <ErpDetailField icon={Flag} label="Priority">
            <ErpStatusBadge tone={resolvePrPriorityTone(requisition.priority)}>
              {formatEnumLabel(requisition.priority)}
            </ErpStatusBadge>
          </ErpDetailField>
        </ErpDetailFieldGrid>

        {requisition.justification ? (
          <div className="mt-5 rounded-xl border border-line bg-bg/50 p-3.5 text-xs">
            <p className="font-semibold text-ink">Business Justification</p>
            <p className="mt-1 whitespace-pre-wrap text-muted">
              {requisition.justification}
            </p>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="requisition-requested-items-heading" className="border-t border-line py-7">
        <ErpSectionHeader
          id="requisition-requested-items-heading"
          title="Requested Items"
          meta={`${requisition.lines.length} ${requisition.lines.length === 1 ? "item" : "items"}`}
          className="mb-3"
        />
        <ErpTableShell
          scrollable={false}
          className="rounded-xl"
          bodyClassName="divide-y divide-line"
          head={
            <tr>
              <th className="px-3 py-2 font-medium">SKU / Product</th>
              <th className="px-3 py-2 font-medium text-right">Qty</th>
              <th className="px-3 py-2 font-medium text-right">Est. Unit Price</th>
              <th className="px-3 py-2 font-medium text-right">Est. Total</th>
              <th className="px-3 py-2 font-medium">Preferred Supplier</th>
            </tr>
          }
        >
          {requisition.lines.map((line) => (
            <tr key={line.id}>
              <td className="px-3 py-2.5">
                <p className="font-medium text-ink">
                  {line.product_name ?? "Product"}
                </p>
                <p className="font-mono text-[11px] text-muted">
                  {line.sku} {line.base_uom ? `· ${line.base_uom}` : ""}
                </p>
                {line.notes ? (
                  <p className="mt-0.5 text-[11px] text-muted">{line.notes}</p>
                ) : null}
              </td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">
                {line.qty_requested}
              </td>
              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-muted">
                {formatIdr(line.estimated_unit_price)}
              </td>
              <td className="px-3 py-2.5 text-right font-mono font-medium tabular-nums text-ink">
                {formatIdr(line.estimated_line_total)}
              </td>
              <td className="px-3 py-2.5 text-muted">
                {line.preferred_supplier_name ?? "Any vendor"}
              </td>
            </tr>
          ))}
        </ErpTableShell>

        <PurchasingDetailNotesBlock
          title="Additional Notes"
          notes={requisition.notes}
        />
      </section>
    </>
  );
}
