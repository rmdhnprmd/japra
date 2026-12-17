"use client";

import { FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, type ReactNode } from "react";
import type { ErpSortDir } from "@/components/erp/shared/hooks/useErpSort";
import { ErpDocumentCard } from "@/components/erp/shared/documents/ErpDocumentCard";
import {
  ErpRowActionMenu,
  type ErpRowActionItem,
} from "@/components/erp/shared/ui/ErpRowActionMenu";
import { ErpSortableTableHeader } from "@/components/erp/shared/ui/ErpSortableTableHeader";
import {
  ErpStatusBadge,
  type ErpStatusBadgeTone,
} from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpAttachedPagination } from "@/components/erp/shared/ui/ErpTablePagination";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { ErpUserCell } from "@/components/erp/shared/ui/ErpUserAvatar";
import { cn } from "@/lib/utils";

export interface ErpDocumentTableListRow {
  id: string;
  detailHref: string;
  documentNumber: string;
  documentBadge?: ReactNode;
  documentSubtext?: ReactNode;
  documentSubtextMono?: boolean;
  partyName: string;
  partyTitle?: string;
  partyBadge?: ReactNode;
  partyAvatarSrc?: string | null;
  partySubtext?: ReactNode;
  partySubtextMono?: boolean;
  middleCell: ReactNode;
  creatorName?: string;
  creatorTitle?: string;
  creatorAvatarSrc?: string | null;
  creatorSubtext?: ReactNode;
  totalAmount: string;
  totalSubtext?: ReactNode;
  statusLabel: string;
  statusTone: ErpStatusBadgeTone;
  actions: ErpRowActionItem[];
  actionsAriaLabel: string;
  actionsTitle: string;
  cardSubtitle: ReactNode;
  cardMeta: ReactNode;
  cardBreakdown?: ReactNode;
  cardSummarySlot?: ReactNode;
  cardActionsAriaLabel?: string;
  expandedContent?: ReactNode;
}

export interface ErpDocumentTableSortConfig<TSort extends string = string> {
  sortKey: TSort | null;
  sortDir: ErpSortDir;
  onToggleSort: (column: TSort) => void;
  columns: {
    document?: TSort;
    party?: TSort;
    middle?: TSort;
    creator?: TSort;
    total?: TSort;
    status?: TSort;
  };
}

interface ErpDocumentTableListProps<TSort extends string = string> {
  rows: ErpDocumentTableListRow[];
  emptyMessage: string;
  documentHeader: string;
  partyHeader: string;
  middleHeader: string;
  creatorHeader?: string;
  totalHeader?: string;
  statusHeader?: string;
  actionsHeader?: string;
  detailLabel?: string;
  showPartyAvatar?: boolean;
  showCreatorColumn?: boolean;
  minWidthClassName?: string;
  sort?: ErpDocumentTableSortConfig<TSort>;
}

/**
 * Cross-module responsive ERP document list:
 * renders ErpDocumentCard items on mobile/tablet and a concise
 * ErpTableShell (Approvals inbox style) on desktop (`lg+`).
 */
