"use client";

import type {
  AssetTagPayload,
  FixedAssetDetailResponse,
  FixedAssetRecord,
} from "@japra/api-contract";
import { QrCode, ScanLine } from "lucide-react";
import { useState } from "react";
import { ErpButton, ErpInput, ErpSelect } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpTableEmptyRow, ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { fetchAssetTag } from "@/lib/workspace/client/assetsClient";
import { formatIdr } from "@/lib/workspace/formatters";
import { ASSET_CATEGORIES, ASSET_STATUS_META } from "./assetStatusMeta";
import { AssetDetailCard } from "./AssetDetailCard";

interface AssetRegisterTabProps {
  assets: FixedAssetRecord[];
  selectedAssetId: string | null;
  detail: FixedAssetDetailResponse | null;
  statusFilter: string;
  categoryFilter: string;
  canManage: boolean;
  submitting: boolean;
  onStatusFilterChange: (v: string) => void;
  onCategoryFilterChange: (v: string) => void;
  onSelectAsset: (assetId: string) => void;
  onScanTag: (tagCode: string) => Promise<void>;
  onOpenTagModal: (tag: AssetTagPayload) => void;
  onActivateAsset: (asset: FixedAssetRecord) => void;
  onRequestMaintenance: () => void;
  onRequestDisposal: (asset: FixedAssetRecord) => void;
}

export function AssetRegisterTab({
  assets,
  selectedAssetId,
  detail,
  statusFilter,
  categoryFilter,
  canManage,
  submitting,
  onStatusFilterChange,
  onCategoryFilterChange,
  onSelectAsset,
  onScanTag,
  onOpenTagModal,
  onActivateAsset,
  onRequestMaintenance,
  onRequestDisposal,
}: AssetRegisterTabProps) {
  const [scanCode, setScanCode] = useState("");
  const [scanning, setScanning] = useState(false);

  async function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!scanCode.trim()) return;
    setScanning(true);
    try {
      await onScanTag(scanCode.trim());
    } finally {
      setScanning(false);
    }
  }

  async function handlePreviewTag(assetId: string) {
    const res = await fetchAssetTag(assetId);
    if (res.ok) onOpenTagModal(res.data.tag_payload);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form onSubmit={handleScanSubmit} className="flex flex-wrap items-center gap-2">
          <ErpInput
            noMargin
            sizeVariant="compact"
            value={scanCode}
            onChange={(e) => setScanCode(e.target.value)}
            placeholder="Scan Asset Tag / Code (TAG-...)"
            className="w-60 font-mono"
            aria-label="Scan Asset Tag or Code"
          />
          <ErpButton type="submit" variant="secondary" size="sm" disabled={scanning || !scanCode.trim()}>
            <ScanLine className="size-3.5" aria-hidden />
            {scanning ? "Scanning..." : "Scan Tag"}
          </ErpButton>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <ErpSelect
            noMargin
            sizeVariant="compact"
            value={categoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            aria-label="Filter by asset category"
            className="w-40"
          >
            <option value="">All Categories</option>
            {ASSET_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </ErpSelect>
          <ErpSelect
            noMargin
            sizeVariant="compact"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            aria-label="Filter by asset status"
            className="w-44"
          >
            <option value="">All Statuses</option>
            {Object.entries(ASSET_STATUS_META).map(([key, meta]) => (
              <option key={key} value={key}>{meta.label}</option>
            ))}
          </ErpSelect>
        </div>
      </div>

      <ErpTableShell
        minWidthClassName="min-w-[820px]"
        head={
          <tr>
            <th className="px-4 py-2.5">Code / Tag</th>
            <th className="px-4 py-2.5">Asset &amp; Location</th>
            <th className="px-4 py-2.5">Category</th>
            <th className="px-4 py-2.5 text-right">Cost</th>
            <th className="px-4 py-2.5 text-right">Accum. Dep.</th>
            <th className="px-4 py-2.5 text-right">Net Book Value</th>
            <th className="px-4 py-2.5">Status</th>
            <th className="px-4 py-2.5 text-right">Actions</th>
          </tr>
        }
      >
        {assets.length === 0 ? (
          <ErpTableEmptyRow colSpan={8} message="No fixed assets match the active filter." />
        ) : (
          assets.map((asset) => {
            const meta = ASSET_STATUS_META[asset.status];
            const selected = asset.id === selectedAssetId;
            return (
              <tr
                key={asset.id}
                onClick={() => onSelectAsset(asset.id)}
                className={selected ? "cursor-pointer bg-accent/5" : "cursor-pointer hover:bg-bg/70"}
              >
                <td className="px-4 py-3">
                  <p className="font-mono font-semibold text-accent">{asset.asset_code}</p>
                  <p className="font-mono text-[10.5px] text-muted">{asset.asset_tag}</p>
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium text-ink">{asset.name}</p>
                  <p className="text-[11px] text-muted">
                    {asset.branch_name ?? "Main"} · {asset.location_label || "Unassigned"}
                  </p>
                </td>
                <td className="px-4 py-3 font-mono text-[11px] text-muted">{asset.category}</td>
                <td className="px-4 py-3 text-right font-mono text-ink">{formatIdr(asset.acquisition_cost)}</td>
                <td className="px-4 py-3 text-right font-mono text-muted">{formatIdr(asset.accumulated_depreciation)}</td>
                <td className="px-4 py-3 text-right font-mono font-semibold text-ink">{formatIdr(asset.net_book_value)}</td>
                <td className="px-4 py-3">
                  <ErpStatusBadge tone={meta.tone}>{meta.label}</ErpStatusBadge>
                </td>
                <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                  <ErpButton type="button" variant="ghost" size="sm" onClick={() => handlePreviewTag(asset.id)}>
                    <QrCode className="size-3.5" aria-hidden /> Tag
                  </ErpButton>
                </td>
              </tr>
            );
          })
        )}
      </ErpTableShell>

      {detail ? (
        <AssetDetailCard
          detail={detail}
          canManage={canManage}
          submitting={submitting}
          onShowTag={onOpenTagModal}
          onActivate={onActivateAsset}
          onRequestMaintenance={onRequestMaintenance}
          onRequestDisposal={onRequestDisposal}
        />
      ) : null}
    </div>
  );
}
