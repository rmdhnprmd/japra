"use client";

import type {
  RolesIndexResponseDto,
  RoleSummaryDto,
  StructuredBlockPayload,
  TaskMarker,
} from "@japra/api-contract";
import { CheckCircle2, Copy, Lock, Shield, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import {
  deleteCustomRole,
  duplicateBuiltInRole,
  extractApiErrorMessage,
  fetchRolesAndPermissions,
  isStructuredBlockPayload,
  updateCustomRole,
} from "@/lib/workspace/workspaceClient";

const BRANCH_BUILT_IN_OPTIONS = [
  { code: "BRANCH_MANAGER", label: "Branch Manager" },
  { code: "ACCOUNTANT", label: "Branch Accountant" },
  { code: "PURCHASING", label: "Purchasing Staff" },
  { code: "WAREHOUSE_STAFF", label: "Warehouse Staff" },
  { code: "HR_PAYROLL", label: "HR & Payroll" },
  { code: "SALES_STAFF", label: "Sales Staff" },
  { code: "PROJECT_STAFF", label: "Project Staff" },
  { code: "CASHIER", label: "POS Cashier" },
];

function markerPillClass(marker: TaskMarker): string {
  switch (marker) {
    case "Create":
      return "bg-tint-sky text-[var(--tint-ink-sky)]";
    case "Receive":
      return "bg-tint-mint text-[var(--tint-ink-mint)]";
    case "Verify":
    case "Reconcile":
      return "bg-tint-lavender text-[var(--tint-ink-lavender)]";
    case "Approve":
    case "Pay":
      return "bg-tint-peach text-[var(--tint-ink-peach)]";
    case "Configure":
      return "bg-danger-soft text-danger-ink";
    default:
      return "bg-bg text-muted border border-line";
  }
}

export default function RolesAndPermissionsPage() {
  const [data, setData] = useState<RolesIndexResponseDto | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);

  // Duplicate form
  const [showDuplicate, setShowDuplicate] = useState(false);
  const [baseRoleCode, setBaseRoleCode] = useState("WAREHOUSE_STAFF");
  const [customName, setCustomName] = useState("");
  const [selectedPermCodes, setSelectedPermCodes] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    const res = await fetchRolesAndPermissions();
    if (res.ok) {
      setData(res.data);
      setSelectedRoleId((prev) => prev ?? res.data.roles[0]?.id ?? null);
    } else if (isStructuredBlockPayload(res.data)) {
      setBlockPayload(res.data);
    } else {
      setErrorMessage(extractApiErrorMessage(res.data, "Gagal memuat katalog peran & izin."));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await fetchRolesAndPermissions();
      if (!active) return;
      if (res.ok) {
        setData(res.data);
        setSelectedRoleId((prev) => prev ?? res.data.roles[0]?.id ?? null);
      } else if (isStructuredBlockPayload(res.data)) {
        setBlockPayload(res.data);
      } else {
        setErrorMessage(extractApiErrorMessage(res.data, "Gagal memuat katalog peran & izin."));
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const selectedRole: RoleSummaryDto | null = useMemo(
    () => data?.roles.find((r) => r.id === selectedRoleId) ?? null,
    [data, selectedRoleId],
  );

  const branchAssignablePermissions = useMemo(
    () => (data?.permission_catalog ?? []).filter((p) => !p.is_tenant_exclusive),
    [data],
  );

  function openDuplicateFrom(baseCode: string) {
    setBaseRoleCode(baseCode);
    const baseRole = data?.roles.find((r) => r.code === baseCode);
    const defaultCodes = (baseRole?.permissions ?? [])
      .filter((p) => !p.is_tenant_exclusive)
      .map((p) => p.code);
    setSelectedPermCodes(defaultCodes);
    setCustomName(`${baseRole?.name ?? baseCode} Custom`);
    setShowDuplicate(true);
    setNotice(null);
    setErrorMessage(null);
    setBlockPayload(null);
  }

  function togglePermCode(code: string) {
    setSelectedPermCodes((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  }

  function handleDuplicateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setErrorMessage(null);
    setBlockPayload(null);

    startTransition(async () => {
      const res = await duplicateBuiltInRole({
        base_role_code: baseRoleCode,
        name: customName,
        permission_codes: selectedPermCodes,
      });

      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal menduplikasi peran kustom."));
        return;
      }

      setShowDuplicate(false);
      setNotice("Peran kustom berhasil dibuat dengan pewarisan penanda tugas SoD.");
      await loadData();
      if (res.data.role?.id) {
        setSelectedRoleId(res.data.role.id);
      }
    });
  }

  function handleSaveCustomRolePermissions(role: RoleSummaryDto, nextCodes: string[]) {
    setNotice(null);
    setErrorMessage(null);
    setBlockPayload(null);

    startTransition(async () => {
      const res = await updateCustomRole(role.id, { permission_codes: nextCodes });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal memperbarui izin peran kustom."));
        return;
      }
      setNotice(`Izin peran ${role.name} diperbarui (context_version anggota dinaikkan).`);
      await loadData();
    });
  }

  function handleDeleteCustomRole(role: RoleSummaryDto) {
    setNotice(null);
    setErrorMessage(null);
    startTransition(async () => {
      const res = await deleteCustomRole(role.id);
      if (!res.ok) {
        setErrorMessage(extractApiErrorMessage(res.data, "Gagal menghapus peran kustom."));
        return;
      }
      setNotice(`Peran kustom ${role.name} dihapus.`);
      setSelectedRoleId(null);
      await loadData();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-accent">Workspace · RBAC &amp; SoD</p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-ink">Roles &amp; Permissions</h1>
          <p className="mt-1 text-xs text-muted">
            Delapan peran cabang bawaan bersifat imutabel. Peran kustom wajib dibuat lewat duplikasi peran bawaan agar 9
            penanda tugas SoD tetap utuh.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openDuplicateFrom(selectedRole?.base_built_in_code && BRANCH_BUILT_IN_OPTIONS.some((b) => b.code === selectedRole.base_built_in_code) ? selectedRole.base_built_in_code : "WAREHOUSE_STAFF")}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)]"
        >
          <Copy className="size-3.5" aria-hidden />
          <span>Duplicate to Custom Role</span>
          {data && !data.can_create_custom_roles ? <Lock className="size-3.5" aria-hidden /> : null}
        </button>
      </div>

      {/* 9 Canonical Task Markers Legend */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-3 text-[11px]">
        <span className="mr-1 font-mono text-[10.5px] uppercase text-muted">9 Task Markers:</span>
        {(data?.task_markers ?? []).map((marker) => (
          <span key={marker} className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-medium ${markerPillClass(marker)}`}>
            {marker}
          </span>
        ))}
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

      {/* Duplicate Modal/Panel */}
      {showDuplicate ? (
        <form onSubmit={handleDuplicateSubmit} className="space-y-4 rounded-2xl border border-accent/50 bg-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">Duplikasi Peran Bawaan ke Peran Kustom</h2>
            <button type="button" onClick={() => setShowDuplicate(false)} className="text-xs text-muted hover:text-ink">
              Batal
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Sumber Peran Bawaan</label>
              <select
                value={baseRoleCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setBaseRoleCode(code);
                  const baseRole = data?.roles.find((r) => r.code === code);
                  setSelectedPermCodes(
                    (baseRole?.permissions ?? []).filter((p) => !p.is_tenant_exclusive).map((p) => p.code),
                  );
                }}
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              >
                {BRANCH_BUILT_IN_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">Nama Peran Kustom</label>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Mis. Staf Gudang Senior"
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              />
            </div>
          </div>

          <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-line bg-bg/60 p-3">
            <p className="mb-2 font-mono text-[10.5px] uppercase text-muted">
              Pilih Izin Cabang (Izin Tenant Admin/Billing otomatis dikecualikan)
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {branchAssignablePermissions.map((perm) => (
                <label
                  key={perm.code}
                  className="flex cursor-pointer items-start gap-2 rounded-lg border border-line/60 bg-surface p-2 text-xs hover:border-line-strong"
                >
                  <input
                    type="checkbox"
                    checked={selectedPermCodes.includes(perm.code)}
                    onChange={() => togglePermCode(perm.code)}
                    className="mt-0.5"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-ink">{perm.label}</span>
                    <span className="mt-0.5 inline-flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-muted">{perm.code}</span>
                      <span className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] ${markerPillClass(perm.task_marker)}`}>
                        {perm.task_marker}
                      </span>
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending || selectedPermCodes.length === 0}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
          >
            <span>{isPending ? "Menyimpan..." : "Simpan Peran Kustom"}</span>
          </button>
        </form>
      ) : null}

      {/* Role List + Permission Inspector */}
      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        <div className="space-y-2 rounded-2xl border border-line bg-surface p-3">
          {loading ? (
            <p className="p-2 text-xs text-muted">Memuat peran...</p>
          ) : (
            data?.roles.map((role) => {
              const active = role.id === selectedRoleId;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedRoleId(role.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                    active
                      ? "border-accent/60 bg-accent-soft text-ink"
                      : "border-transparent bg-bg/50 text-muted hover:border-line hover:text-ink"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink">{role.name}</p>
                    <p className="truncate font-mono text-[10px] text-muted">
                      {role.code} · {role.member_count ?? 0} anggota
                    </p>
                  </div>
                  {role.is_built_in ? (
                    <Lock className="size-3.5 shrink-0 text-muted" aria-hidden />
                  ) : (
                    <span className="rounded bg-tint-lavender px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--tint-ink-lavender)]">
                      Custom
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5">
          {selectedRole ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-semibold text-ink">{selectedRole.name}</h2>
                    {selectedRole.is_built_in ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-line bg-bg px-2.5 py-0.5 font-mono text-[10px] text-muted">
                        <Lock className="size-3" aria-hidden />
                        Built-in (Imutabel)
                      </span>
                    ) : (
                      <span className="rounded-full bg-tint-lavender px-2.5 py-0.5 font-mono text-[10px] text-[var(--tint-ink-lavender)]">
                        Custom · Base: {selectedRole.base_built_in_code}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-muted">
                    Code: {selectedRole.code} · {selectedRole.permissions?.length ?? 0} izin aktif
                  </p>
                </div>

                {!selectedRole.is_built_in ? (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleDeleteCustomRole(selectedRole)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-danger-border bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger-ink"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    <span>Hapus Peran</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                    <Shield className="size-3.5 text-accent" aria-hidden />
                    Terkunci untuk menjaga integritas SoD
                  </span>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {(selectedRole.is_built_in ? selectedRole.permissions ?? [] : branchAssignablePermissions).map((perm) => {
                  const activeCodes = (selectedRole.permissions ?? []).map((p) => p.code);
                  const checked = activeCodes.includes(perm.code);

                  return (
                    <div
                      key={perm.code}
                      className="flex items-start justify-between gap-2 rounded-xl border border-line bg-bg/60 p-3 text-xs"
                    >
                      <div className="flex items-start gap-2">
                        {!selectedRole.is_built_in ? (
                          <input
                            type="checkbox"
                            disabled={isPending}
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? activeCodes.filter((c) => c !== perm.code)
                                : [...activeCodes, perm.code];
                              if (next.length > 0) {
                                handleSaveCustomRolePermissions(selectedRole, next);
                              }
                            }}
                            className="mt-0.5"
                          />
                        ) : null}
                        <div>
                          <p className="font-medium text-ink">{perm.label}</p>
                          <p className="mt-0.5 font-mono text-[10px] text-muted">
                            {perm.module} · {perm.code}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${markerPillClass(perm.task_marker)}`}
                      >
                        {perm.task_marker}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted">Pilih peran di sebelah kiri untuk melihat detail izin &amp; penanda tugas SoD.</p>
          )}
        </div>
      </div>
    </div>
  );
}
