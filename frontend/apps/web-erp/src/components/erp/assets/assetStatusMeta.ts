import type {
  AssetDepreciationRunStatus,
  AssetDisposalStatus,
  AssetTicketStatus,
  FixedAssetStatus,
} from "@japra/api-contract";

export type BadgeTone = "neutral" | "surface" | "mint" | "sky" | "lavender" | "peach" | "warning" | "danger";

export const ASSET_STATUS_META: Record<FixedAssetStatus, { label: string; tone: BadgeTone }> = {
  ASSET_REGISTERED: { label: "Registered", tone: "neutral" },
  IN_SERVICE: { label: "In Service", tone: "mint" },
  MAINTENANCE_SCHEDULED: { label: "Maintenance Scheduled", tone: "warning" },
  DEPRECIATED: { label: "Depreciated", tone: "sky" },
  DISPOSED: { label: "Disposed", tone: "danger" },
};

export const TICKET_STATUS_META: Record<AssetTicketStatus, { label: string; tone: BadgeTone }> = {
  OPEN: { label: "Open", tone: "neutral" },
  SCHEDULED: { label: "Scheduled", tone: "sky" },
  PENDING_APPROVAL: { label: "Pending Approval", tone: "warning" },
  APPROVED: { label: "Approved", tone: "lavender" },
  COMPLETED: { label: "Completed", tone: "mint" },
  CANCELLED: { label: "Cancelled", tone: "danger" },
};

export const RUN_STATUS_META: Record<AssetDepreciationRunStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  PENDING_APPROVAL: { label: "Escalated (TA)", tone: "warning" },
  VERIFIED_POSTED: { label: "Verified & Posted", tone: "mint" },
};

export const DISPOSAL_STATUS_META: Record<AssetDisposalStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Requested (Draft)", tone: "neutral" },
  BOOK_VALUE_VERIFIED: { label: "Book Value Verified", tone: "sky" },
  PENDING_APPROVAL: { label: "Pending Approval", tone: "warning" },
  APPROVED: { label: "Approved & Disposed", tone: "mint" },
  REJECTED: { label: "Rejected", tone: "danger" },
};

export const ASSET_CATEGORIES = [
  { value: "EQUIPMENT", label: "Equipment" },
  { value: "MACHINERY", label: "Machinery" },
  { value: "VEHICLE", label: "Vehicle" },
  { value: "IT_HARDWARE", label: "IT Hardware" },
  { value: "FURNITURE", label: "Furniture & Fixtures" },
  { value: "FACILITY", label: "Facility" },
];

export const FUNDING_COA_OPTIONS: Array<{ value: "1102" | "1101" | "2101" | "3999"; label: string }> = [
  { value: "1102", label: "1102 · Bank Transfer" },
  { value: "1101", label: "1101 · Petty / Cash on Hand" },
  { value: "2101", label: "2101 · Accounts Payable" },
  { value: "3999", label: "3999 · Opening Balance Equity" },
];

export const MAINTENANCE_COA_OPTIONS: Array<{ value: "2101" | "1102" | "1101"; label: string }> = [
  { value: "2101", label: "2101 · Accounts Payable" },
  { value: "1102", label: "1102 · Bank" },
  { value: "1101", label: "1101 · Cash on Hand" },
];

export const DISPOSAL_SETTLEMENT_COA_OPTIONS: Array<{ value: "1102" | "1101" | "1120"; label: string }> = [
  { value: "1102", label: "1102 · Bank" },
  { value: "1101", label: "1101 · Cash on Hand" },
  { value: "1120", label: "1120 · Accounts Receivable" },
];
