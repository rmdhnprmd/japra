"use client";

import type {
  ProjectProfitabilityResponse,
  ProjectSummaryDto,
} from "@japra/api-contract";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatCard } from "@/components/erp/shared/ui/ErpStatCard";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";

interface ProjectProfitabilityTabProps {
  projects: ProjectSummaryDto[];
  selectedProjectId: string | null;
  profitability: ProjectProfitabilityResponse | null;
  onSelectProject: (projectId: string) => void;
  onRefresh: () => void;
}

export function ProjectProfitabilityTab({
  projects,
  selectedProjectId,
  profitability,
  onSelectProject,
  onRefresh,
}: ProjectProfitabilityTabProps) {
  const s = profitability?.summary;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-line bg-bg p-4">
        <div className="min-w-[260px] flex-1 max-w-md">
          <ErpFormField label="Pilih Proyek untuk Analisis P&L" size="compact" labelTone="muted">
            <ErpSelect
              aria-label="Pilih proyek untuk laporan profitabilitas"
              value={selectedProjectId ?? ""}
              onChange={(e) => {
                if (e.target.value) onSelectProject(e.target.value);
              }}
            >
              <option value="">— Pilih Proyek —</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.project_code} · {p.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
        </div>
        <ErpButton type="button" variant="secondary" size="sm" onClick={onRefresh}>
          Refresh P&amp;L
        </ErpButton>
      </div>

      {!profitability || !s ? (
        <div className="rounded-2xl border border-dashed border-line p-8 text-center text-xs text-muted">
          Pilih proyek untuk melihat laporan Profitabilitas (P&amp;L) real-time.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <ErpStatCard
              label="Pendapatan Tertagih / Kontrak"
              value={formatIdr(s.recognized_revenue)}
              footer={`Kontrak: ${formatIdr(s.contract_value)}`}
            />
            <ErpStatCard
              label="Total Biaya Aktual"
              value={formatIdr(s.total_actual_cost)}
              footer={
                s.cost_budget_amount > 0
                  ? `Anggaran: ${formatIdr(s.cost_budget_amount)} (${s.budget_utilization_pct ?? 0}%)`
                  : "Anggaran biaya belum ditetapkan"
              }
            />
            <ErpStatCard
              label="Varians Anggaran Biaya"
              value={`${s.budget_variance >= 0 ? "+" : ""}${formatIdr(s.budget_variance)}`}
              footer={s.budget_variance >= 0 ? "Under budget (Hemat)" : "Over budget"}
            />
            <ErpStatCard
              label="Laba Bersih & Margin"
              value={formatIdr(s.net_profit)}
              footer={`Margin Proyek: ${s.profit_margin_pct.toFixed(2)}%`}
            />
          </div>

          <ErpFormSectionCard
            title="Ringkasan Laba / Rugi Proyek (Real-Time)"
            description={`${profitability.project_code} · ${profitability.project_name}`}
            headerBorder={false}
            className="p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <div className="rounded-xl border border-line bg-surface-2/40 p-3">
                <p className="text-[11px] text-muted">Biaya Tenaga Kerja Internal</p>
                <p className="mt-1 font-mono text-sm font-semibold text-ink">
                  {formatIdr(s.internal_labor_cost)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {s.total_approved_hours.toFixed(2)} jam approved
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/40 p-3">
                <p className="text-[11px] text-muted">Komitmen Purchase Order (PO)</p>
                <p className="mt-1 font-mono text-sm font-semibold text-ink">
                  {formatIdr(s.po_committed_cost)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {profitability.purchase_orders.length} PO disetujui/berjalan
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/40 p-3">
                <p className="text-[11px] text-muted">Tagihan Supplier Diposting (Bill)</p>
                <p className="mt-1 font-mono text-sm font-semibold text-ink">
                  {formatIdr(s.supplier_bill_cost)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {profitability.supplier_bills.length} Supplier Bill terverifikasi
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/40 p-3">
                <p className="text-[11px] text-muted">Beban Jurnal Manual (MOD-05)</p>
                <p className="mt-1 font-mono text-sm font-semibold text-ink">
                  {formatIdr(s.manual_journal_cost)}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {profitability.manual_journals.length} entri jurnal beban
                </p>
              </div>
            </div>
          </ErpFormSectionCard>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">
              Rincian Biaya Tenaga Kerja Internal (Approved Timesheets × Internal Cost Rate)
            </h3>
            <ErpTableShell
              minWidthClassName="min-w-[640px]"
              head={
                <tr>
                  <th className="px-4 py-2.5">Anggota Tim</th>
                  <th className="px-4 py-2.5">Peran</th>
                  <th className="px-4 py-2.5 text-right">Jam Approved</th>
                  <th className="px-4 py-2.5 text-right">Internal Cost Rate / Jam</th>
                  <th className="px-4 py-2.5 text-right">Total Biaya Tenaga Kerja</th>
                </tr>
              }
            >
              {profitability.labor_breakdown.length === 0 ? (
                <ErpTableEmptyRow colSpan={5} message="Belum ada timesheet yang disetujui pada proyek ini." />
              ) : (
                profitability.labor_breakdown.map((row) => (
                  <tr key={row.user_id} className="hover:bg-bg/70">
                    <td className="px-4 py-2.5 text-xs font-medium text-ink">{row.member_name}</td>
                    <td className="px-4 py-2.5 text-xs text-muted">{row.role_label}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs">{row.approved_hours.toFixed(2)}h</td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs">{formatIdr(row.cost_rate_per_hour)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-ink">
                      {formatIdr(row.labor_cost)}
                    </td>
                  </tr>
                ))
              )}
            </ErpTableShell>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-ink">Tagihan Supplier Diposting (Supplier Bills)</h3>
              <ErpTableShell
                minWidthClassName="min-w-[480px]"
                head={
                  <tr>
                    <th className="px-4 py-2.5">No. Bill</th>
                    <th className="px-4 py-2.5">Pemasok</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Biaya (IDR)</th>
                  </tr>
                }
              >
                {profitability.supplier_bills.length === 0 ? (
                  <ErpTableEmptyRow colSpan={4} message="Belum ada Supplier Bill diposting tertaut proyek ini." />
                ) : (
                  profitability.supplier_bills.map((b) => (
                    <tr key={b.id} className="hover:bg-bg/70">
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-accent">{b.bill_number}</td>
                      <td className="px-4 py-2.5 text-xs text-ink">{b.supplier_name}</td>
                      <td className="px-4 py-2.5 text-xs">
                        <ErpStatusBadge tone="surface">{formatEnumLabel(b.status)}</ErpStatusBadge>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-ink">
                        {formatIdr(b.amount_idr)}
                      </td>
                    </tr>
                  ))
                )}
              </ErpTableShell>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-ink">Komitmen PO &amp; Jurnal Manual Beban</h3>
              <ErpTableShell
                minWidthClassName="min-w-[480px]"
                head={
                  <tr>
                    <th className="px-4 py-2.5">Sumber / Dokumen</th>
                    <th className="px-4 py-2.5">Keterangan</th>
                    <th className="px-4 py-2.5 text-right">Nilai (IDR)</th>
                  </tr>
                }
              >
                {profitability.purchase_orders.length === 0 && profitability.manual_journals.length === 0 ? (
                  <ErpTableEmptyRow colSpan={3} message="Belum ada PO atau Jurnal Manual tertaut proyek ini." />
                ) : (
                  <>
                    {profitability.purchase_orders.map((po) => (
                      <tr key={`po-${po.id}`} className="hover:bg-bg/70">
                        <td className="px-4 py-2.5 font-mono text-xs text-accent">
                          PO · {po.po_number}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-muted">
                          {po.supplier_name} ({formatEnumLabel(po.status)}) — Committed
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-muted">
                          {formatIdr(po.amount_idr)}
                        </td>
                      </tr>
                    ))}
                    {profitability.manual_journals.map((mj) => (
                      <tr key={`mj-${mj.journal_id}-${mj.coa_code}`} className="hover:bg-bg/70">
                        <td className="px-4 py-2.5 font-mono text-xs text-ink">
                          {mj.journal_number} ({mj.coa_code})
                        </td>
                        <td className="px-4 py-2.5 text-xs text-ink">{mj.description}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-ink">
                          {formatIdr(mj.amount_idr)}
                        </td>
                      </tr>
                    ))}
                  </>
                )}
              </ErpTableShell>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
