"use client";

import type { AuditorOversightSummaryDto } from "@japra/api-contract";
import { CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { useCallback, useState } from "react";
import { TurnstileWidget } from "@/components/auth/signup/TurnstileWidget";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import {
  fetchAuditorOversight,
  submitAuditorOversightDecision,
} from "@/lib/public/auditorOversightClient";
import { formatDateTimeId, formatIdr } from "@/lib/workspace/formatters";
import { extractApiErrorMessage } from "@/lib/workspace/workspaceClient";

interface AuditorOversightCardProps {
  token: string;
}

export function AuditorOversightCard({ token }: AuditorOversightCardProps) {
  const [summary, setSummary] = useState<AuditorOversightSummaryDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadSummary = useCallback(
    async (isCurrent: () => boolean) => {
      const res = await fetchAuditorOversight(token);
      if (!isCurrent()) return;
      if (!res.ok || !res.data) {
        setError(
          extractApiErrorMessage(res.data, "Tautan pengawasan auditor tidak ditemukan atau tidak valid."),
        );
        return;
      }
      setError(null);
      setSummary(res.data.data);
    },
    [token],
  );

  const { loading } = useErpAsyncLoad(loadSummary);

  async function handleDecision(decision: "APPROVE" | "REJECT") {
    if (!turnstileToken) {
      setError("Selesaikan verifikasi keamanan Turnstile terlebih dahulu.");
      return;
    }
    if (decision === "REJECT" && !reason.trim()) {
      setError("Alasan penolakan wajib diisi saat menolak Owner Payroll.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await submitAuditorOversightDecision(token, {
      decision,
      reason: reason.trim() || undefined,
      turnstile_token: turnstileToken,
    });
    setSubmitting(false);

    if (!res.ok || !res.data) {
      setError(extractApiErrorMessage(res.data, "Gagal memproses keputusan auditor."));
      return;
    }

    setSummary((prev) =>
      prev
        ? {
            ...prev,
            ...res.data.data,
            is_consumed: res.data.data.is_consumed ?? true,
            can_decide: res.data.data.can_decide ?? false,
          }
        : res.data.data,
    );
    setNotice(
      decision === "APPROVE"
        ? "Owner Payroll berhasil ditandatangani oleh Auditor Eksternal dan dibuka untuk pencairan."
        : "Owner Payroll ditolak oleh Auditor Eksternal.",
    );
  }

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-line pb-4">
        <ShieldAlert className="size-5 text-accent" aria-hidden />
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-muted">
            JapraERP · External Auditor Oversight (One-Time 256-bit Link)
          </p>
          <h1 className="font-display text-lg font-semibold text-ink">
            Otorisasi Sub-Batch Owner Payroll
          </h1>
        </div>
      </div>

      {loading ? (
        <p className="py-8 text-center text-xs text-muted">Memuat ringkasan otorisasi...</p>
      ) : null}

      {error ? (
        <div className="mt-4 rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="mt-4 rounded-xl border border-positive/40 bg-positive/10 p-3 text-xs text-ink">
          {notice}
        </div>
      ) : null}

      {summary ? (
        <div className="mt-4 space-y-4 text-xs">
          <div className="grid gap-3 rounded-xl border border-line bg-surface-2/60 p-4 sm:grid-cols-2">
            <div>
              <p className="text-muted">Perusahaan / Tenant</p>
              <p className="font-semibold text-ink">
                {summary.tenant_legal_name ?? summary.tenant_display_name ?? "-"}
              </p>
            </div>
            <div>
              <p className="text-muted">Nomor Batch &amp; Periode</p>
              <p className="font-mono font-semibold text-ink">
                {summary.batch_number} · {summary.period_year_month}
              </p>
            </div>
            <div>
              <p className="text-muted">Cakupan &amp; Penerima</p>
              <p className="font-semibold text-ink">
                {summary.batch_scope} ({summary.recipient_count} penerima)
              </p>
            </div>
            <div>
              <p className="text-muted">Status Saat Ini</p>
              <p className="font-mono font-semibold text-ink">{summary.status}</p>
            </div>
            <div>
              <p className="text-muted">Total Gross</p>
              <p className="font-mono font-semibold text-ink">
                {formatIdr(summary.total_gross_amount)}
              </p>
            </div>
            <div>
              <p className="text-muted">Total Net Take-Home</p>
              <p className="font-mono font-semibold text-ink">
                {formatIdr(summary.total_net_amount)}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-muted">
            Demi kepatuhan privasi (Nol PII staf lain), halaman ini hanya menampilkan agregat batch Owner Payroll tanpa daftar karyawan reguler. Batas waktu:{" "}
            <strong className="text-ink">
              {summary.expires_at ? formatDateTimeId(summary.expires_at) : "-"}
            </strong>
            .
          </p>

          {summary.can_decide ? (
            <div className="space-y-3 border-t border-line pt-4">
              <div>
                <label className="block font-medium text-ink">
                  Catatan / Alasan Keputusan (wajib jika menolak)
                </label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Tuliskan catatan pemeriksaan auditor..."
                  className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-ink"
                />
              </div>

              <TurnstileWidget disabled={submitting} onTokenChange={setTurnstileToken} />

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={submitting || !turnstileToken}
                  onClick={() => handleDecision("APPROVE")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-positive px-4 py-2 font-semibold text-white disabled:opacity-50"
                >
                  <CheckCircle2 className="size-4" aria-hidden />
                  <span>{submitting ? "Memproses..." : "Setujui & Tandatangani"}</span>
                </button>
                <button
                  type="button"
                  disabled={submitting || !turnstileToken}
                  onClick={() => handleDecision("REJECT")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-danger px-4 py-2 font-semibold text-danger disabled:opacity-50"
                >
                  <XCircle className="size-4" aria-hidden />
                  <span>Tolak Sub-Batch</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-line bg-surface-2 p-3 text-muted">
              Tautan sekali pakai ini sudah diproses ({summary.status}) atau kedaluwarsa.
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
