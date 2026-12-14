"use client";

import type { ActivityLogEntryDto, ActivityLogPageDto } from "@japra/api-contract";
import { Download, Lock, RefreshCw } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { ActivityLogEntryRow } from "@/components/erp/activity-log/ActivityLogEntryRow";
import { ActivityLogFilters } from "@/components/erp/activity-log/ActivityLogFilters";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ui/ErpFeedbackAlerts";
import { ErpPageSheet } from "@/components/erp/shared/ui/ErpPageSheet";
import { ErpPageHeader } from "@/components/erp/shared/navigation/ErpPageHeader";
import { ErpRouteGuard } from "@/components/erp/shared/navigation/ErpRouteGuard";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { buildActivityLogExportUrl, fetchActivityLogs } from "@/lib/workspace/workspaceClient";

function ActivityLogContent() {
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
        handleApiError(res.data, "Failed to load the activity log.");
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
        handleApiError(res.data, "Failed to load the next page.");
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
        Only Tenant Admins and Co-Admins can view the Activity Log.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        title="Activity Log & Audit Streaming Export"
        description="Permanent append-only audit trail queried from the read replica via keyset pagination."
        actions={
          <>
            <button
              type="button"
              onClick={() => setAppliedFilterKey((k) => k + 1)}
              disabled={loading || isPending}
              aria-label="Refresh"
              title="Refresh"
              className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:bg-surface-2 disabled:opacity-50"
            >
              <RefreshCw className={loading || isPending ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden />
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
                <span>Export CSV (Upgrade to Business)</span>
              </span>
            )}
          </>
        }
      />

      <ErpPageSheet sheetClassName="space-y-6">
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
            <div className="p-6 text-xs text-muted">Loading activity log entries...</div>
          ) : items.length === 0 ? (
            <div className="p-6 text-xs text-muted">
              No activity entries match these filters.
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
              {isPending ? "Loading..." : "Load Next 25 Entries"}
            </button>
          </div>
        ) : null}
      </ErpPageSheet>
    </div>
  );
}

export default function ActivityLogPage() {
  return (
    <ErpRouteGuard
      requireTenantAdmin
      deniedMessage="Only Tenant Admins and Co-Admins can access the Activity Log."
    >
      <ActivityLogContent />
    </ErpRouteGuard>
  );
}
