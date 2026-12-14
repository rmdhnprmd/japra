"use client";

import type { PurchaseRequisitionDetailDto } from "@japra/api-contract";
import Link from "next/link";
import {
  ErpDocumentAuditCard,
  type ErpDocumentAuditEntry,
} from "@/components/erp/shared/documents/ErpDocumentAuditCard";
import { ErpDocumentSignaturesCard } from "@/components/erp/shared/documents/ErpDocumentSignaturesCard";
import {
  ErpDetailFinancialBlock,
  ErpDetailRail,
  ErpDetailRailSection,
  ErpDetailSpecList,
  type ErpDetailSpecRow,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { resolvePrStatusTone } from "./prUtils";

function buildPrAuditEntries(
  pr: PurchaseRequisitionDetailDto,
): ErpDocumentAuditEntry[] {
  return [
    { label: "Created", actor: pr.requested_by_name ?? "Staff", timestamp: pr.created_at },
    ...(pr.submitted_at
      ? [{ label: "Submitted", actor: pr.requested_by_name ?? "Staff", timestamp: pr.submitted_at }]
      : []),
    ...(pr.approved_by_name || pr.approved_at
      ? [{ label: "Approved", actor: pr.approved_by_name ?? "Approver", timestamp: pr.approved_at }]
      : []),
    ...(pr.converted_at
      ? [{ label: "Converted", actor: "Purchasing", timestamp: pr.converted_at }]
      : []),
  ];
}

export function RequisitionDetailSidebar({
  requisition,
}: {
  requisition: PurchaseRequisitionDetailDto;
}) {
  const totalQty = requisition.lines.reduce((s, l) => s + l.qty_requested, 0);
  const specRows: ErpDetailSpecRow[] = [
    { label: "PR No.", value: requisition.pr_number, mono: true },
    {
      label: "Status",
      value: (
        <ErpStatusBadge tone={resolvePrStatusTone(requisition.status)}>
          {formatEnumLabel(requisition.status)}
        </ErpStatusBadge>
      ),
    },
    { label: "Requested By", value: requisition.requested_by_name ?? "Staff" },
    ...(requisition.approved_by_name
      ? [{ label: "Approved By", value: requisition.approved_by_name }]
      : []),
  ];

  return (
    <ErpDetailRail>
      <ErpDetailRailSection>
        <ErpDetailFinancialBlock
          totalLabel="Estimated Total"
          total={requisition.estimated_total}
          summaryText={`${requisition.lines.length} line(s) · ${totalQty} total qty`}
        />
      </ErpDetailRailSection>

      <ErpDetailRailSection title="Document Details">
        <ErpDetailSpecList rows={specRows} />
      </ErpDetailRailSection>

      {requisition.rfqs.length > 0 || requisition.purchase_orders.length > 0 ? (
        <ErpDetailRailSection title="Downstream Documents">
          <div className="space-y-2 text-xs">
            {requisition.rfqs.map((rfq) => (
              <Link
                key={rfq.id}
                href={`/purchasing/rfqs/${rfq.id}`}
                className="flex items-center justify-between rounded-lg border border-line bg-bg/50 px-2.5 py-2 hover:border-accent"
              >
                <span className="font-mono font-medium text-accent">{rfq.rfq_number}</span>
                <span className="text-[11px] text-muted">{formatEnumLabel(rfq.status)}</span>
              </Link>
            ))}
            {requisition.purchase_orders.map((po) => (
              <Link
                key={po.id}
                href={`/purchasing/orders/${po.id}`}
                className="flex items-center justify-between rounded-lg border border-line bg-bg/50 px-2.5 py-2 hover:border-accent"
              >
                <div>
                  <p className="font-mono font-medium text-accent">{po.po_number}</p>
                  <p className="text-[11px] text-muted">{po.supplier_name}</p>
                </div>
                <span className="font-mono text-[11px] text-ink">
                  {formatIdr(po.total_amount)}
                </span>
              </Link>
            ))}
          </div>
        </ErpDetailRailSection>
      ) : null}

      <ErpDetailRailSection>
        <ErpDocumentAuditCard
          variant="sheet"
          entries={buildPrAuditEntries(requisition)}
          timeline={requisition.audit_timeline}
        />
      </ErpDetailRailSection>

      {requisition.requester_signature || requisition.approver_signature ? (
        <ErpDetailRailSection>
          <ErpDocumentSignaturesCard
            variant="sheet"
            title="Signatures"
            creatorSignature={requisition.requester_signature}
            creatorSignedAt={requisition.requester_signed_at}
            showApprover
            approverSignature={requisition.approver_signature}
            approvedAt={requisition.approved_at}
          />
        </ErpDetailRailSection>
      ) : null}
    </ErpDetailRail>
  );
}
