"use client";

import type {
  ActivityLogEntryDto,
  ActivityLogPageDto,
  StructuredBlockPayload,
} from "@japra/api-contract";
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileSearch,
  Filter,
  Lock,
  RefreshCw,
} from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  buildActivityLogExportUrl,
  extractApiErrorMessage,
  fetchActivityLogs,
  isStructuredBlockPayload,
} from "@/lib/workspace/workspaceClient";

export default function ActivityLogPage() {
  const { context } = useWorkspaceContext();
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
  const [appliedFilterKey, setAppliedFilterKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetchActivityLogs({
        limit: 25,
        event_type: eventType || undefined,
        rule_code: ruleCode || undefined,
        search: search.trim() || undefined,
      });
      if (!active) return;
      if (res.ok) {
        setItems(res.data.items);
        setNextCursor(res.data.next_cursor);
        setHasMore(res.data.has_more);
        setCanExportAudit(res.data.can_export_audit);
        setFacets(res.data.facets);
        setErrorMsg(null);
      } else if (isStructuredBlockPayload(res.data)) {
        setBlockPayload(res.data);
      } else {
        setErrorMsg(extractApiErrorMessage(res.data, "Gagal memuat Activity Log."));
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [appliedFilterKey, eventType, ruleCode, search]);

  function handleLoadMore() {
    if (!nextCursor) return;
    startTransition(async () => {
      const res = await fetchActivityLogs({
        cursor: nextCursor,
        limit: 25,
        event_type: eventType || undefined,
        rule_code: ruleCode || undefined,
        search: search.trim() || undefined,
      });
      if (res.ok) {
        setItems((prev) => [...prev, ...res.data.items]);
        setNextCursor(res.data.next_cursor);
        setHasMore(res.data.has_more);
      } else {
        setErrorMsg(extractApiErrorMessage(res.data, "Gagal memuat halaman berikutnya."));
      }
    });
  }

  function handleExportCsv() {
    setErrorMsg(null);
    setBlockPayload(null);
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
            Immutable Audit Trail · PostgreSQL Append-Only
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
            Activity Log &amp; Audit Streaming Export
          </h1>
          <p className="mt-1 text-xs text-muted">
            Jejak audit permanen (`pgsql_audit` / `app_audit_writer`), dibaca via keyset pagination pada Read-Replica
            (`pgsql_read`).
          </p>
        </div>

        <div className="flex items-center gap-2">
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
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-white hover:opacity-90"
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
        </div>
      </div>

      {blockPayload ? (
        <StructuredBlockBanner payload={blockPayload} onDismiss={() => setBlockPayload(null)} />
      ) : null}

      {errorMsg ? (
        <div className="rounded-xl border border-danger/35 bg-tint-rose px-4 py-3 text-xs text-[var(--tint-ink-rose)]">
          {errorMsg}
        </div>
      ) : null}

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-line bg-surface p-4 md:grid-cols-4">
        <div className="md:col-span-2">
          <label className="mb-1 flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-muted">
            <FileSearch className="size-3" aria-hidden />
            <span>Cari event / aktor / metadata</span>
          </label>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Misal: SINGLE_OWNER_OVERRIDE, APPROVAL, nama aktor..."
            className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink outline-none focus:border-accent"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-muted">
            <Filter className="size-3" aria-hidden />
            <span>Event Type</span>
          </label>
          <select
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink outline-none focus:border-accent"
          >
            <option value="">Semua Event</option>
            {facets.event_types.map((ev) => (
              <option key={ev} value={ev}>
                {ev}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block font-mono text-[10.5px] uppercase tracking-wider text-muted">
            SoD Rule Code
          </label>
          <select
            value={ruleCode}
            onChange={(e) => setRuleCode(e.target.value)}
            className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink outline-none focus:border-accent"
          >
            <option value="">Semua Rule Code</option>
            {facets.rule_codes.map((rc) => (
              <option key={rc} value={rc}>
                {rc}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Audit Entries */}
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        {loading ? (
          <div className="p-6 text-xs text-muted">Memuat entri Activity Log...</div>
        ) : items.length === 0 ? (
          <div className="p-6 text-xs text-muted">Belum ada catatan aktivitas yang cocok dengan filter ini.</div>
        ) : (
          <div className="divide-y divide-line">
            {items.map((entry) => {
              const isExpanded = Boolean(expandedIds[entry.id]);
              return (
                <div key={entry.id} className="px-4 py-3 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                    }
                    className="flex w-full items-start justify-between gap-3 text-left"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      {isExpanded ? (
                        <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                      ) : (
                        <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-ink">{entry.event_type}</span>
                          {entry.rule_code ? (
                            <span className="rounded bg-tint-peach px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--tint-ink-peach)]">
                              {entry.rule_code}
                            </span>
                          ) : null}
                          {entry.branch_code ? (
                            <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                              {entry.branch_code}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[11.5px] text-muted">
                          Aktor: <span className="font-medium text-ink">{entry.actor_name}</span>
                          {entry.target_type ? ` · Target: ${entry.target_type}` : ""}
                          {entry.ip_address ? ` · IP: ${entry.ip_address}` : ""}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 font-mono text-[11px] text-muted">
                      {new Date(entry.created_at).toLocaleString("id-ID")}
                    </span>
                  </button>

                  {isExpanded ? (
                    <pre className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface-2 p-3 font-mono text-[11px] text-ink">
                      {JSON.stringify(
                        {
                          id: entry.id,
                          target_id: entry.target_id,
                          audit_metadata: entry.audit_metadata,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  ) : null}
                </div>
              );
            })}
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

