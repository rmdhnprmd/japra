"use client";

import type { AuditorOversightSummaryDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { useErpAsyncLoad } from "@/components/erp/shared/useErpAsyncLoad";
import {
  fetchAuditorOversight,
  submitAuditorOversightDecision,
} from "@/lib/public/auditorOversightClient";
import { extractApiErrorMessage } from "@/lib/workspace/workspaceClient";

export type AuditorDecision = "APPROVE" | "REJECT";

/**
 * Manages loading and one-time decision submission for an external auditor oversight token.
 */
export function useAuditorOversight(token: string) {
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
          extractApiErrorMessage(
            res.data,
            "Tautan pengawasan auditor tidak ditemukan atau tidak valid.",
          ),
        );
        return;
      }
      setError(null);
      setSummary(res.data.data);
    },
    [token],
  );

  const { loading } = useErpAsyncLoad(loadSummary);

  const handleDecision = useCallback(
    async (decision: AuditorDecision) => {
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

      try {
        const res = await submitAuditorOversightDecision(token, {
          decision,
          reason: reason.trim() || undefined,
          turnstile_token: turnstileToken,
        });

        if (!res.ok || !res.data) {
          setError(extractApiErrorMessage(res.data, "Gagal memproses keputusan auditor."));
          return;
        }

        const updated = res.data.data;
        setSummary((prev) =>
          prev
            ? {
                ...prev,
                ...updated,
                is_consumed: updated.is_consumed ?? true,
                can_decide: updated.can_decide ?? false,
              }
            : updated,
        );
        setNotice(
          decision === "APPROVE"
            ? "Owner Payroll berhasil ditandatangani oleh Auditor Eksternal dan dibuka untuk pencairan."
            : "Owner Payroll ditolak oleh Auditor Eksternal.",
        );
      } finally {
        setSubmitting(false);
      }
    },
    [reason, token, turnstileToken],
  );

  return {
    summary,
    loading,
    error,
    notice,
    reason,
    setReason,
    turnstileToken,
    setTurnstileToken,
    submitting,
    handleDecision,
  };
}
