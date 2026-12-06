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
  const { asset, tag_payload, depreciation_lines, tickets } = detail;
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
          <dt className="font-mono text-[10px] uppercase text-muted">Straight-Line / Mo</dt>
          <dd className="mt-1 text-sm font-semibold text-ink">{formatIdr(asset.monthly_depreciation_estimate)}</dd>
          <p className="mt-0.5 text-[10.5px] text-muted">{asset.useful_life_months} months life</p>
        </div>
      </dl>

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
