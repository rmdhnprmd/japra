"use client";

import type { AssetTagPayload } from "@japra/api-contract";
import { Printer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { ErpButton } from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpCopyButton } from "@/components/erp/shared/ui/ErpCopyButton";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { formatDateId } from "@/lib/workspace/formatters";
import { ASSET_STATUS_META } from "./assetStatusMeta";

interface AssetTagModalProps {
  open: boolean;
  onClose: () => void;
  tag: AssetTagPayload | null;
}

export function AssetTagModal({ open, onClose, tag }: AssetTagModalProps) {
  if (!tag) return null;
  const statusMeta = ASSET_STATUS_META[tag.status];

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="asset-tag-modal-title"
      title={tag.name}
      subtitle={`${tag.asset_code} · ${tag.branch_name ?? "Main Branch"}`}
      panelClassName="w-full max-w-md"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      footerActions={
        <>
          <ErpButton
            type="button"
            variant="secondary"
            size="md"
            rounded="xl"
            onClick={onClose}
            className="bg-surface px-4"
          >
            Close
          </ErpButton>
          <ErpCopyButton
            value={tag.barcode_value}
            label="Copy Tag"
            copiedLabel="Copied Tag"
          />
          <ErpButton
            type="button"
            variant="primary"
            size="md"
            rounded="xl"
            onClick={() => window.print()}
            className="gap-1.5 px-4"
          >
            <Printer className="size-3.5" aria-hidden />
            <span>Print Label</span>
          </ErpButton>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong bg-bg p-5 text-center">
          <div className="rounded-xl border border-line bg-white p-3">
            <QRCodeSVG value={tag.qr_payload} size={136} level="M" />
          </div>
          <div>
            <p className="font-mono text-sm font-bold tracking-wider text-ink">{tag.barcode_value}</p>
            <p className="mt-0.5 font-mono text-[10.5px] text-muted">{tag.qr_payload}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px]">
            <ErpStatusBadge tone={statusMeta.tone}>{statusMeta.label}</ErpStatusBadge>
            <ErpStatusBadge tone="surface" mono>{tag.category}</ErpStatusBadge>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-line bg-surface-2 p-3 text-xs">
          <div>
            <dt className="text-[10.5px] text-muted">Location</dt>
            <dd className="font-medium text-ink">{tag.location_label || "—"}</dd>
          </div>
          <div>
            <dt className="text-[10.5px] text-muted">Serial Number</dt>
            <dd className="font-mono text-ink">{tag.serial_number || "—"}</dd>
          </div>
          <div>
            <dt className="text-[10.5px] text-muted">Acquisition Date</dt>
            <dd className="text-ink">{formatDateId(tag.acquisition_date)}</dd>
          </div>
          <div>
            <dt className="text-[10.5px] text-muted">Branch</dt>
            <dd className="text-ink">{tag.branch_name || tag.branch_code || "—"}</dd>
          </div>
        </dl>
      </div>
    </ErpSheetModal>
  );
}
