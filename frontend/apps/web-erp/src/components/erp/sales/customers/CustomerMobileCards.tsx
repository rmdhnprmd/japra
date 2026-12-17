"use client";

import type { CustomerDto } from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildCustomerRowActions } from "@/components/erp/sales/customers/buildCustomerRowActions";
import { CustomerLocationBadge } from "@/components/erp/sales/shared/SalesCustomerPartyMeta";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";

interface CustomerMobileCardsProps {
  customers: CustomerDto[];
  canMutate: boolean;
  submitting: boolean;
  onProposeLimit: (customer: CustomerDto) => void;
  onEditCustomer: (customer: CustomerDto) => void;
  onDeleteCustomer: (customer: CustomerDto) => void;
  onRestoreCustomer?: (customer: CustomerDto) => void;
}

/** Responsive stacked card list for B2B customers below the `lg` breakpoint. */
export function CustomerMobileCards({
  customers,
  canMutate,
  submitting,
  onProposeLimit,
  onEditCustomer,
  onDeleteCustomer,
  onRestoreCustomer,
}: CustomerMobileCardsProps) {
  const router = useRouter();

  return (
    <div className="space-y-3 lg:hidden">
      {customers.map((customer) => {
        const detailHref = `/sales/customers/${customer.id}`;
        const email = customer.contact_email?.trim() ?? "";
        const phone = customer.phone_number?.trim() ?? "";
        const contactParts = [email, phone].filter(Boolean);
        const locationName = customer.location_name?.trim() ?? "";
        const isPendingLimit = customer.credit_limit_change_status === "PENDING_APPROVAL";
        const hasBadges = Boolean(customer.deleted_at) || Boolean(locationName) || isPendingLimit;
        const rowActions = buildCustomerRowActions({
          customer,
          canMutate,
          submitting,
          onOpenDetails: () => router.push(detailHref),
          onEditCustomer,
          onProposeLimit,
          onDeleteCustomer,
          onRestoreCustomer,
        });

        return (
          <ErpDocumentCard
            key={customer.id}
            documentNumber={
              <Link href={detailHref} className="hover:underline">
                {customer.code}
              </Link>
            }
            badges={
              hasBadges ? (
                <>
                  {customer.deleted_at ? <ErpStatusBadge tone="danger">Deleted</ErpStatusBadge> : null}
                  {locationName ? <CustomerLocationBadge locationName={locationName} /> : null}
                  {isPendingLimit ? <ErpStatusBadge tone="warning">Limit pending</ErpStatusBadge> : null}
                </>
              ) : undefined
            }
            subtitle={
              <Link href={detailHref} className="group block max-w-full">
                <ErpUserCell
                  src={customer.avatar_data_url}
                  name={customer.name}
                  nameClassName="transition-colors group-hover:text-accent group-hover:underline"
                  subtitle={customer.pic_name ? `PIC: ${customer.pic_name}` : undefined}
                  subtitleClassName="truncate font-sans text-[11px]"
                  size="sm"
                />
              </Link>
            }
            meta={
              contactParts.length > 0 ? (
                <span className="break-words">{contactParts.join(" · ")}</span>
              ) : (
                "No contact info"
              )
            }
            totalAmount={formatIdr(customer.credit_limit)}
            breakdown={
              isPendingLimit ? (
                <span className="font-medium text-warning-ink">
                  Pending: {formatIdr(customer.pending_credit_limit ?? 0)}
                </span>
              ) : (
                "Credit limit"
              )
            }
            summarySlot={
              <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
                <span className="text-muted">Available:</span>
                <span className="font-mono font-semibold text-[var(--tint-ink-mint)]">
                  {formatIdr(customer.available_credit)}
                </span>
              </span>
            }
            quickActions={rowActions}
            quickActionsAriaLabel={`Actions for customer ${customer.name}`}
            detailHref={detailHref}
            detailLabel="Details"
          />
        );
      })}
      <ErpAttachedPagination />
    </div>
  );
}
