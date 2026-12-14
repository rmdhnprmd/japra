import type {
  JournalEntryDto,
  PendingManualJournalApprovalDto,
} from "@japra/api-contract";

export const JOURNAL_ROUTES = {
  list: "/finance/journals",
  create: "/finance/journals/create",
  detail: (id: string) => `/finance/journals/${id}`,
} as const;

export type JournalStatusFilter = "ALL" | "ACTIVE" | "REVERSED";

export const JOURNAL_STATUS_OPTIONS: ReadonlyArray<{
  value: JournalStatusFilter;
  label: string;
}> = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "REVERSED", label: "Reversed" },
];

export const JOURNAL_SOURCE_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: "", label: "All sources" },
  { value: "GRN", label: "Goods Receipt (GRN)" },
  { value: "SALES_DO", label: "Sales Delivery Order" },
  { value: "SALES_INVOICE", label: "Sales Invoice" },
  { value: "AR_RECEIPT", label: "AR Receipt" },
  { value: "AP_BILL_VERIFY", label: "AP Bill Verification" },
  { value: "AP_PAYMENT", label: "AP Payment" },
  { value: "MANUAL", label: "Manual Journal" },
  { value: "REVERSAL", label: "Reversal" },
  { value: "OPENING_BALANCE", label: "Opening Balance" },
];

export interface JournalMeta {
  totalDebit: number;
  lineCount: number;
  isReversal: boolean;
  isManual: boolean;
  isActive: boolean;
  canReverse: boolean;
  detailHref: string;
}

/** Derived display and capability facts shared by table rows and mobile cards. */
export function getJournalMeta(entry: JournalEntryDto): JournalMeta {
  const totalDebit = entry.lines.reduce((acc, line) => acc + line.debit, 0);
  const isReversal = entry.source_type === "REVERSAL";
  const isManual = entry.source_type === "MANUAL";
  const isActive = !entry.is_reversed && !isReversal;

  return {
    totalDebit,
    lineCount: entry.lines.length,
    isReversal,
    isManual,
    isActive,
    canReverse: isActive,
    detailHref: JOURNAL_ROUTES.detail(entry.id),
  };
}

export interface JournalsSummary {
  totalCount: number;
  activeCount: number;
  activeVolume: number;
  automatedCount: number;
  automatedVolume: number;
  manualCount: number;
  manualVolume: number;
  reversalCount: number;
  reversedCount: number;
  pendingCount: number;
  pendingVolume: number;
}

/**
 * Summarizes posted ledger volume (excluding reversed originals and contra reversals
 * from the active volume figure so amounts aren't double-counted) and pending drafts.
 */
export function summarizeJournals(
  entries: ReadonlyArray<JournalEntryDto>,
  pendingManual: ReadonlyArray<PendingManualJournalApprovalDto>,
): JournalsSummary {
  const acc: JournalsSummary = {
    totalCount: entries.length,
    activeCount: 0,
    activeVolume: 0,
    automatedCount: 0,
    automatedVolume: 0,
    manualCount: 0,
    manualVolume: 0,
    reversalCount: 0,
    reversedCount: 0,
    pendingCount: pendingManual.length,
    pendingVolume: 0,
  };

  for (const entry of entries) {
    const meta = getJournalMeta(entry);
    if (entry.is_reversed) {
      acc.reversedCount += 1;
    }
    if (meta.isReversal) {
      acc.reversalCount += 1;
    }
    if (!meta.isActive) {
      continue;
    }

    acc.activeCount += 1;
    acc.activeVolume += meta.totalDebit;
    if (meta.isManual) {
      acc.manualCount += 1;
      acc.manualVolume += meta.totalDebit;
    } else {
      acc.automatedCount += 1;
      acc.automatedVolume += meta.totalDebit;
    }
  }

  for (const item of pendingManual) {
    acc.pendingVolume += item.amount;
  }

  return acc;
}

export interface JournalFilterParams {
  search: string;
  sourceType: string;
  statusFilter: JournalStatusFilter;
  coaCode?: string;
}

export interface JournalCoaOption {
  code: string;
  name: string;
}

/** Collects unique COA accounts referenced across loaded journal entry lines. */
export function extractJournalCoaOptions(
  entries: ReadonlyArray<JournalEntryDto>,
): JournalCoaOption[] {
  const byCode = new Map<string, string>();
  for (const entry of entries) {
    for (const line of entry.lines) {
      const code = line.coa_code?.trim();
      if (!code) continue;
      if (!byCode.has(code)) {
        byCode.set(code, line.coa_name?.trim() || code);
      }
    }
  }
  return Array.from(byCode.entries())
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

/** Filters journal entries by source type, active/reversed status, COA account, and search query. */
export function filterJournalEntries(
  entries: ReadonlyArray<JournalEntryDto>,
  { search, sourceType, statusFilter, coaCode }: JournalFilterParams,
): JournalEntryDto[] {
  const needle = search.trim().toLowerCase();
  const normalizedCoa = coaCode?.trim() ?? "";

  return entries.filter((entry) => {
    if (sourceType && entry.source_type !== sourceType) {
      return false;
    }

    if (
      normalizedCoa &&
      !entry.lines.some((line) => line.coa_code === normalizedCoa)
    ) {
      return false;
    }

    const isReversalOrReversed = entry.is_reversed || entry.source_type === "REVERSAL";
    if (statusFilter === "ACTIVE" && isReversalOrReversed) {
      return false;
    }
    if (statusFilter === "REVERSED" && !isReversalOrReversed) {
      return false;
    }

    if (!needle) {
      return true;
    }

    const haystack = [
      entry.journal_number,
      entry.description ?? "",
      entry.branch_name ?? "",
      entry.created_by_name ?? "",
      entry.source_type,
      ...entry.lines.flatMap((line) => [line.coa_code ?? "", line.coa_name ?? ""]),
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(needle);
  });
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
