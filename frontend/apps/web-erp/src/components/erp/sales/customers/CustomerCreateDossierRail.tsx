"use client";

import { ShieldCheck, UserPlus } from "lucide-react";
import {
  hasRequiredCustomerProfileFields,
  parseCreditLimit,
  parsePaymentTermsDays,
  type CustomerFormValues,
} from "@/components/erp/sales/customers/customerFormUtils";
import {
  ErpDossierRail,
  type ErpDossierSpecRow,
} from "@/components/erp/shared/documents/ErpDossierRail";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { formatIdr } from "@/lib/workspace/formatters";

interface CustomerCreateDossierRailProps {
  values: CustomerFormValues;
  submitting: boolean;
  codeTaken?: boolean;
}

/**
 * Customer-specific adapter over the shared ErpDossierRail.
 */
export function CustomerCreateDossierRail({
  values,
  submitting,
  codeTaken = false,
}: CustomerCreateDossierRailProps) {
  const trimmedCode = values.code.trim().toUpperCase();
  const trimmedName = values.name.trim();
  const trimmedPic = values.picName.trim();
  const trimmedLocation = values.locationName.trim();
  const trimmedEmail = values.email.trim();
  const trimmedNpwp = values.npwp.trim();

  const termsDays = parsePaymentTermsDays(values.termsDays);
  const creditLimit = parseCreditLimit(values.creditLimit);

  const requiredChecks = [
    Boolean(trimmedCode) && !codeTaken,
    Boolean(trimmedName),
    Boolean(trimmedPic),
    Boolean(trimmedEmail),
    Boolean(values.phone.trim()),
  ];
  const completedRequired = requiredChecks.filter(Boolean).length;
  const isReady =
    Boolean(trimmedCode) &&
    !codeTaken &&
    hasRequiredCustomerProfileFields(values);

  const subtitle = [trimmedCode || "No code yet", trimmedLocation || null]
    .filter(Boolean)
    .join(" · ");

  const specRows: ErpDossierSpecRow[] = [
    { label: "Customer Code", value: trimmedCode || "—", mono: true },
    { label: "PIC", value: trimmedPic || "—" },
    { label: "Location", value: trimmedLocation || "—" },
    { label: "Billing Email", value: trimmedEmail || "—" },
    { label: "Tax ID / NPWP", value: trimmedNpwp || "—", mono: true },
  ];

  return (
    <ErpDossierRail
      entityName={trimmedName}
      untitledLabel="Untitled Customer"
      avatarSrc={values.avatarDataUrl}
      avatarFallbackName="New Customer"
      subtitle={subtitle}
      ready={isReady}
      completedRequired={completedRequired}
      totalRequired={requiredChecks.length}
      highlight={
        <>
          <p className="text-[11.5px] font-medium text-muted">
            Initial Credit Limit
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
            {formatIdr(creditLimit)}
          </p>
          <p className="mt-1.5 text-xs text-muted">
            Settlement terms:{" "}
            <span className="font-mono font-medium text-ink">
              {termsDays === 0 ? "COD / NET 0 days" : `NET ${termsDays} days`}
            </span>
          </p>
        </>
      }
      rows={specRows}
      governanceNote={{
        icon: ShieldCheck,
        title: "Credit Limit Governance",
        description:
          "The initial credit limit takes effect immediately upon registration. Future adjustments route through the Approval Inbox.",
      }}
      submitAction={
        <ErpButton
          type="submit"
          variant="primary"
          size="lg"
          rounded="xl"
          fullWidth
          disabled={submitting || codeTaken}
          className="gap-2"
        >
          <UserPlus className="size-4" aria-hidden />
          <span>{submitting ? "Saving Customer..." : "Create Customer"}</span>
        </ErpButton>
      }
      cancelHref="/sales/customers"
      cancelLabel="Discard & Return to Customers"
    />
  );
}
