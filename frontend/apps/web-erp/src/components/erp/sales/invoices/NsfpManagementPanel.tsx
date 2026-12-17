"use client";

import type { NsfpAllocationDto } from "@japra/api-contract";
import { Download, FileCode2, Hash, Plus } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import {
  createNsfpAllocation,
  downloadSalesCoretaxXml,
  downloadSalesEfakturCsv,
  fetchNsfpAllocations,
} from "@/lib/workspace/workspaceClient";

interface NsfpManagementPanelProps {
  branchId?: string | null;
  canManage: boolean;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function NsfpManagementPanel({
  branchId,
  canManage,
  onNotice,
  onError,
}: NsfpManagementPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [pools, setPools] = useState<NsfpAllocationDto[]>([]);
  const [periodYm, setPeriodYm] = useState(() => new Date().toISOString().slice(0, 7));
  const [fiscalYear, setFiscalYear] = useState(() => String(new Date().getFullYear()));
  const [txCode, setTxCode] = useState("010");
  const [prefix, setPrefix] = useState("010.000-26.");
  const [startNo, setStartNo] = useState("1");
  const [endNo, setEndNo] = useState("100");
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadPools = useCallback(
    async (isCurrent: () => boolean) => {
      if (!expanded) return;
      const res = await fetchNsfpAllocations({ branch_id: branchId });
      if (isCurrent() && res.ok && res.data) {
        setPools(res.data.data);
      }
    },
    [expanded, branchId],
  );

  const { reload } = useErpAsyncLoad(loadPools);

  async function handleCreatePool(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await createNsfpAllocation({
        branch_id: branchId || null,
        fiscal_year: Number(fiscalYear) || new Date().getFullYear(),
        transaction_code: txCode.trim() || "010",
        prefix: prefix.trim(),
        start_number: Number(startNo) || 1,
        end_number: Number(endNo) || 100,
      });
      if (!res.ok) {
        onError("Failed to register NSFP allocation range.");
        return;
      }
      onNotice("NSFP range registered and active for automatic sequential allocation.");
      await reload();
    } finally {
      setSaving(false);
    }
  }

  async function handleExport(kind: "csv" | "xml") {
    setExporting(true);
    try {
      const res =
        kind === "csv"
          ? await downloadSalesEfakturCsv({ branch_id: branchId, period_ym: periodYm })
          : await downloadSalesCoretaxXml({ branch_id: branchId, period_ym: periodYm });
      if (!res.ok) {
        onError(res.error ?? "Failed to export tax file.");
      }
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mb-4 rounded-xl border border-line bg-surface px-4 py-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Hash className="size-4 text-accent" aria-hidden />
          <span className="font-semibold text-ink">
            e-Faktur / Coretax & NSFP Pool
          </span>
          <span className="text-muted">
            Sequential tax invoice numbering & DJP Output VAT export
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ErpInput
            type="month"
            aria-label="Tax export period"
            value={periodYm}
            onChange={(e) => setPeriodYm(e.target.value)}
            className="h-8 w-36 text-xs"
          />
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={exporting}
            className="gap-1.5"
            onClick={() => void handleExport("csv")}
          >
            <Download className="size-3.5" aria-hidden />
            <span>e-Faktur CSV</span>
          </ErpButton>
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={exporting}
            className="gap-1.5"
            onClick={() => void handleExport("xml")}
          >
            <FileCode2 className="size-3.5" aria-hidden />
            <span>Coretax XML</span>
          </ErpButton>
          <ErpButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded ? "Hide NSFP Pool" : "Manage NSFP Pool"}
          </ErpButton>
        </div>
      </div>

      {expanded ? (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          {canManage ? (
            <form onSubmit={handleCreatePool} className="grid gap-3 sm:grid-cols-6 items-end">
              <ErpFormField htmlFor="nsfp-fy" label="Fiscal Year">
                <ErpInput
                  id="nsfp-fy"
                  type="number"
                  value={fiscalYear}
                  onChange={(e) => setFiscalYear(e.target.value)}
                  required
                />
              </ErpFormField>
              <ErpFormField htmlFor="nsfp-tx" label="Tx Code">
                <ErpInput
                  id="nsfp-tx"
                  maxLength={3}
                  value={txCode}
                  onChange={(e) => setTxCode(e.target.value)}
                />
              </ErpFormField>
              <ErpFormField htmlFor="nsfp-prefix" label="Prefix">
                <ErpInput
                  id="nsfp-prefix"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  required
                />
              </ErpFormField>
              <ErpFormField htmlFor="nsfp-start" label="Start Seq">
                <ErpInput
                  id="nsfp-start"
                  type="number"
                  min={0}
                  value={startNo}
                  onChange={(e) => setStartNo(e.target.value)}
                  required
                />
              </ErpFormField>
              <ErpFormField htmlFor="nsfp-end" label="End Seq">
                <ErpInput
                  id="nsfp-end"
                  type="number"
                  min={0}
                  value={endNo}
                  onChange={(e) => setEndNo(e.target.value)}
                  required
                />
              </ErpFormField>
              <ErpButton type="submit" variant="primary" size="sm" disabled={saving} className="gap-1">
                <Plus className="size-3.5" aria-hidden />
                <span>{saving ? "Saving..." : "Add Range"}</span>
              </ErpButton>
            </form>
          ) : null}

          <div className="divide-y divide-line rounded-lg border border-line bg-bg/30">
            {pools.length === 0 ? (
              <div className="px-3 py-4 text-center text-muted">
                No NSFP ranges registered yet.
              </div>
            ) : (
              pools.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                  <div>
                    <span className="font-mono font-semibold text-ink">
                      {p.prefix}
                      {String(p.start_number).padStart(p.zero_pad_length, "0")} —{" "}
                      {String(p.end_number).padStart(p.zero_pad_length, "0")}
                    </span>
                    <span className="ml-2 text-muted">
                      (Next: {p.next_number} · Remaining: {p.remaining_count})
                    </span>
                  </div>
                  <ErpStatusBadge tone={p.status === "ACTIVE" ? "mint" : "neutral"}>
                    {p.status}
                  </ErpStatusBadge>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
