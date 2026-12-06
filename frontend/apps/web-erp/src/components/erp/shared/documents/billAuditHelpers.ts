import type { ErpDocumentAuditEntry } from "./ErpDocumentAuditCard";

export interface SupplierBillAuditSource {
  created_by_name?: string | null;
  created_at?: string | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  approved_by_name?: string | null;
  approved_at?: string | null;
  paid_by_name?: string | null;
  paid_at?: string | null;
  last_payment_reference?: string | null;
}

/**
 * Shared milestone audit entry builder for Purchasing and Finance AP Supplier Bill details.
 */
export function buildSupplierBillAuditEntries(
  bill: SupplierBillAuditSource,
): ErpDocumentAuditEntry[] {
  return [
    {
      label: "Created",
      actor: bill.created_by_name ?? "Staff",
      timestamp: bill.created_at,
    },
    ...(bill.verified_by_name || bill.verified_at
      ? [
          {
            label: "Verified (3-Way)",
            actor: bill.verified_by_name ?? "Verified",
            timestamp: bill.verified_at,
          },
        ]
      : []),
    ...(bill.approved_by_name || bill.approved_at
      ? [
          {
            label: "Approved",
            actor: bill.approved_by_name ?? "Approved",
            timestamp: bill.approved_at,
          },
        ]
      : []),
    ...(bill.paid_at || bill.last_payment_reference
      ? [
          {
            label: "Last Payment",
            actor: bill.last_payment_reference ?? bill.paid_by_name ?? "Settled",
            timestamp: bill.paid_at,
          },
        ]
      : []),
  ];
}
