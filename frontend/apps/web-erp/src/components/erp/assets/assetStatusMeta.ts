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

export const COMMERCIAL_DEPRECIATION_METHODS: Array<{
  value: "STRAIGHT_LINE" | "DECLINING_BALANCE" | "UNITS_OF_PRODUCTION";
  label: string;
}> = [
  { value: "STRAIGHT_LINE", label: "Straight-Line (Garis Lurus PSAK 16)" },
  { value: "DECLINING_BALANCE", label: "Declining Balance (Saldo Menurun Ganda)" },
  { value: "UNITS_OF_PRODUCTION", label: "Units of Production (Unit Produksi)" },
];

export const FISCAL_GROUPS_OPTIONS: Array<{
  value: "KEL_1" | "KEL_2" | "KEL_3" | "KEL_4" | "BANGUNAN_PERMANEN" | "BANGUNAN_NON_PERMANEN";
  label: string;
  allowsDb: boolean;
}> = [
  { value: "KEL_1", label: "Kelompok 1 — 4 Thn (SL 25% / DB 50%)", allowsDb: true },
  { value: "KEL_2", label: "Kelompok 2 — 8 Thn (SL 12,5% / DB 25%)", allowsDb: true },
  { value: "KEL_3", label: "Kelompok 3 — 16 Thn (SL 6,25% / DB 12,5%)", allowsDb: true },
  { value: "KEL_4", label: "Kelompok 4 — 20 Thn (SL 5% / DB 10%)", allowsDb: true },
  { value: "BANGUNAN_PERMANEN", label: "Bangunan Permanen — 20 Thn (SL 5%)", allowsDb: false },
  { value: "BANGUNAN_NON_PERMANEN", label: "Bangunan Tidak Permanen — 10 Thn (SL 10%)", allowsDb: false },
];

export const FISCAL_METHODS_OPTIONS: Array<{
  value: "FISCAL_STRAIGHT_LINE" | "FISCAL_DECLINING_BALANCE";
  label: string;
}> = [
  { value: "FISCAL_STRAIGHT_LINE", label: "Garis Lurus Fiskal (UU PPh Pasal 11)" },
  { value: "FISCAL_DECLINING_BALANCE", label: "Saldo Menurun Fiskal (UU PPh Pasal 11)" },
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
