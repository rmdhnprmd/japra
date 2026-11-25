"use client";

import type { ActivityLogEntryDto, ActivityLogPageDto } from "@japra/api-contract";
import { Download, Lock, RefreshCw } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { ActivityLogEntryRow } from "@/components/erp/activity-log/ActivityLogEntryRow";
import { ActivityLogFilters } from "@/components/erp/activity-log/ActivityLogFilters";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { buildActivityLogExportUrl, fetchActivityLogs } from "@/lib/workspace/workspaceClient";

export default function ActivityLogPage() {
  const { context } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const [items, setItems] = useState<ActivityLogEntryDto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [canExportAudit, setCanExportAudit] = useState(true);
  const [facets, setFacets] = useState<ActivityLogPageDto["facets"]>({
    event_types: [],
    rule_codes: [],
  });
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [eventType, setEventType] = useState("");
  const [ruleCode, setRuleCode] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [appliedFilterKey, setAppliedFilterKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  const { setErrorMessage, handleApiError } = feedback;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await fetchActivityLogs({
        limit: 25,
        event_type: eventType || undefined,
        rule_code: ruleCode || undefined,
        search: debouncedSearch.trim() || undefined,
      });
      if (!active) return;
      if (res.ok) {
        setItems(res.data.items);
        setNextCursor(res.data.next_cursor);
        setHasMore(res.data.has_more);
        setCanExportAudit(res.data.can_export_audit);
        setFacets(res.data.facets);
        setErrorMessage(null);
      } else {
        handleApiError(res.data, "Gagal memuat Activity Log.");
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [appliedFilterKey, eventType, ruleCode, debouncedSearch, setErrorMessage, handleApiError]);

  function handleLoadMore() {
    if (!nextCursor) return;
    startTransition(async () => {
      const res = await fetchActivityLogs({
        cursor: nextCursor,
        limit: 25,
        event_type: eventType || undefined,
        rule_code: ruleCode || undefined,
        search: debouncedSearch.trim() || undefined,
      });
      if (res.ok) {
        setItems((prev) => [...prev, ...res.data.items]);
        setNextCursor(res.data.next_cursor);
        setHasMore(res.data.has_more);
      } else {
        handleApiError(res.data, "Gagal memuat halaman berikutnya.");
      }
    });
  }

  function handleExportCsv() {
    feedback.clearFeedback();
    const url = buildActivityLogExportUrl({
      event_type: eventType || undefined,
      rule_code: ruleCode || undefined,
    });
    window.open(url, "_blank", "noopener,noreferrer");
  }

  if (!context?.user.is_tenant_admin) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">
        Activity Log eksklusif untuk Tenant Admin / Co-Admin.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Immutable Audit Trail · PostgreSQL Append-Only"
        title="Activity Log & Audit Streaming Export"
        description="Jejak audit permanen (`pgsql_audit` / `app_audit_writer`), dibaca via keyset pagination pada Read-Replica (`pgsql_read`)."
        actions={
          <>
            <button
              type="button"
              onClick={() => setAppliedFilterKey((k) => k + 1)}
              disabled={loading || isPending}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-2"
            >
              <RefreshCw className="size-3.5" aria-hidden />
              <span>Segarkan</span>
            </button>

            {canExportAudit ? (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:opacity-90"
              >
                <Download className="size-3.5" aria-hidden />
                <span>Export CSV (Streaming)</span>
              </button>
            ) : (
              <span className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3 text-xs font-medium text-muted">
                <Lock className="size-3.5" aria-hidden />
                <span>Export CSV (Upgrade ke Business)</span>
              </span>
            )}
          </>
        }
      />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
      />

      <ActivityLogFilters
        search={search}
        eventType={eventType}
        ruleCode={ruleCode}
        facets={facets}
        onSearchChange={setSearch}
        onEventTypeChange={setEventType}
        onRuleCodeChange={setRuleCode}
      />

      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        {loading ? (
          <div className="p-6 text-xs text-muted">Memuat entri Activity Log...</div>
        ) : items.length === 0 ? (
          <div className="p-6 text-xs text-muted">
            Belum ada catatan aktivitas yang cocok dengan filter ini.
          </div>
        ) : (
          <div className="divide-y divide-line">
            {items.map((entry) => (
              <ActivityLogEntryRow
                key={entry.id}
                entry={entry}
                isExpanded={Boolean(expandedIds[entry.id])}
                onToggle={() =>
                  setExpandedIds((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                }
              />
            ))}
          </div>
        )}
      </div>

      {hasMore ? (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={isPending}
            onClick={handleLoadMore}
            className="inline-flex min-h-9 items-center rounded-lg border border-line bg-surface px-4 text-xs font-semibold text-ink hover:bg-surface-2 disabled:opacity-50"
          >
            {isPending ? "Memuat..." : "Muat 25 Entri Berikutnya (Keyset Cursor)"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
