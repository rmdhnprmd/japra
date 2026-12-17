"use client";

import type {
  PurchasingWithholdingCertificateDto,
  PurchasingWithholdingMappingDto,
} from "@japra/api-contract";
import { Sparkles } from "lucide-react";
import { useCallback, useState } from "react";
import { PurchasingSubNav } from "@/components/erp/purchasing/PurchasingSubNav";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { ErpButton, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpStatusBox } from "@/components/erp/shared/ui/ErpStatusBox";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatIdr } from "@/lib/workspace/formatters";
import {
  fetchPurchasingWithholdingCertificates,
  fetchPurchasingWithholdingMappings,
  seedPurchasingWithholdingDefaults,
  updatePurchasingWithholdingCertificate,
} from "@/lib/workspace/workspaceClient";

function PurchasingWithholdingTaxesContent() {
  const { branchParam, feedback, submitting, runMutation } = useErpWorkspaceBootstrap();
  const { handleApiError } = feedback;

  const [mappings, setMappings] = useState<PurchasingWithholdingMappingDto[]>([]);
  const [certificates, setCertificates] = useState<PurchasingWithholdingCertificateDto[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [periodYm, setPeriodYm] = useState(() => new Date().toISOString().slice(0, 7));

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [mapRes, certRes] = await Promise.all([
        fetchPurchasingWithholdingMappings(),
        fetchPurchasingWithholdingCertificates({
          branch_id: branchParam,
          period_ym: periodYm || undefined,
          tax_category: categoryFilter,
          status: statusFilter,
        }),
      ]);
      if (!isCurrent()) return;
      if (mapRes.ok && mapRes.data) {
        setMappings(mapRes.data.data ?? []);
      }
      if (certRes.ok && certRes.data) {
        setCertificates(certRes.data.data ?? []);
      } else {
        handleApiError(certRes.data, "Failed to load Bukti Potong register.");
      }
    },
    [branchParam, periodYm, categoryFilter, statusFilter, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleSeedDefaults() {
    feedback.clearFeedback();
    await runMutation(() => seedPurchasingWithholdingDefaults(), {
      errorFallback: "Failed to seed statutory PPh 23 / 4(2) / 22 presets.",
      onSuccess: async (res) => {
        feedback.setNotice(res.data?.message ?? "Statutory PPh defaults seeded.");
        await reload();
      },
    });
  }

  async function handleMarkReported(certId: string) {
    feedback.clearFeedback();
    await runMutation(
      () => updatePurchasingWithholdingCertificate(certId, { status: "REPORTED" }),
      {
        errorFallback: "Failed to mark Bukti Potong as REPORTED.",
        onSuccess: async () => {
          feedback.setNotice("Bukti Potong marked as REPORTED for e-Bupot Unifikasi.");
          await reload();
        },
      },
    );
  }

  return (
    <ErpListWorkspaceShell
      title="PPh Withholding & Bukti Potong Register"
      description="Manage PPh 23 / PPh 4(2) / PPh 22 NPWP & non-NPWP rates and track supplier Bukti Potong synchronized with e-Bupot Unifikasi."
      subNav={<PurchasingSubNav />}
      sheetActions={
        <div className="flex flex-wrap items-center gap-2">
          <ErpInput
            type="month"
            aria-label="Tax Period"
            value={periodYm}
            onChange={(e) => setPeriodYm(e.target.value)}
            className="h-9 w-40"
          />
          <ErpSelect
            aria-label="Filter PPh Category"
            value={categoryFilter}
            noMargin
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 w-36"
          >
            <option value="ALL">All PPh Types</option>
            <option value="PPH_23">PPh 23</option>
            <option value="PPH_4_2">PPh 4(2)</option>
            <option value="PPH_22">PPh 22</option>
          </ErpSelect>
          <ErpSelect
            aria-label="Filter Certificate Status"
            value={statusFilter}
            noMargin
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 w-32"
          >
            <option value="ALL">All Status</option>
            <option value="ISSUED">Issued</option>
            <option value="REPORTED">Reported</option>
            <option value="VOID">Void</option>
          </ErpSelect>
          <ErpRefreshButton
            refreshing={loading}
            disabled={loading}
            onClick={() => void reload()}
            ariaLabel="Refresh withholding tax register"
            rounded="xl"
            className="size-9 px-0"
          />
          <ErpButton
            type="button"
            variant="primary"
            size="sm"
            rounded="xl"
            disabled={submitting}
            onClick={() => void handleSeedDefaults()}
          >
            <Sparkles className="size-3.5" aria-hidden />
            <span>Seed Statutory PPh Presets</span>
          </ErpButton>
        </div>
      }
      feedback={feedback}
      loading={loading}
      loadingMessage="Loading Bukti Potong register..."
    >
      <div className="space-y-5">
        <section className="rounded-2xl border border-line bg-surface-elevated/45 p-4">
          <h2 className="text-sm font-semibold text-ink">
            Active PPh Objects & NPWP / Non-NPWP Tariffs ({mappings.length})
          </h2>
          {mappings.length === 0 ? (
            <p className="mt-1 text-xs text-muted">
              No tenant PPh mappings configured yet. Click &quot;Seed Statutory PPh Presets&quot; to add standard PPh 23, 4(2), and 22 objects.
            </p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {mappings.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-line/70 bg-surface px-3 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-accent">{m.tax_category}</span>
                    <span className="font-mono text-[11px] text-muted">{m.tax_object_code}</span>
                  </div>
                  <p className="mt-1 font-medium text-ink">{m.name}</p>
                  <p className="mt-1 font-mono text-[11px] text-muted">
                    NPWP {m.rate_npwp}% · Non-NPWP {m.rate_non_npwp}%
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-ink">
            Bukti Potong PPh Register (Synced to Finance e-Bupot Unifikasi)
          </h3>
          {certificates.length === 0 ? (
            <ErpStatusBox message="No Bukti Potong certificates recorded for this period and filter." />
          ) : (
            <ErpTableShell
              minWidthClassName="min-w-[860px]"
              head={
                <tr>
                  <th className="px-4 py-3">Certificate No. & Date</th>
                  <th className="px-3 py-3">Supplier & NPWP</th>
                  <th className="px-3 py-3">PPh Type / Object</th>
                  <th className="px-3 py-3 text-right">DPP (IDR)</th>
                  <th className="px-3 py-3 text-right">Rate</th>
                  <th className="px-3 py-3 text-right">Withheld (IDR)</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              }
            >
              {certificates.map((cert) => (
                <tr key={cert.id} className="hover:bg-bg/40">
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs font-semibold text-ink">
                      {cert.certificate_number}
                    </div>
                    <div className="text-[11px] text-muted">
                      {cert.certificate_date} · {cert.source_type}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs">
                    <div className="font-medium text-ink">{cert.counterparty_name}</div>
                    <div className="font-mono text-[11px] text-muted">
                      {cert.counterparty_npwp || "Non-NPWP"}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs text-ink">
                    <div>{cert.tax_category}</div>
                    <div className="text-[11px] text-muted">{cert.tax_object_code}</div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-muted">
                    {formatIdr(cert.dpp_amount)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-ink">
                    {cert.tax_rate}%
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-ink">
                    {formatIdr(cert.tax_amount)}
                  </td>
                  <td className="px-3 py-3">
                    <ErpStatusBadge
                      tone={
                        cert.status === "REPORTED"
                          ? "mint"
                          : cert.status === "VOID"
                            ? "neutral"
                            : "warning"
                      }
                    >
                      {cert.status}
                    </ErpStatusBadge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {cert.status === "ISSUED" ? (
                      <ErpButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={submitting}
                        onClick={() => void handleMarkReported(cert.id)}
                      >
                        Mark Reported
                      </ErpButton>
                    ) : null}
                  </td>
                </tr>
              ))}
            </ErpTableShell>
          )}
        </section>
      </div>
    </ErpListWorkspaceShell>
  );
}

export function PurchasingWithholdingTaxesWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading PPh & Bukti Potong...">
      <PurchasingWithholdingTaxesContent />
    </ErpSuspenseBoundary>
  );
}
