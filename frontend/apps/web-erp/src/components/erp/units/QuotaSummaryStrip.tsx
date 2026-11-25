import type { UnitsIndexResponseDto } from "@japra/api-contract";

interface QuotaSummaryStripProps {
  quotas: UnitsIndexResponseDto["quotas"];
}

export function QuotaSummaryStrip({ quotas }: QuotaSummaryStripProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border border-line bg-surface p-4">
        <p className="font-mono text-[10.5px] uppercase text-muted">Kuota Unit Bisnis ({quotas.tier})</p>
        <p className="mt-1.5 font-display text-xl font-semibold text-ink">
          {quotas.active_business_units} / {quotas.max_business_units ?? "∞"}
        </p>
        <p className="mt-1 text-[11px] text-muted">
          Tipe diizinkan: {quotas.allowed_unit_types.join(", ")}
        </p>
      </div>
      <div className="rounded-xl border border-line bg-surface p-4">
        <p className="font-mono text-[10.5px] uppercase text-muted">Kuota Cabang Aktif</p>
        <p className="mt-1.5 font-display text-xl font-semibold text-ink">
          {quotas.active_branches} / {quotas.max_branches ?? "∞"}
        </p>
        <p className="mt-1 text-[11px] text-muted">
          Maks. perangkat POS per cabang: {quotas.max_pos_devices_per_branch ?? "Sesuai kontrak"}
        </p>
      </div>
      <div className="rounded-xl border border-line bg-surface p-4">
        <p className="font-mono text-[10.5px] uppercase text-muted">Add-on Paket</p>
        <p className="mt-1.5 font-mono text-xs text-ink">{quotas.allowed_addons.join(" · ")}</p>
        <p className="mt-1 text-[11px] text-muted">
          Inter-Unit Requisition: {quotas.can_inter_unit_requisition ? "Tersedia" : "Paket Business+"}
        </p>
      </div>
    </div>
  );
}
