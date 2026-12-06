"use client";

import type { CustomerDto } from "@japra/api-contract";
import { ShieldAlert, Trash2 } from "lucide-react";
import {
  ErpSheetConfirmModal,
  ErpSheetSummaryStrip,
} from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";
import { formatIdr } from "@/lib/workspace/formatters";

type DeletableCustomer = Pick<CustomerDto, "id" | "code" | "name"> &
  Partial<Pick<CustomerDto, "open_ar_balance" | "credit_limit">>;

interface CustomerDeleteModalProps {
  open: boolean;
  customer: DeletableCustomer | null;
  submitting: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onExited?: () => void;
  onConfirm: (customerId: string) => Promise<boolean>;
}

export function CustomerDeleteModal({
  open,
  customer,
  submitting,
  errorMessage,
  onClose,
  onExited,
  onConfirm,
}: CustomerDeleteModalProps) {
  const openArBalance = customer?.open_ar_balance ?? 0;
  const hasOpenExposure = openArBalance > 0;

  return (
    <ErpSheetConfirmModal
      open={open && Boolean(customer)}
      onClose={onClose}
      onExited={onExited}
      title="Delete Customer"
      titleId="delete-customer-modal-title"
      code={customer?.code}
      codeTitle="Customer code"
      subtitle={customer?.name}
      panelClassName="w-full max-w-md"
      submitting={submitting}
      cancelLabel="Cancel"
      confirmLabel={submitting ? "Deleting..." : "Delete Customer"}
      confirmIcon={<Trash2 className="size-3.5" aria-hidden />}
      confirmVariant="danger"
      footerNote="Soft delete · Audit records preserved"
      errorTitle="Unable to Delete"
      errorMessage={errorMessage}
      onConfirm={() => {
        if (customer) return onConfirm(customer.id);
      }}
    >
      {hasOpenExposure ? (
        <section className="pb-5">
          <ErpSheetSummaryStrip
            items={[
              {
                label: "Open AR Exposure",
                value: formatIdr(openArBalance),
                mono: true,
                tone: "danger",
              },
              {
                label: "Credit Limit",
                value: formatIdr(customer?.credit_limit ?? 0),
                mono: true,
                tone: "muted",
              },
            ]}
          />
        </section>
      ) : null}

      <section className="py-5 first:pt-0">
        <p className="text-[13px] leading-relaxed text-muted">
          This customer will be soft-deleted and hidden from the active
          directory. Existing quotations, sales orders, and invoices remain
          intact for audit and financial records.
        </p>
      </section>

      <section className="pt-5">
        <ErpGovernanceNote
          icon={ShieldAlert}
          tone="warning"
          title="Deletion Guardrail"
        >
          Deletion is blocked if this customer still has open or unpaid invoices
          or active sales orders.
        </ErpGovernanceNote>
      </section>
    </ErpSheetConfirmModal>
  );
}
