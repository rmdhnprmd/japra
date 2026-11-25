"use client";

import type {
  ApprovalItemDto,
  ApprovalsIndexResponseDto,
  ApprovalTabKey,
  BulkApproveResultDto,
  StructuredBlockPayload,
} from "@japra/api-contract";
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  X,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  approveApprovalItem,
  bulkApproveItems,
  extractApiErrorMessage,
  fetchApprovalsInbox,
  isStructuredBlockPayload,
  rejectApprovalItem,
  requestChangesApprovalItem,
  resubmitApprovalItem,
  submitApprovalRequest,
} from "@/lib/workspace/workspaceClient";

function formatIdr(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

const SUBJECT_TYPES = [
  "PURCHASE_ORDER",
  "SUPPLIER_BILL",
  "SALES_ORDER",
  "CREDIT_NOTE",
  "STOCK_OPNAME",
  "BRANCH_TRANSFER",
  "MANUAL_JOURNAL",
  "BANK_RECONCILIATION",
  "PAYROLL_FINAL",
  "PERIOD_REOPEN",
];

export default function ApprovalsInboxPage() {
  const { context, selectedScope: selectedBranchId } = useWorkspaceContext();
  const isTa = Boolean(context?.user.is_tenant_admin);
  const isDeputy = Boolean(context?.deputy);
  const isBm = Boolean(context?.user.roles.includes("BRANCH_MANAGER"));

  const defaultTab: ApprovalTabKey =
    isTa || isDeputy ? "needs_my_decision" : isBm ? "pending" : "my_submissions";

  const [activeTab, setActiveTab] = useState<ApprovalTabKey>(defaultTab);
  const [data, setData] = useState<ApprovalsIndexResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [focusedItem, setFocusedItem] = useState<ApprovalItemDto | null>(null);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // Action inputs inside side drawer
  const [decisionNotes, setDecisionNotes] = useState("");
  const [onlinePin, setOnlinePin] = useState("");
  const [resubmitNotes, setResubmitNotes] = useState("");
  const [includeSettlement, setIncludeSettlement] = useState(false);
  const [settlementAccount, setSettlementAccount] = useState("");
  const [settlementDate, setSettlementDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [settlementRef, setSettlementRef] = useState("");

  // Submit form state
  const [submitType, setSubmitType] = useState("PURCHASE_ORDER");
  const [submitRef, setSubmitRef] = useState("");
  const [submitSummary, setSubmitSummary] = useState("");
  const [submitAmount, setSubmitAmount] = useState("1500000");

  // Feedback
  const [notice, setNotice] = useState<string | null>(null);
  const [bulkSummary, setBulkSummary] = useState<BulkApproveResultDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);
  const [isPending, startTransition] = useTransition();

  const loadInbox = useCallback(
    async (tabToLoad: ApprovalTabKey) => {
      const res = await fetchApprovalsInbox({
        tab: tabToLoad,
        branch_id: selectedBranchId,
      });
      if (res.ok) {
        setData(res.data);
        setSelectedIds({});
        setErrorMsg(null);
      } else if (isStructuredBlockPayload(res.data)) {
        setBlockPayload(res.data);
      } else {
        setErrorMsg(extractApiErrorMessage(res.data, "Gagal memuat Approval Inbox."));
      }
      setLoading(false);
    },
    [selectedBranchId],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetchApprovalsInbox({
        tab: activeTab,
        branch_id: selectedBranchId,
      });
      if (!active) return;
      if (res.ok) {
        setData(res.data);
        setSelectedIds({});
        setErrorMsg(null);
      } else if (isStructuredBlockPayload(res.data)) {
        setBlockPayload(res.data);
      } else {
        setErrorMsg(extractApiErrorMessage(res.data, "Gagal memuat Approval Inbox."));
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [activeTab, selectedBranchId]);

  function clearAlerts() {
    setNotice(null);
    setBulkSummary(null);
    setErrorMsg(null);
    setBlockPayload(null);
  }

  function handleApprove(item: ApprovalItemDto) {
    clearAlerts();
    startTransition(async () => {
      const res = await approveApprovalItem(item.id, {
        version: item.version,
        decision_notes: decisionNotes.trim() || undefined,
        online_pin: item.requires_single_owner_override ? onlinePin.trim() : undefined,
        override_reason: item.requires_single_owner_override ? decisionNotes.trim() : undefined,
        settlement: includeSettlement
          ? {
              cash_bank_account_name: settlementAccount.trim(),
              payment_date: settlementDate,
              transfer_reference: settlementRef.trim(),
            }
          : undefined,
      });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setErrorMsg(extractApiErrorMessage(res.data, "Gagal menyetujui dokumen."));
        }
        return;
      }

      setNotice(
        res.data.escalated
          ? "Nominal melampaui Batas Manajer terbaru — dokumen otomatis dieskalasi ke Tenant Admin."
          : `Dokumen ${item.subject_reference ?? item.subject_type} berhasil disetujui.`,
      );
      setFocusedItem(null);
      setDecisionNotes("");
      setOnlinePin("");
      await loadInbox(activeTab);
    });
  }

  function handleRejectOrChanges(item: ApprovalItemDto, mode: "REJECT" | "REQUEST_CHANGES") {
    clearAlerts();
    if (!decisionNotes.trim()) {
      setErrorMsg("Tuliskan alasan/catatan terlebih dahulu sebelum menolak atau meminta revisi.");
      return;
    }
    startTransition(async () => {
      const res =
        mode === "REJECT"
          ? await rejectApprovalItem(item.id, {
              version: item.version,
              decision_notes: decisionNotes.trim(),
            })
          : await requestChangesApprovalItem(item.id, {
              version: item.version,
              decision_notes: decisionNotes.trim(),
            });

      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setErrorMsg(extractApiErrorMessage(res.data, "Gagal memproses keputusan."));
        }
        return;
      }

      setNotice(
        mode === "REJECT"
          ? `Dokumen ${item.subject_reference ?? item.subject_type} ditolak.`
          : `Permintaan revisi dikirim ke pembuat dokumen.`,
      );
      setFocusedItem(null);
      setDecisionNotes("");
      await loadInbox(activeTab);
    });
  }

  function handleResubmit(item: ApprovalItemDto) {
    clearAlerts();
    startTransition(async () => {
      const res = await resubmitApprovalItem(item.id, {
        resubmit_notes: resubmitNotes.trim() || "Dokumen telah direvisi",
      });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setErrorMsg(extractApiErrorMessage(res.data, "Gagal mengajukan ulang dokumen."));
        }
        return;
      }
      const nextItem = res.data.item;
      setNotice(
        nextItem?.rule_code === "APPROVAL_RESUBMIT_LIMIT_ESCALATED"
          ? "Pengajuan ulang ke-2 otomatis dieskalasi ke Tenant Admin (APPROVAL_RESUBMIT_LIMIT_ESCALATED)."
          : "Dokumen berhasil diajukan ulang ke antrean persetujuan.",
      );
      setFocusedItem(null);
      setResubmitNotes("");
      await loadInbox(activeTab);
    });
  }

  function handleBulkApprove() {
    if (!data) return;
    const chosen = data.items
      .filter((item) => selectedIds[item.id])
      .map((item) => ({ id: item.id, version: item.version }));
    if (chosen.length === 0) return;

    clearAlerts();
    startTransition(async () => {
      const res = await bulkApproveItems({ items: chosen });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setErrorMsg(extractApiErrorMessage(res.data, "Gagal mengeksekusi Bulk Approve."));
        }
        return;
      }
      setBulkSummary(res.data);
      await loadInbox(activeTab);
    });
  }

  function handleSubmitNew(e: React.FormEvent) {
    e.preventDefault();
    clearAlerts();
    startTransition(async () => {
      const res = await submitApprovalRequest({
        branch_id: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
        subject_type: submitType,
        subject_reference: submitRef.trim() || undefined,
        subject_summary: submitSummary.trim(),
        amount: Number(submitAmount || 0),
        is_payroll_final: submitType === "PAYROLL_FINAL",
        payroll_sub_batch: submitType === "PAYROLL_FINAL" ? "REGULAR" : undefined,
        is_period_reopen: submitType === "PERIOD_REOPEN",
      });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) {
          setBlockPayload(res.data);
        } else {
          setErrorMsg(extractApiErrorMessage(res.data, "Gagal mengajukan dokumen persetujuan."));
        }
        return;
      }
      setNotice("Dokumen berhasil masuk ke Approval Inbox.");
      setShowSubmitModal(false);
      setSubmitRef("");
      setSubmitSummary("");
      await loadInbox(activeTab);
    });
  }

  const tabs: Array<{ key: ApprovalTabKey; label: string; count?: number; visible: boolean }> = [
    {
      key: "needs_my_decision",
      label: "Needs my decision",
      count: data?.counts.needs_my_decision,
      visible: isTa || isDeputy,
    },
    {
      key: "payroll_final",
      label: "Payroll final",
      count: data?.counts.payroll_final,
      visible: isTa || Boolean(data?.can_access_payroll_final),
    },
    {
      key: "pending",
      label: "Pending (Cabang)",
      count: data?.counts.pending,
      visible: isTa || isBm,
    },
    {
      key: "escalated",
      label: "Escalated",
      count: data?.counts.escalated,
      visible: isTa || isBm,
    },
    {
      key: "my_submissions",
      label: "My Submissions",
      count: data?.counts.my_submissions,
      visible: true,
    },
    {
      key: "history",
      label: "History",
      visible: true,
    },
  ];

  const selectedCount = Object.values(selectedIds).filter(Boolean).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
            Approval Inbox · PostgreSQL Primary Read (Nol Lag)
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-ink">
            Pusat Persetujuan Multi-Jenjang &amp; SoD
          </h1>
          <p className="mt-1 text-xs text-muted">
            Tab <strong>Needs my decision</strong> mengabaikan filter cabang sidebar agar tidak ada eskalasi terlewat.
            Bulk Approve dibatasi ketat pada 5 kriteria risiko rendah (≤ 10% Batas Manajer).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadInbox(activeTab)}
            disabled={loading || isPending}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-2"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            <span>Segarkan</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <Plus className="size-3.5" aria-hidden />
            <span>Ajukan Dokumen</span>
          </button>
        </div>
      </div>

      {blockPayload ? (
        <StructuredBlockBanner payload={blockPayload} onDismiss={() => setBlockPayload(null)} />
      ) : null}

      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-positive/35 bg-tint-mint px-4 py-3 text-xs text-[var(--tint-ink-mint)]">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          <span>{notice}</span>
        </div>
      ) : null}

      {bulkSummary ? (
        <div className="space-y-2 rounded-xl border border-line bg-surface p-4 text-xs">
          <p className="font-semibold text-ink">Hasil Bulk Approve: {bulkSummary.summary}</p>
          {bulkSummary.skipped.length > 0 ? (
            <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-muted">
              {bulkSummary.skipped.map((s) => (
                <li key={s.id}>
                  <span className="font-mono text-ink">{s.subject_reference ?? s.id.slice(0, 8)}</span>: {s.reason}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="flex items-center gap-2 rounded-xl border border-danger/35 bg-tint-rose px-4 py-3 text-xs text-[var(--tint-ink-rose)]">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {data?.subscription_read_only ? (
        <div className="rounded-xl border border-warning/40 bg-tint-peach px-4 py-3 text-xs text-[var(--tint-ink-peach)]">
          <strong>Suspended (Read-Only):</strong> Tombol Approve dinonaktifkan dan SLA dibekukan. Aksi Reject &amp;
          Request Changes tetap dibuka untuk pembersihan antrean.
        </div>
      ) : null}

      {/* Tabs + Bulk Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
        <div className="flex flex-wrap gap-1.5">
          {tabs
            .filter((t) => t.visible)
            .map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                    active
                      ? "bg-accent text-white"
                      : "border border-line bg-surface text-ink hover:bg-surface-2"
                  }`}
                >
                  <span>{t.label}</span>
                  {typeof t.count === "number" && t.count > 0 ? (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                        active ? "bg-white/20 text-white" : "bg-surface-2 text-ink"
                      }`}
                    >
                      {t.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
        </div>

        {selectedCount > 0 ? (
          <button
            type="button"
            disabled={isPending || Boolean(data?.subscription_read_only)}
            onClick={handleBulkApprove}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-positive/40 bg-tint-mint px-3.5 text-xs font-semibold text-[var(--tint-ink-mint)] hover:opacity-90 disabled:opacity-50"
          >
            <CheckCheck className="size-4" aria-hidden />
            <span>Bulk Approve ({selectedCount})</span>
          </button>
        ) : null}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        {loading || !data ? (
          <div className="p-6 text-xs text-muted">Memuat antrean persetujuan dari Primary DB...</div>
        ) : data.items.length === 0 ? (
          <div className="p-6 text-xs text-muted">Antrean pada tab ini bersih — tidak ada dokumen menunggu.</div>
        ) : (
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line font-mono text-[10.5px] uppercase tracking-wider text-muted">
                <th className="w-10 px-3 py-3 text-center">Bulk</th>
                <th className="px-3 py-3">Dokumen &amp; Cabang</th>
                <th className="px-3 py-3">Pembuat</th>
                <th className="px-3 py-3 text-right">Nominal</th>
                <th className="px-3 py-3">Status &amp; Rule</th>
                <th className="px-3 py-3">Umur / SLA</th>
                <th className="px-3 py-3 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.items.map((item) => (
                <tr key={item.id} className="hover:bg-surface-2/60">
                  <td className="px-3 py-3 text-center">
                    {item.bulk_eligible ? (
                      <input
                        type="checkbox"
                        checked={Boolean(selectedIds[item.id])}
                        onChange={(e) =>
                          setSelectedIds((prev) => ({ ...prev, [item.id]: e.target.checked }))
                        }
                        aria-label={`Pilih ${item.subject_reference ?? item.subject_type}`}
                      />
                    ) : (
                      <span title={item.bulk_ineligible_reason ?? "Wajib tinjau individual"}>
                        <Lock className="mx-auto size-3.5 text-muted" aria-hidden />
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-ink">
                        {item.subject_reference ?? item.subject_type}
                      </span>
                      <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                        {item.branch_code ?? "HQ"}
                      </span>
                      <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                        Tier {item.tier_level}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11.5px] text-muted">{item.subject_summary}</p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-medium text-ink">{item.maker_name}</p>
                    {item.resubmit_count > 0 ? (
                      <p className="font-mono text-[10px] text-warning">Resubmit #{item.resubmit_count}</p>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-semibold text-ink">
                    {formatIdr(item.amount)}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col gap-1">
                      <span
                        className={`inline-flex w-fit rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          item.status === "APPROVED"
                            ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                            : item.status === "REJECTED"
                              ? "bg-tint-rose text-[var(--tint-ink-rose)]"
                              : item.status === "ESCALATED"
                                ? "bg-tint-peach text-[var(--tint-ink-peach)]"
                                : "bg-surface-2 text-ink"
                        }`}
                      >
                        {item.status}
                      </span>
                      {item.rule_code ? (
                        <span className="font-mono text-[10px] text-muted">{item.rule_code}</span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-[11px]">
                    <p className={item.is_overdue ? "font-semibold text-danger" : "text-ink"}>
                      {item.is_overdue ? "OVERDUE" : "On-time"} · {item.cumulative_age_hours}j
                    </p>
                    <p className="text-[10.5px] text-muted">
                      SLA: {item.sla_due_at ? new Date(item.sla_due_at).toLocaleString("id-ID") : "—"}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setFocusedItem(item);
                        setDecisionNotes("");
                        setOnlinePin("");
                        setResubmitNotes("");
                        setIncludeSettlement(false);
                      }}
                      className="inline-flex min-h-8 items-center rounded-lg border border-line bg-surface-2 px-3 text-xs font-semibold text-ink hover:border-accent"
                    >
                      Tinjau
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Side Drawer for Focused Item */}
      {focusedItem ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
          <div className="flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-wider text-accent">
                  {focusedItem.subject_type} · Tier {focusedItem.tier_level} · v{focusedItem.version}
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                  {focusedItem.subject_reference ?? focusedItem.id.slice(0, 8)}
                </h2>
                <p className="mt-0.5 text-xs text-muted">{focusedItem.subject_summary}</p>
              </div>
              <button
                type="button"
                onClick={() => setFocusedItem(null)}
                className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
                aria-label="Tutup panel"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-surface-2 p-3.5">
                <div>
                  <p className="text-[10.5px] text-muted">Nominal</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-ink">
                    {formatIdr(focusedItem.amount)}
                  </p>
                </div>
                <div>
                  <p className="text-[10.5px] text-muted">Cabang / Pembuat</p>
                  <p className="mt-0.5 font-medium text-ink">
                    {focusedItem.branch_name} · {focusedItem.maker_name}
                  </p>
                </div>
                <div>
                  <p className="text-[10.5px] text-muted">Umur Kumulatif</p>
                  <p className="mt-0.5 font-mono text-ink">{focusedItem.cumulative_age_hours} jam</p>
                </div>
                <div>
                  <p className="text-[10.5px] text-muted">Status &amp; Rule</p>
                  <p className="mt-0.5 font-mono text-ink">
                    {focusedItem.status} {focusedItem.rule_code ? `(${focusedItem.rule_code})` : ""}
                  </p>
                </div>
              </div>

              {focusedItem.is_maker && !focusedItem.requires_single_owner_override ? (
                <div className="flex items-start gap-2 rounded-xl border border-warning/35 bg-tint-peach p-3 text-[11.5px] text-[var(--tint-ink-peach)]">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    Anda pembuat dokumen ini sehingga tombol Approve dinonaktifkan otomatis (Anti-Self-Approval SoD).
                  </span>
                </div>
              ) : null}

              {/* Decision Controls */}
              {focusedItem.status === "PENDING" || focusedItem.status === "ESCALATED" ? (
                <div className="space-y-3 rounded-xl border border-line p-4">
                  <label className="block text-[11.5px] font-semibold text-ink">
                    Catatan Keputusan {focusedItem.requires_single_owner_override ? "(Wajib min. 10 karakter)" : ""}
                  </label>
                  <textarea
                    rows={2}
                    value={decisionNotes}
                    onChange={(e) => setDecisionNotes(e.target.value)}
                    placeholder="Tuliskan catatan persetujuan, alasan penolakan, atau instruksi revisi..."
                    className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink"
                  />

                  {focusedItem.requires_single_owner_override ? (
                    <div>
                      <label className="block text-[11.5px] font-semibold text-ink">
                        PIN Online Tenant Admin (Single-Owner Override)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        value={onlinePin}
                        onChange={(e) => setOnlinePin(e.target.value)}
                        placeholder="6-8 digit PIN Online TA"
                        className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs text-ink"
                      />
                    </div>
                  ) : null}

                  {isTa ? (
                    <div className="space-y-2 border-t border-line pt-2">
                      <label className="flex items-center gap-2 text-[11.5px] font-medium text-ink">
                        <input
                          type="checkbox"
                          checked={includeSettlement}
                          onChange={(e) => setIncludeSettlement(e.target.checked)}
                        />
                        <span>Sertakan Sub-Form Pencairan Kas/Bank (Executive Emergency Settlement)</span>
                      </label>
                      {includeSettlement ? (
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            value={settlementAccount}
                            onChange={(e) => setSettlementAccount(e.target.value)}
                            placeholder="Akun Kas/Bank Cabang"
                            className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
                          />
                          <input
                            type="date"
                            value={settlementDate}
                            onChange={(e) => setSettlementDate(e.target.value)}
                            className="rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
                          />
                          <input
                            type="text"
                            value={settlementRef}
                            onChange={(e) => setSettlementRef(e.target.value)}
                            placeholder="Nomor Referensi Transfer Bank"
                            className="sm:col-span-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs text-ink"
                          />
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isPending || !focusedItem.can_approve}
                      onClick={() => handleApprove(focusedItem)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40"
                    >
                      <CheckCircle2 className="size-3.5" aria-hidden />
                      <span>
                        {focusedItem.requires_single_owner_override ? "Approve (Single-Owner Override)" : "Approve"}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRejectOrChanges(focusedItem, "REQUEST_CHANGES")}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-warning/40 bg-tint-peach px-3 text-xs font-semibold text-[var(--tint-ink-peach)]"
                    >
                      <RotateCcw className="size-3.5" aria-hidden />
                      <span>Request Changes</span>
                    </button>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRejectOrChanges(focusedItem, "REJECT")}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-danger/40 bg-tint-rose px-3 text-xs font-semibold text-[var(--tint-ink-rose)]"
                    >
                      <XCircle className="size-3.5" aria-hidden />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Maker Resubmit Panel */}
              {focusedItem.can_resubmit ? (
                <div className="space-y-2.5 rounded-xl border border-accent/40 bg-surface-2 p-4">
                  <p className="font-semibold text-ink">
                    Ajukan Ulang Dokumen (Resubmit ke-{focusedItem.resubmit_count + 1})
                  </p>
                  {focusedItem.resubmit_count >= 1 ? (
                    <p className="text-[11px] text-warning">
                      Perhatian: Pengajuan ulang ke-2 akan otomatis dieskalasikan ke Tenant Admin
                      (APPROVAL_RESUBMIT_LIMIT_ESCALATED).
                    </p>
                  ) : null}
                  <input
                    type="text"
                    value={resubmitNotes}
                    onChange={(e) => setResubmitNotes(e.target.value)}
                    placeholder="Ringkasan perbaikan dokumen..."
                    className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"
                  />
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleResubmit(focusedItem)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-white"
                  >
                    <Send className="size-3.5" aria-hidden />
                    <span>Resubmit Sekarang</span>
                  </button>
                </div>
              ) : null}

              {/* Vertical Audit Timeline (PRD 03 §6.4 item 3) */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-muted">
                  <Clock className="size-3.5" aria-hidden />
                  <span>Vertical Audit Timeline</span>
                </h3>
                <ol className="space-y-2 border-l-2 border-line pl-3.5">
                  {focusedItem.timeline.map((step, idx) => (
                    <li key={idx} className="rounded-lg border border-line bg-surface-2 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-ink">{step.action}</span>
                        <span className="font-mono text-[10px] text-muted">
                          {new Date(step.at).toLocaleString("id-ID")}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {step.actor_name} ({step.role})
                      </p>
                      {step.notes ? <p className="mt-1 text-[11.5px] text-ink">{step.notes}</p> : null}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Submit Approval Modal */}
      {showSubmitModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form
            onSubmit={handleSubmitNew}
            className="w-full max-w-md space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-ink">Ajukan Dokumen Persetujuan</h2>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="rounded-lg p-1 text-muted hover:bg-surface-2"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-ink">Jenis Transaksi</label>
                <select
                  value={submitType}
                  onChange={(e) => setSubmitType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink"
                >
                  {SUBJECT_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-ink">Nomor Referensi (opsional)</label>
                <input
                  type="text"
                  value={submitRef}
                  onChange={(e) => setSubmitRef(e.target.value)}
                  placeholder="PO-2026-0099"
                  className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs text-ink"
                />
              </div>

              <div>
                <label className="block font-medium text-ink">Nominal (IDR)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={submitAmount}
                  onChange={(e) => setSubmitAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 font-mono text-xs text-ink"
                />
              </div>

              <div>
                <label className="block font-medium text-ink">Ringkasan Dokumen</label>
                <textarea
                  rows={2}
                  required
                  value={submitSummary}
                  onChange={(e) => setSubmitSummary(e.target.value)}
                  placeholder="Pembelian stok operasional cabang..."
                  className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="min-h-9 rounded-lg border border-line px-3.5 text-xs font-medium text-ink"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="min-h-9 rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {isPending ? "Mengirim..." : "Kirim ke Inbox"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
