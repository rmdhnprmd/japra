import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErpDocumentCardLineRow } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpFormSectionCard } from "@/components/erp/shared/forms/ErpFormPrimitives";

export interface ErpQueueRow {
  id: string;
  left: ReactNode;
  right: ReactNode;
  href?: string;
}

interface ErpQueueCardProps {
  title: string;
  rows: ErpQueueRow[];
}

/**
 * Generic reusable queue summary card for pending or recently submitted ERP items.
 * Supports optional row deep-links into module or approval detail views.
 */
export function ErpQueueCard({ title, rows }: ErpQueueCardProps) {
  if (rows.length === 0) return null;

  return (
    <ErpFormSectionCard title={title} headerBorder={false}>
      <div className="mt-3.5 space-y-2 text-xs">
        {rows.map((row) =>
          row.href ? (
            <Link
              key={row.id}
              href={row.href}
              className="group block rounded-lg transition hover:ring-1 hover:ring-accent/40"
            >
              <ErpDocumentCardLineRow
                name={<span className="transition group-hover:text-accent">{row.left}</span>}
                metrics={
                  <span className="inline-flex items-center gap-1.5">
                    <span>{row.right}</span>
                    <ArrowRight
                      className="size-3 text-accent opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100"
                      aria-hidden
                    />
                  </span>
                }
              />
            </Link>
          ) : (
            <ErpDocumentCardLineRow key={row.id} name={row.left} metrics={row.right} />
          ),
        )}
      </div>
    </ErpFormSectionCard>
  );
}
