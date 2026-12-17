"use client";

import {
  ErpDetailBranchField,
  ErpDetailNotesBlock,
  ErpDetailPartyPicField,
} from "@/components/erp/shared/documents/ErpSplitDetailShell";

/**
 * Reusable Supplier PIC detail field with email link and phone fallback.
 */
export function PurchasingDetailSupplierPicField({
  picName,
  email,
  phone,
}: {
  picName?: string | null;
  email?: string | null;
  phone?: string | null;
}) {
  return (
    <ErpDetailPartyPicField
      label="Supplier PIC"
      picName={picName}
      email={email}
      phone={phone}
    />
  );
}

/**
 * Reusable Receiving Branch detail field showing branch name and optional monospace code.
 */
export function PurchasingDetailBranchField({
  branchName,
  branchCode,
  label = "Receiving Branch",
}: {
  branchName?: string | null;
  branchCode?: string | null;
  label?: string;
}) {
  return (
    <ErpDetailBranchField
      branchName={branchName}
      branchCode={branchCode}
      label={label}
    />
  );
}

/**
 * Hairline-separated notes block placed at the bottom of a Purchasing detail line-items section.
 */
export function PurchasingDetailNotesBlock({
  title,
  notes,
}: {
  title: string;
  notes?: string | null;
}) {
  return <ErpDetailNotesBlock title={title} notes={notes} />;
}
