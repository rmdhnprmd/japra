import type { ReactNode } from "react";
import { ErpDocumentCardLineRow } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface ErpQueueRow {
  id: string;
  left: ReactNode;
  right: ReactNode;
}

interface ErpQueueCardProps {
  title: string;
  rows: ErpQueueRow[];
}

/**
 * Generic reusable queue summary card for pending or recently submitted ERP items.
 * Use for any domain (finance, approvals, inventory, etc.) that needs a compact row list.
 */
export function ErpQueueCard({ title, rows }: ErpQueueCardProps) {
  if (rows.length === 0) return null;

  return (
    <ErpFormSectionCard title={title} headerBorder={false}>
      <div className="mt-3.5 space-y-2 text-xs">
        {rows.map((row) => (
          <ErpDocumentCardLineRow key={row.id} name={row.left} metrics={row.right} />
        ))}
      </div>
    </ErpFormSectionCard>
  );
}