export function ErpDocumentTableList<TSort extends string = string>({
  rows,
  emptyMessage,
  documentHeader,
  partyHeader,
  middleHeader,
  creatorHeader = "Created By",
  totalHeader = "Total",
  statusHeader = "Status",
  actionsHeader = "Actions",
  detailLabel = "Details",
  showPartyAvatar = false,
  showCreatorColumn = false,
  minWidthClassName,
  sort,
}: ErpDocumentTableListProps<TSort>) {
  const router = useRouter();

  if (rows.length === 0) {
    return <ErpStatusBox message={emptyMessage} />;
  }

  const hasCreatorColumn =
    showCreatorColumn || rows.some((row) => row.creatorName !== undefined);
  const headerColumns: Array<{
    key: string;
    label: string;
    sortColumn?: TSort;
    align?: "left" | "right";
    visible?: boolean;
  }> = [
    { key: "document", label: documentHeader, sortColumn: sort?.columns.document },
    { key: "party", label: partyHeader, sortColumn: sort?.columns.party },
    { key: "middle", label: middleHeader, sortColumn: sort?.columns.middle },
    {
      key: "creator",
      label: creatorHeader,
      sortColumn: sort?.columns.creator,
      visible: hasCreatorColumn,
    },
    { key: "total", label: totalHeader, sortColumn: sort?.columns.total, align: "right" },
    { key: "status", label: statusHeader, sortColumn: sort?.columns.status },
  ];
  const visibleHeaderColumns = headerColumns.filter((col) => col.visible !== false);
  const columnCount = visibleHeaderColumns.length + 1;
  const resolvedMinWidthClassName =
    minWidthClassName ??
    (hasCreatorColumn ? "min-w-[960px] border-collapse" : "min-w-[820px] border-collapse");

  return (
    <div className="space-y-3">
      <div className="space-y-3 lg:hidden">
        {rows.map((row) => (
          <ErpDocumentCard
            key={row.id}
            documentNumber={
              <Link href={row.detailHref} className="hover:underline">
                {row.documentNumber}
              </Link>
            }
            badges={<ErpStatusBadge tone={row.statusTone}>{row.statusLabel}</ErpStatusBadge>}
            subtitle={row.cardSubtitle}
            meta={row.cardMeta}
            creatorSlot={
              hasCreatorColumn && row.creatorName ? (
                <ErpUserCell
                  layout="inline"
                  size="xs"
                  src={row.creatorAvatarSrc}
                  name={row.creatorName}
                  subtitle={row.creatorSubtext}
                  title={row.creatorTitle ?? row.creatorName}
                />
              ) : undefined
            }
            totalAmount={row.totalAmount}
            breakdown={row.cardBreakdown}
            summarySlot={row.cardSummarySlot}
            quickActions={row.actions}
            quickActionsAriaLabel={row.cardActionsAriaLabel ?? row.actionsAriaLabel}
            detailHref={row.detailHref}
            detailLabel={detailLabel}
            afterFooter={row.expandedContent ?? null}
          />
        ))}
        <ErpAttachedPagination />
      </div>

      <ErpTableShell
        className="hidden lg:block"
        minWidthClassName={resolvedMinWidthClassName}
        head={
          <tr className="tracking-wider">
            {visibleHeaderColumns.map((col) =>
              col.sortColumn && sort ? (
                <ErpSortableTableHeader
                  key={col.key}
                  label={col.label}
                  column={col.sortColumn}
                  activeKey={sort.sortKey}
                  activeDir={sort.sortDir}
                  align={col.align}
                  onToggle={sort.onToggleSort}
                />
              ) : (
                <th
                  key={col.key}
                  className={cn("whitespace-nowrap px-3 py-3", col.align === "right" && "text-right")}
                >
                  {col.label}
                </th>
              ),
            )}
            <th className="whitespace-nowrap px-3 py-3 text-right">{actionsHeader}</th>
          </tr>
        }
      >
        {rows.map((row) => {
          const hasPartyAvatar = showPartyAvatar || row.partyAvatarSrc !== undefined;
          const tableActions: ErpRowActionItem[] = [
            {
              id: "details",
              label: "Open details",
              icon: FileText,
              onSelect: () => router.push(row.detailHref),
            },
            ...row.actions,
          ];

          return (
            <Fragment key={row.id}>
              <tr className="hover:bg-surface-2/60">
                <td className="px-3 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={row.detailHref}
                      className="whitespace-nowrap font-mono font-semibold text-ink transition-colors hover:text-accent hover:underline"
                    >
                      {row.documentNumber}
                    </Link>
                    {row.documentBadge}
                  </div>
                  {row.documentSubtext ? (
                    <p
                      className={
                        row.documentSubtextMono
                          ? "mt-0.5 whitespace-nowrap font-mono text-[10.5px] text-muted"
                          : "mt-0.5 line-clamp-1 text-[11px] text-muted"
                      }
                    >
                      {row.documentSubtext}
                    </p>
                  ) : null}
                </td>
                <td className="px-3 py-3">
                  <ErpUserCell
                    src={row.partyAvatarSrc}
                    showAvatar={hasPartyAvatar}
                    name={row.partyName}
                    nameBadge={row.partyBadge}
                    title={row.partyTitle ?? row.partyName}
                    subtitle={row.partySubtext}
                    subtitleClassName={cn(
                      !hasPartyAvatar && "mt-0.5",
                      row.partySubtextMono === false && "truncate font-sans text-[11px]",
                    )}
                    size="sm"
                  />
                </td>
                <td className="px-3 py-3">{row.middleCell}</td>
                {hasCreatorColumn ? (
                  <td className="px-3 py-3">
                    <ErpUserCell
                      src={row.creatorAvatarSrc}
                      name={row.creatorName ?? "Staff"}
                      title={row.creatorTitle ?? row.creatorName ?? "Staff"}
                      subtitle={row.creatorSubtext}
                      subtitleClassName="whitespace-nowrap font-mono text-[10px] text-muted"
                      size="sm"
                      className="max-w-[16rem]"
                    />
                  </td>
                ) : null}
                <td className="whitespace-nowrap px-3 py-3 text-right font-mono">
                  <p className="font-semibold text-ink">{row.totalAmount}</p>
                  {row.totalSubtext}
                </td>
                <td className="whitespace-nowrap px-3 py-3">
                  <ErpStatusBadge tone={row.statusTone}>{row.statusLabel}</ErpStatusBadge>
                </td>
                <td className="px-3 py-3 text-right">
                  <ErpRowActionMenu
                    ariaLabel={row.actionsAriaLabel}
                    title={row.actionsTitle}
                    items={tableActions}
                  />
                </td>
              </tr>
              {row.expandedContent ? (
                <tr className="bg-surface-2/40">
                  <td colSpan={columnCount} className="px-4 py-3">
                    {row.expandedContent}
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </ErpTableShell>
    </div>
  );
}
