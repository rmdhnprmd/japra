"use client";

import { ShieldCheck, UserPlus } from "lucide-react";
import {
  formatSupplierBankSummary,
  parseSupplierPaymentTermsDays,
  type SupplierFormValues,
} from "@/components/erp/purchasing/suppliers/supplierFormUtils";
import {
  ErpDossierRail,
  type ErpDossierSpecRow,
} from "@/components/erp/shared/documents/ErpDossierRail";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";

interface SupplierCreateDossierRailProps {
  values: SupplierFormValues;
  submitting: boolean;
  codeTaken?: boolean;
}

/**
 * Supplier-specific adapter over the shared ErpDossierRail.
 */
export function SupplierCreateDossierRail({
  values,
  submitting,
  codeTaken = false,
}: SupplierCreateDossierRailProps) {
  const trimmedCode = values.code.trim().toUpperCase();
  const trimmedName = values.name.trim();
  const trimmedPicName = values.picName.trim();
  const trimmedEmail = values.email.trim();
  const trimmedPhone = values.phone.trim();
  const trimmedNpwp = values.npwp.trim();
  const trimmedAddress = values.address.trim();
  const trimmedBankHolder = values.bankHolder.trim();

  const termsDays = parseSupplierPaymentTermsDays(values.termsDays);
  const bankSummary = formatSupplierBankSummary(values);

  const requiredChecks = [
    Boolean(trimmedCode) && !codeTaken,
    Boolean(trimmedName),
    Boolean(trimmedPicName),
    Boolean(trimmedAddress),
  ];
  const completedRequired = requiredChecks.filter(Boolean).length;
  const isReady =
    Boolean(trimmedCode) &&
    !codeTaken &&
    Boolean(trimmedName) &&
    Boolean(trimmedPicName) &&
    Boolean(trimmedAddress);

  const specRows: ErpDossierSpecRow[] = [
    { label: "Supplier Code", value: trimmedCode || "—", mono: true },
    { label: "PIC Name", value: trimmedPicName || "—" },
    { label: "Contact Email", value: trimmedEmail || "—" },
    { label: "Phone", value: trimmedPhone || "—", mono: true },
    { label: "Tax ID / NPWP", value: trimmedNpwp || "—", mono: true },
    { label: "Account Holder", value: trimmedBankHolder || "—" },
  ];

  return (
    <ErpDossierRail
      entityName={trimmedName}
      untitledLabel="Untitled Supplier"
      avatarSrc={values.avatarDataUrl}
      avatarFallbackName="New Supplier"
      subtitle={trimmedCode || "No code yet"}
      ready={isReady}
      completedRequired={completedRequired}
      totalRequired={requiredChecks.length}
      highlight={
        <>
          <p className="text-[11.5px] font-medium text-muted">
            Default Settlement Terms
          </p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-ink">
            {termsDays === 0 ? "COD" : `NET ${termsDays} days`}
          </p>
          <p className="mt-1.5 text-xs text-muted">
            Disbursement bank:{" "}
            <span className="font-mono font-medium text-ink">{bankSummary}</span>
          </p>
        </>
      }
      rows={specRows}
      governanceNote={{
        icon: ShieldCheck,
        title: "SoD Anti-Fraud Bank Governance",
        description:
          "Initial bank details activate immediately upon registration. Any later edits to bank accounts automatically route through the Approval Inbox first.",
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
          <span>{submitting ? "Saving Supplier..." : "Create Supplier"}</span>
        </ErpButton>
      }
      cancelHref="/purchasing/suppliers"
      cancelLabel="Discard & Return to Suppliers"
    />
  );
}
