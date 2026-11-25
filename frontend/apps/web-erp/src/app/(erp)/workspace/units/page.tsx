"use client";

import type {
  BusinessUnitType,
  StructuredBlockPayload,
  UnitsIndexResponseDto,
} from "@japra/api-contract";
import { Archive, Building2, CheckCircle2, MapPin, Plus, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  createBranch,
  createBusinessUnit,
  extractApiErrorMessage,
  fetchUnitsAndBranches,
  isStructuredBlockPayload,
  updateBranch,
  updateBusinessUnit,
} from "@/lib/workspace/workspaceClient";

const UNIT_TYPES: BusinessUnitType[] = ["RETAIL", "SERVICES", "MANUFACTURING", "AGENCY"];
const TIMEZONES = [
  { value: "Asia/Jakarta", label: "WIB — Asia/Jakarta" },
  { value: "Asia/Makassar", label: "WITA — Asia/Makassar" },
  { value: "Asia/Jayapura", label: "WIT — Asia/Jayapura" },
];

export default function UnitsAndBranchesPage() {
  const { refreshContext } = useWorkspaceContext();
  const [data, setData] = useState<UnitsIndexResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // New Unit form
  const [unitName, setUnitName] = useState("");
  const [unitType, setUnitType] = useState<BusinessUnitType>("RETAIL");

  // New Branch form
  const [branchUnitId, setBranchUnitId] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [branchName, setBranchName] = useState("");
  const [branchTimezone, setBranchTimezone] = useState("Asia/Jakarta");
  const [branchTaxScheme, setBranchTaxScheme] = useState("PPN");
  const [branchAddress, setBranchAddress] = useState("");

  const loadData = useCallback(async () => {
    const res = await fetchUnitsAndBranches();
    if (res.ok) {
      setData(res.data);
      const firstActive = res.data.business_units.find((u) => u.status === "ACTIVE");
      if (firstActive) {
        setBranchUnitId((prev) => prev || firstActive.id);
      }
    } else if (isStructuredBlockPayload(res.data)) {
      setBlockPayload(res.data);
    } else {
      setErrorMessage(extractApiErrorMessage(res.data, "Gagal memuat data unit & cabang."));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await fetchUnitsAndBranches();
      if (!active) return;
      if (res.ok) {
        setData(res.data);
        const firstActive = res.data.business_units.find((u) => u.status === "ACTIVE");
        if (firstActive) {
          setBranchUnitId((prev) => prev || firstActive.id);
        }
      } else if (isStructuredBlockPayload(res.data)) {
        setBlockPayload(res.data);
      } else {
        setErrorMessage(extractApiErrorMessage(res.data, "Gagal memuat data unit & cabang."));
      }
      setLoading(false);
    })();

    return () => {
      active = false;
    };
  }, []);

  function resetFeedback() {
    setErrorMessage(null);
    setBlockPayload(null);
    setNotice(null);
  }

  function handleCreateUnit(e: React.FormEvent) {
    e.preventDefault();
    resetFeedback();
    startTransition(async () => {
      const res = await createBusinessUnit({ name: unitName, unit_type: unitType });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal menambahkan unit bisnis."));
        return;
      }
      setUnitName("");
      setNotice("Unit bisnis baru berhasil dibuat.");
      await Promise.all([loadData(), refreshContext()]);
    });
  }

  function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    resetFeedback();
    startTransition(async () => {
      const res = await createBranch({
        business_unit_id: branchUnitId,
        code: branchCode,
        name: branchName,
        timezone: branchTimezone,
        tax_scheme: branchTaxScheme,
        address: branchAddress || undefined,
      });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal menambahkan cabang."));
        return;
      }
      setBranchCode("");
      setBranchName("");
      setBranchAddress("");
      setNotice("Cabang baru berhasil ditambahkan.");
      await Promise.all([loadData(), refreshContext()]);
    });
  }

  function handleToggleUnitStatus(unitId: string, nextStatus: "ACTIVE" | "ARCHIVED") {
    resetFeedback();
    startTransition(async () => {
      const res = await updateBusinessUnit(unitId, { status: nextStatus });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal mengubah status unit bisnis."));
        return;
      }
      setNotice(nextStatus === "ARCHIVED" ? "Unit bisnis diarsipkan." : "Unit bisnis diaktifkan kembali.");
      await Promise.all([loadData(), refreshContext()]);
    });
  }

  function handleToggleBranchStatus(branchId: string, nextStatus: "ACTIVE" | "ARCHIVED") {
    resetFeedback();
    startTransition(async () => {
      const res = await updateBranch(branchId, { status: nextStatus });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal mengubah status cabang."));
        return;
      }
      setNotice(nextStatus === "ARCHIVED" ? "Cabang diarsipkan." : "Cabang diaktifkan kembali.");
      await Promise.all([loadData(), refreshContext()]);
    });
  }

  const quotas = data?.quotas;
  const activeUnits = data?.business_units.filter((u) => u.status === "ACTIVE") ?? [];

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-wider text-accent">Workspace · Organization</p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-ink">Units &amp; Branches</h1>
        <p className="mt-1 text-xs text-muted">
          Kelola unit bisnis, cabang fisik, zona waktu operasional (WIB/WITA/WIT), dan kuota paket langganan.
        </p>
      </div>

      {blockPayload ? <StructuredBlockBanner payload={blockPayload} onDismiss={() => setBlockPayload(null)} /> : null}
      {errorMessage ? (
        <div role="alert" className="rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger-ink">
          {errorMessage}
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-positive/35 bg-tint-mint px-4 py-3 text-xs text-[var(--tint-ink-mint)]">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Quota Summary Strip */}
      {quotas ? (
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
      ) : null}

      {/* Create Forms */}
      <div className="grid gap-4 lg:grid-cols-2">
        <form onSubmit={handleCreateUnit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
            <Building2 className="size-4 text-accent" aria-hidden />
            <span>Tambah Unit Bisnis</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Nama Unit Bisnis</label>
              <input
                type="text"
                required
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                placeholder="Mis. Retail Jakarta"
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Jenis Unit Usaha</label>
              <select
                value={unitType}
                onChange={(e) => setUnitType(e.target.value as BusinessUnitType)}
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              >
                {UNIT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                    {quotas && !quotas.allowed_unit_types.includes(type) ? " (Business+)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
          >
            <Plus className="size-3.5" aria-hidden />
            <span>Simpan Unit Bisnis</span>
          </button>
        </form>

        <form onSubmit={handleCreateBranch} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
            <MapPin className="size-4 text-accent" aria-hidden />
            <span>Tambah Cabang Baru</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Unit Bisnis</label>
              <select
                required
                value={branchUnitId}
                onChange={(e) => setBranchUnitId(e.target.value)}
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              >
                <option value="">Pilih Unit Bisnis...</option>
                {activeUnits.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name} ({unit.unit_type})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Kode Cabang</label>
              <input
                type="text"
                required
                value={branchCode}
                onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                placeholder="JKT-02"
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Nama Cabang</label>
              <input
                type="text"
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="Cabang Kemang"
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Zona Waktu</label>
              <select
                value={branchTimezone}
                onChange={(e) => setBranchTimezone(e.target.value)}
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Skema Pajak</label>
              <select
                value={branchTaxScheme}
                onChange={(e) => setBranchTaxScheme(e.target.value)}
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              >
                <option value="PPN">PPN</option>
                <option value="PB1">PB1 (Resto/Hospitality)</option>
                <option value="NONE">Non-Pajak</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Alamat (Opsional)</label>
              <input
                type="text"
                value={branchAddress}
                onChange={(e) => setBranchAddress(e.target.value)}
                placeholder="Jl. Kemang Raya No. 10"
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={isPending || !branchUnitId}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
          >
            <Plus className="size-3.5" aria-hidden />
            <span>Simpan Cabang</span>
          </button>
        </form>
      </div>

      {/* Existing Units & Branches Tree */}
      <div className="space-y-4">
        {loading ? (
          <p className="text-xs text-muted">Memuat daftar unit &amp; cabang...</p>
        ) : (
          data?.business_units.map((unit) => (
            <section key={unit.id} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-semibold text-ink">{unit.name}</h3>
                    <span className="rounded-full border border-line bg-bg px-2 py-0.5 font-mono text-[10px] text-muted">
                      {unit.unit_type}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        unit.status === "ACTIVE"
                          ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                          : "bg-bg text-muted"
                      }`}
                    >
                      {unit.status}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggleUnitStatus(unit.id, unit.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
                >
                  {unit.status === "ACTIVE" ? (
                    <>
                      <Archive className="size-3.5" aria-hidden />
                      <span>Arsipkan Unit</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="size-3.5" aria-hidden />
                      <span>Aktifkan</span>
                    </>
                  )}
                </button>
              </div>

              <div className="mt-4 divide-y divide-line">
                {unit.branches.length === 0 ? (
                  <p className="py-2 text-xs text-muted">Belum ada cabang di unit bisnis ini.</p>
                ) : (
                  unit.branches.map((branch) => (
                    <div key={branch.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-accent">{branch.code}</span>
                          <span className="text-sm font-medium text-ink">{branch.name}</span>
                          <span className="font-mono text-[10.5px] text-muted">
                            {branch.timezone} · {branch.tax_scheme} · {branch.member_count ?? 0} staf
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                              branch.status === "ACTIVE"
                                ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                                : "bg-bg text-muted"
                            }`}
                          >
                            {branch.status}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {branch.active_modules.map((m) => (
                            <span
                              key={m}
                              className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] text-muted"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          handleToggleBranchStatus(branch.id, branch.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE")
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-medium text-muted hover:border-line-strong hover:text-ink"
                      >
                        {branch.status === "ACTIVE" ? "Arsipkan" : "Pulihkan"}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
