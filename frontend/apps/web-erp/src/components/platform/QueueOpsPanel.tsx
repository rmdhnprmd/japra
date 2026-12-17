"use client";

import type { PlatformFailedWebhookDto, PlatformQueueOpsOverviewDto } from "@japra/api-contract";
import { useState } from "react";
import {
  forgetPlatformFailedJobs,
  replayPlatformWebhooks,
  retryPlatformFailedJobs,
} from "@/lib/platform/platformApiClient";
import { extractApiErrorMessage } from "@/lib/workspace/client/helpers";
import { usePlatformOperator } from "./PlatformShell";

interface QueueOpsPanelProps {
  overview: PlatformQueueOpsOverviewDto | null;
  webhookFilter: string;
  onWebhookFilterChange: (next: string) => void;
  onRefresh: () => Promise<void>;
}

export function QueueOpsPanel({
  overview,
  webhookFilter,
  onWebhookFilterChange,
  onRefresh,
}: QueueOpsPanelProps) {
  const operator = usePlatformOperator();
  const canMutateQueue =
    operator?.platform_role === "SUPER_ADMIN" || operator?.platform_role === "OPS_BILLING";
  const canForgetJobs = operator?.platform_role === "SUPER_ADMIN";

  const [selectedJobUuids, setSelectedJobUuids] = useState<Record<string, boolean>>({});
  const [selectedPaymentIds, setSelectedPaymentIds] = useState<Record<string, boolean>>({});
  const [selectedChannelIds, setSelectedChannelIds] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!overview) {
    return (
      <div className="rounded-xl border border-line bg-surface p-6 text-xs text-muted">
        Loading queue telemetry...
      </div>
    );
  }

  const chosenJobUuids = overview.failed_jobs
    .filter((j) => selectedJobUuids[j.uuid])
    .map((j) => j.uuid);
  const chosenPaymentIds = overview.failed_payment_webhooks
    .filter((w) => selectedPaymentIds[w.id] && w.status !== "PROCESSED")
    .map((w) => w.id);
  const chosenChannelIds = overview.failed_channel_webhooks
    .filter((w) => selectedChannelIds[w.id] && w.status !== "PROCESSED")
    .map((w) => w.id);

  function toggleKey(
    setter: React.Dispatch<React.SetStateAction<Record<string, boolean>>>,
    id: string,
  ) {
    setter((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleRetryJobs() {
    if (busy || chosenJobUuids.length === 0) return;
    setBusy(true);
    setNotice(null);
    setActionError(null);
    try {
      const res = await retryPlatformFailedJobs(chosenJobUuids);
      if (!res.ok) {
        setActionError(extractApiErrorMessage(res.data, "Failed to retry selected jobs.", res.status));
        return;
      }
      setSelectedJobUuids({});
      setNotice(
        `Retried ${res.data.retried_count} failed job(s)${
          res.data.skipped_missing_count > 0
            ? ` (${res.data.skipped_missing_count} already processed/missing)`
            : ""
        }.`,
      );
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleForgetJobs() {
    if (busy || chosenJobUuids.length === 0) return;
    setBusy(true);
    setNotice(null);
    setActionError(null);
    try {
      const res = await forgetPlatformFailedJobs(chosenJobUuids);
      if (!res.ok) {
        setActionError(extractApiErrorMessage(res.data, "Failed to remove selected jobs.", res.status));
        return;
      }
      setSelectedJobUuids({});
      setNotice(`Removed ${res.data.deleted_count} failed job(s) from dead-letter queue.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleReplayWebhooks(kind: "PAYMENT" | "CHANNEL") {
    const ids = kind === "PAYMENT" ? chosenPaymentIds : chosenChannelIds;
    if (busy || ids.length === 0) return;
    setBusy(true);
    setNotice(null);
    setActionError(null);
    try {
      const res = await replayPlatformWebhooks(kind, ids);
      if (!res.ok) {
        setActionError(extractApiErrorMessage(res.data, "Failed to replay selected webhooks.", res.status));
        return;
      }
      if (kind === "PAYMENT") setSelectedPaymentIds({});
      else setSelectedChannelIds({});
      setNotice(
        `Replayed ${res.data.replayed_count} ${kind.toLowerCase()} webhook(s)` +
          (res.data.skipped_processed_count > 0
            ? ` (${res.data.skipped_processed_count} already PROCESSED skipped)`
            : "") +
          ".",
      );
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {overview.summary.dead_letter_alert || overview.summary.backlog_alert ? (
        <div className="rounded-xl border border-amber-400/60 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 dark:bg-amber-950/30 dark:text-amber-200">
          <strong>Queue Alert:</strong>{" "}
          {overview.summary.dead_letter_alert
            ? "Dead-letter jobs or failed inbound webhooks require operator attention. "
            : ""}
          {overview.summary.backlog_alert
            ? `Pending queue depth (${overview.summary.pending_jobs}) exceeded threshold (${overview.summary.backlog_threshold}).`
            : ""}
        </div>
      ) : null}

      {notice ? (
        <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {notice}
        </p>
      ) : null}
      {actionError ? (
        <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700">
          {actionError}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Pending Jobs" value={overview.summary.pending_jobs} sub={`Driver: ${overview.queue_driver}`} />
        <MetricCard label="Failed Jobs (DLQ)" value={overview.summary.failed_jobs_count} sub={`Broadcast: ${overview.broadcast_driver}`} />
        <MetricCard label="Failed Payment Webhooks" value={overview.summary.failed_payment_webhooks_count} sub="Xendit / Payment" />
        <MetricCard label="Failed Channel Webhooks" value={overview.summary.failed_channel_webhooks_count} sub="Shopee / Tokped / TikTok" />
      </div>

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Queue Depths</h2>
            <p className="text-[11px] text-muted">Checked at {overview.checked_at}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onRefresh()}
            className="rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs font-medium hover:bg-surface disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-[11px] text-muted">
              <tr>
                <th className="px-3 py-2">Queue</th>
                <th className="px-3 py-2">Pending</th>
                <th className="px-3 py-2">Reserved</th>
                <th className="px-3 py-2">Delayed</th>
                <th className="px-3 py-2">Oldest Pending</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {overview.queue_depths.map((q) => (
                <tr key={q.queue}>
                  <td className="px-3 py-2 font-mono">{q.queue}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{q.pending_count}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{q.reserved_count}</td>
                  <td className="px-3 py-2 font-mono tabular-nums">{q.delayed_count}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-muted">{q.oldest_pending_at ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Failed Jobs (`failed_jobs`)</h2>
            <p className="text-[11px] text-muted">Select failed jobs to retry idempotently or purge.</p>
          </div>
          {canMutateQueue ? (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy || chosenJobUuids.length === 0}
                onClick={() => void handleRetryJobs()}
                className="rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-canvas disabled:opacity-40"
              >
                Retry Selected ({chosenJobUuids.length})
              </button>
              {canForgetJobs ? (
                <button
                  type="button"
                  disabled={busy || chosenJobUuids.length === 0}
                  onClick={() => void handleForgetJobs()}
                  className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 disabled:opacity-40"
                >
                  Forget Selected
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        {overview.failed_jobs.length === 0 ? (
          <p className="text-xs text-muted">No failed jobs in dead-letter queue.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line text-[11px] text-muted">
                <tr>
                  {canMutateQueue ? <th className="w-8 px-2 py-2" /> : null}
                  <th className="px-3 py-2">Queue / Job</th>
                  <th className="px-3 py-2">UUID</th>
                  <th className="px-3 py-2">Exception</th>
                  <th className="px-3 py-2">Failed At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {overview.failed_jobs.map((job) => (
                  <tr key={job.uuid}>
                    {canMutateQueue ? (
                      <td className="px-2 py-2">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedJobUuids[job.uuid])}
                          onChange={() => toggleKey(setSelectedJobUuids, job.uuid)}
                          aria-label={`Select job ${job.uuid}`}
                        />
                      </td>
                    ) : null}
                    <td className="px-3 py-2">
                      <p className="font-mono text-[11px] font-semibold">{job.job_name}</p>
                      <p className="font-mono text-[10px] text-muted">{job.queue}</p>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px]">{job.uuid}</td>
                    <td className="max-w-md truncate px-3 py-2 text-[11px] text-red-700" title={job.exception_summary}>
                      {job.exception_summary}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-muted">{job.failed_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <WebhookReplaySection
        title="Payment Inbound Webhooks"
        kind="PAYMENT"
        rows={overview.failed_payment_webhooks}
        selected={selectedPaymentIds}
        selectedCount={chosenPaymentIds.length}
        canMutate={canMutateQueue}
        busy={busy}
        filterValue={webhookFilter}
        onFilterChange={onWebhookFilterChange}
        onToggle={(id) => toggleKey(setSelectedPaymentIds, id)}
        onReplay={() => void handleReplayWebhooks("PAYMENT")}
      />

      <WebhookReplaySection
        title="Sales Channel Inbound Webhooks"
        kind="CHANNEL"
        rows={overview.failed_channel_webhooks}
        selected={selectedChannelIds}
        selectedCount={chosenChannelIds.length}
        canMutate={canMutateQueue}
        busy={busy}
        onToggle={(id) => toggleKey(setSelectedChannelIds, id)}
        onReplay={() => void handleReplayWebhooks("CHANNEL")}
      />
    </div>
  );
}

function MetricCard({ label, value, sub }: { label: string; value: number; sub: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 font-mono text-[10px] text-muted">{sub}</p>
    </div>
  );
}

function WebhookReplaySection({
  title,
  kind,
  rows,
  selected,
  selectedCount,
  canMutate,
  busy,
  filterValue,
  onFilterChange,
  onToggle,
  onReplay,
}: {
  title: string;
  kind: "PAYMENT" | "CHANNEL";
  rows: PlatformFailedWebhookDto[];
  selected: Record<string, boolean>;
  selectedCount: number;
  canMutate: boolean;
  busy: boolean;
  filterValue?: string;
  onFilterChange?: (next: string) => void;
  onToggle: (id: string) => void;
  onReplay: () => void;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-[11px] text-muted">Idempotent replay resets non-processed webhooks to RECEIVED and re-dispatches them.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onFilterChange ? (
            <select
              value={filterValue ?? "FAILED_ONLY"}
              onChange={(e) => onFilterChange(e.target.value)}
              aria-label="Filter webhook statuses"
              className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs"
            >
              <option value="FAILED_ONLY">Failed / Unmatched / Received</option>
              <option value="ALL_NON_PROCESSED">All Non-Processed</option>
            </select>
          ) : null}
          {canMutate ? (
            <button
              type="button"
              disabled={busy || selectedCount === 0}
              onClick={onReplay}
              className="rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-canvas disabled:opacity-40"
            >
              Replay {kind === "PAYMENT" ? "Payment" : "Channel"} ({selectedCount})
            </button>
          ) : null}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-muted">No failed or pending webhooks in this category.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line text-[11px] text-muted">
              <tr>
                {canMutate ? <th className="w-8 px-2 py-2" /> : null}
                <th className="px-3 py-2">Provider / Event</th>
                <th className="px-3 py-2">Tenant</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Failure Reason</th>
                <th className="px-3 py-2">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr key={row.id}>
                  {canMutate ? (
                    <td className="px-2 py-2">
                      <input
                        type="checkbox"
                        disabled={row.status === "PROCESSED"}
                        checked={Boolean(selected[row.id])}
                        onChange={() => onToggle(row.id)}
                        aria-label={`Select webhook ${row.id}`}
                      />
                    </td>
                  ) : null}
                  <td className="px-3 py-2">
                    <p className="font-mono text-[11px] font-semibold">
                      {row.provider} · {row.event_type}
                    </p>
                    <p className="font-mono text-[10px] text-muted">{row.event_id}</p>
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px]">{row.resolved_tenant_id ?? "-"}</td>
                  <td className="px-3 py-2 font-mono text-[11px]">{row.status}</td>
                  <td className="max-w-sm truncate px-3 py-2 text-[11px] text-red-700" title={row.failure_reason ?? ""}>
                    {row.failure_reason ?? "-"}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-muted">{row.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
