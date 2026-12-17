"use client";

import type { FixedAssetDetailResponse, FixedAssetRecord } from "@japra/api-contract";
import { Play, QrCode, Trash2, Wrench } from "lucide-react";
import {
  ErpButton,
  ErpFormSectionCard,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { resolveErpStatusTone } from "@/components/erp/shared/utils/erpStatusTone";
import { formatDateId, formatEnumLabel, formatIdr } from "@/lib/workspace/formatters";
import { ASSET_STATUS_META } from "./assetStatusMeta";

interface AssetDetailCardProps {
  detail: FixedAssetDetailResponse;
  canManage: boolean;
  submitting: boolean;
  onShowTag: (tag: FixedAssetDetailResponse["tag_payload"]) => void;
  onActivate: (asset: FixedAssetRecord) => void;
  onRequestMaintenance: () => void;
  onRequestDisposal: (asset: FixedAssetRecord) => void;
}

export function AssetDetailCard({
  detail,
  canManage,
  submitting,
  onShowTag,
  onActivate,
  onRequestMaintenance,
  onRequestDisposal,
}: AssetDetailCardProps) {
  const { asset, tag_payload, dual_book, depreciation_lines, tickets } = detail;
  const meta = ASSET_STATUS_META[asset.status];

  return (
    <ErpFormSectionCard
      title={
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-accent">{asset.asset_code}</span>
            <ErpStatusBadge tone="surface" mono>{asset.asset_tag}</ErpStatusBadge>
            <ErpStatusBadge tone={meta.tone}>{meta.label}</ErpStatusBadge>
          </div>
          <h3 className="font-display text-base font-semibold text-ink">{asset.name}</h3>
        </div>
      }
      description={
        `${asset.branch_name ?? "Main Branch"} · ${asset.location_label || "Unassigned location"} · ${asset.serial_number ? `SN ${asset.serial_number}` : "No S/N"}`
      }
      actions={
        <div className="flex flex-wrap gap-2">
          <ErpButton type="button" variant="secondary" size="sm" onClick={() => onShowTag(tag_payload)}>
            <QrCode className="size-3.5" aria-hidden /> Asset Tag / QR
          </ErpButton>
          {canManage && asset.status === "ASSET_REGISTERED" ? (
            <ErpButton type="button" variant="positive" size="sm" disabled={submitting} onClick={() => onActivate(asset)}>
              <Play className="size-3.5" aria-hidden /> Place In Service
            </ErpButton>
          ) : null}
          {canManage && asset.status !== "DISPOSED" ? (
            <>
              <ErpButton type="button" variant="secondary" size="sm" onClick={onRequestMaintenance}>
                <Wrench className="size-3.5" aria-hidden /> Log Service
              </ErpButton>
              <ErpButton type="button" variant="danger" size="sm" onClick={() => onRequestDisposal(asset)}>
                <Trash2 className="size-3.5" aria-hidden /> Request Disposal
              </ErpButton>
            </>
          ) : null}
        </div>
      }
    >

      <dl className="mt-4 grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-line bg-bg p-3">
          <dt className="font-mono text-[10px] uppercase text-muted">Acquisition Cost</dt>
          <dd className="mt-1 text-sm font-semibold text-ink">{formatIdr(asset.acquisition_cost)}</dd>
          <p className="mt-0.5 text-[10.5px] text-muted">Acquired {formatDateId(asset.acquisition_date)}</p>
        </div>
        <div className="rounded-xl border border-line bg-bg p-3">
          <dt className="font-mono text-[10px] uppercase text-muted">Accum. Depreciation</dt>
          <dd className="mt-1 text-sm font-semibold text-ink">{formatIdr(asset.accumulated_depreciation)}</dd>
          <p className="mt-0.5 text-[10.5px] text-muted">Last period: {asset.last_depreciated_period || "None"}</p>
        </div>
        <div className="rounded-xl border border-line bg-bg p-3">
          <dt className="font-mono text-[10px] uppercase text-muted">Net Book Value</dt>
          <dd className="mt-1 text-sm font-semibold text-accent">{formatIdr(asset.net_book_value)}</dd>
          <p className="mt-0.5 text-[10.5px] text-muted">Salvage: {formatIdr(asset.salvage_value)}</p>
        </div>
        <div className="rounded-xl border border-line bg-bg p-3">
          <dt className="font-mono text-[10px] uppercase text-muted">
            {formatEnumLabel(asset.depreciation_method)}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-ink">
            {asset.depreciation_method === "UNITS_OF_PRODUCTION"
              ? `${(asset.units_produced_total ?? 0).toLocaleString("id-ID")} / ${(asset.total_units ?? 0).toLocaleString("id-ID")} u`
              : formatIdr(asset.monthly_depreciation_estimate)}
          </dd>
          <p className="mt-0.5 text-[10.5px] text-muted">
            {asset.fiscal_group
              ? `Fiskal: ${asset.fiscal_group} (${((asset.fiscal_rate ?? 0) * 100).toFixed(2).replace(/\.00$/, "")}%)`
              : `${asset.useful_life_months} months life`}
          </p>
        </div>
      </dl>

      {dual_book && dual_book.rows.length > 0 ? (
        <div className="mt-4 rounded-xl border border-line bg-bg p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase text-muted">
                Dual-Book Schedule (PSAK 16 Commercial vs UU PPh Pasal 11 Fiscal)
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {dual_book.fiscal_group_label ?? "Commercial only"} ·{" "}
                {dual_book.fiscal_depreciation_method ? formatEnumLabel(dual_book.fiscal_depreciation_method) : "—"}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 font-mono text-[11px]">
              <span>
                Komersial: <strong>{formatIdr(dual_book.summary.total_commercial_projected)}</strong>
              </span>
              <span>
                Fiskal: <strong className="text-accent">{formatIdr(dual_book.summary.total_fiscal_depreciation)}</strong>
              </span>
              <span>
                Net Koreksi:{" "}
                <strong className={dual_book.summary.net_fiscal_correction >= 0 ? "text-warning-ink" : "text-positive-ink"}>
                  {dual_book.summary.net_fiscal_correction >= 0 ? "+" : ""}
                  {formatIdr(dual_book.summary.net_fiscal_correction)}
                </strong>
              </span>
            </div>
          </div>
          <div className="mt-2.5 overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-[11px]">
              <thead className="border-b border-line font-mono text-[10px] uppercase text-muted">
                <tr>
                  <th className="py-1.5 pr-3">Tahun</th>
                  <th className="py-1.5 pr-3 text-right">Komersial</th>
                  <th className="py-1.5 pr-3 text-right">Fiskal</th>
                  <th className="py-1.5 pr-3 text-right">NBV Fiskal Akhir</th>
                  <th className="py-1.5 text-right">Koreksi Fiskal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60 font-mono tabular-nums">
                {dual_book.rows.map((r) => (
                  <tr key={r.fiscal_year}>
                    <td className="py-1.5 pr-3 text-ink">{r.fiscal_year}</td>
                    <td className="py-1.5 pr-3 text-right text-ink">{formatIdr(r.commercial_depreciation_amount)}</td>
                    <td className="py-1.5 pr-3 text-right text-accent">{formatIdr(r.fiscal_depreciation_amount)}</td>
                    <td className="py-1.5 pr-3 text-right text-muted">
                      {r.closing_fiscal_nbv !== null ? formatIdr(r.closing_fiscal_nbv) : "—"}
                    </td>
                    <td className="py-1.5 text-right">
                      <span
                        className={
                          r.correction_type === "POSITIVE"
                            ? "text-warning-ink"
                            : r.correction_type === "NEGATIVE"
                              ? "text-positive-ink"
                              : "text-muted"
                        }
                      >
                        {r.fiscal_correction_amount > 0 ? "+" : ""}
                        {formatIdr(r.fiscal_correction_amount)} ({r.correction_type})
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-bg p-3 text-xs">
          <p className="font-mono text-[10px] uppercase text-muted">Recent Depreciation Lines ({depreciation_lines.length})</p>
          {depreciation_lines.length === 0 ? (
            <p className="mt-2 text-[11px] text-muted">No depreciation posted yet.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {depreciation_lines.slice(0, 4).map((line) => (
                <li key={line.id} className="flex items-center justify-between text-[11px]">
                  <span className="font-mono text-ink">{line.period_year_month}</span>
                  <span className="text-muted">−{formatIdr(line.depreciation_amount)}</span>
                  <span className="font-medium text-ink">NBV {formatIdr(line.closing_net_book_value)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-xl border border-line bg-bg p-3 text-xs">
          <p className="font-mono text-[10px] uppercase text-muted">Recent Service Tickets ({tickets.length})</p>
          {tickets.length === 0 ? (
            <p className="mt-2 text-[11px] text-muted">No maintenance tickets logged.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {tickets.slice(0, 4).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-ink">{t.ticket_number} · {t.title}</span>
                  <ErpStatusBadge tone={resolveErpStatusTone(t.status)} className="shrink-0 px-2">
                    {formatEnumLabel(t.status)}
                  </ErpStatusBadge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ErpFormSectionCard>
  );
}
