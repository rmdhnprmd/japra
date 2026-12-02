"use client";

import {
  ErpFormField,
  ErpInput,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface SupplierBillMetadataFieldsProps {
  isCreate: boolean;
  idPrefix: string;
  vendorInvoiceNo: string;
  taxInvoiceNo: string;
  notes: string;
  onVendorInvoiceNoChange: (value: string) => void;
  onTaxInvoiceNoChange: (value: string) => void;
  onNotesChange: (value: string) => void;
}

/**
 * Vendor invoice numbers, tax invoice metadata, and verification notes for a Supplier Bill.
 */
export function SupplierBillMetadataFields({
  isCreate,
  idPrefix,
  vendorInvoiceNo,
  taxInvoiceNo,
  notes,
  onVendorInvoiceNoChange,
  onTaxInvoiceNoChange,
  onNotesChange,
}: SupplierBillMetadataFieldsProps) {
  return (
    <>
      <ErpFormField htmlFor={`${idPrefix}-vendor-invoice-no`} label="Vendor Invoice No.">
        <ErpInput
          id={`${idPrefix}-vendor-invoice-no`}
          name={isCreate ? "vendor_invoice_no" : undefined}
          type="text"
          maxLength={100}
          placeholder="e.g., INV/SUP/2026/088"
          value={vendorInvoiceNo}
          onChange={(e) => onVendorInvoiceNoChange(e.target.value)}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-tax-invoice-no`}
        label="Tax Invoice (Faktur Pajak) No. (Optional)"
      >
        <ErpInput
          id={`${idPrefix}-tax-invoice-no`}
          name={isCreate ? "tax_invoice_no" : undefined}
          type="text"
          maxLength={100}
          placeholder="e.g., 010.005-26.12345678"
          value={taxInvoiceNo}
          onChange={(e) => onTaxInvoiceNoChange(e.target.value)}
        />
      </ErpFormField>

      <ErpFormField
        htmlFor={`${idPrefix}-notes`}
        label="Notes / Verification Remarks"
        className="sm:col-span-2"
      >
        {isCreate ? (
          <ErpTextarea
            id={`${idPrefix}-notes`}
            name="notes"
            rows={2}
            maxLength={500}
            placeholder="Additional notes for Finance / 3-way match..."
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        ) : (
          <ErpInput
            id={`${idPrefix}-notes`}
            type="text"
            maxLength={500}
            placeholder="Additional notes for Finance / 3-way match..."
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
          />
        )}
      </ErpFormField>
    </>
  );
}
