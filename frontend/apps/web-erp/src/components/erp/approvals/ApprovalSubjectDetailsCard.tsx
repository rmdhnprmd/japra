import type { ApprovalSubjectDetailsDto } from "@japra/api-contract";
import {
  PoSubjectDetails,
  SupplierBankChangeSubjectDetails,
  SupplierBillSubjectDetails,
} from "./ApprovalSubjectVariants";

interface ApprovalSubjectDetailsCardProps {
  details: ApprovalSubjectDetailsDto | null | undefined;
}

export function ApprovalSubjectDetailsCard({ details }: ApprovalSubjectDetailsCardProps) {
  if (!details) return null;
  if (details.kind === "SUPPLIER_BANK_CHANGE") {
    return <SupplierBankChangeSubjectDetails details={details} />;
  }
  if (details.kind === "PO") {
    return <PoSubjectDetails details={details} />;
  }
  return <SupplierBillSubjectDetails details={details} />;
}
