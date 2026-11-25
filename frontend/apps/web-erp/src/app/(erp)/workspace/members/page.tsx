"use client";

import type {
  BranchSummaryDto,
  DeputyAssignmentListItemDto,
  MemberCredentialSlipDto,
  MemberSummaryDto,
  MoveMemberPreviewDto,
  RoleEvaluationResultDto,
  RoleSummaryDto,
  StructuredBlockPayload,
} from "@japra/api-contract";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Printer,
  ShieldAlert,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { StructuredBlockBanner } from "@/components/erp/StructuredBlockBanner";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import {
  createDeputyAssignment,
  createMember,
  deactivateMember,
  evaluateMemberRoles,
  executeMoveMember,
  extractApiErrorMessage,
  fetchDeputies,
  fetchMembers,
  fetchMoveMemberPreview,
  fetchRolesAndPermissions,
  isStructuredBlockPayload,
  revokeDeputyAssignment,
} from "@/lib/workspace/workspaceClient";

export default function MembersAndDeputiesPage() {
  const { context, refreshContext } = useWorkspaceContext();
  const [activeTab, setActiveTab] = useState<"members" | "deputies">("members");
  const [members, setMembers] = useState<MemberSummaryDto[]>([]);
  const [roles, setRoles] = useState<RoleSummaryDto[]>([]);
  const [deputies, setDeputies] = useState<DeputyAssignmentListItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [blockPayload, setBlockPayload] = useState<StructuredBlockPayload | null>(null);

  // 5-Step Add Member form state
  const [showInvite, setShowInvite] = useState(false);
  const [fullName, setFullName] = useState("");
  const [branchId, setBranchId] = useState("");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [hasExportPerm, setHasExportPerm] = useState(false);
  const [evaluation, setEvaluation] = useState<RoleEvaluationResultDto | null>(null);
  const [credentialMethod, setCredentialMethod] = useState<"EMAIL" | "DIRECT_STAFF_ID">("EMAIL");
  const [email, setEmail] = useState("");
  const [staffId, setStaffId] = useState("");
  const [password, setPassword] = useState("");
  const [posPin, setPosPin] = useState("");
  const [credentialSlip, setCredentialSlip] = useState<MemberCredentialSlipDto | null>(null);

  // Move User modal state
  const [movePreview, setMovePreview] = useState<MoveMemberPreviewDto | null>(null);
  const [moveDestBranchId, setMoveDestBranchId] = useState("");
  const [movePin, setMovePin] = useState("");

  // Deputy assignment form state
  const [deputyUserId, setDeputyUserId] = useState("");
  const [deputyStartsAt, setDeputyStartsAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [deputyEndsAt, setDeputyEndsAt] = useState(() =>
    new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 16),
  );
  const [grantPayrollFinal, setGrantPayrollFinal] = useState(false);
  const [grantBankSettlement, setGrantBankSettlement] = useState(false);
  const [deputyPin, setDeputyPin] = useState("");

  const allActiveBranches: Array<BranchSummaryDto & { unitName: string }> = useMemo(() => {
    if (!context) return [];
    return context.organization.business_units.flatMap((u) =>
      u.branches.map((b) => ({ ...b, unitName: u.name })),
    );
  }, [context]);

  const loadAll = useCallback(async () => {
    const [mRes, rRes, dRes] = await Promise.all([fetchMembers(), fetchRolesAndPermissions(), fetchDeputies()]);
    if (mRes.ok) setMembers(mRes.data.members);
    if (rRes.ok) setRoles(rRes.data.roles);
    if (dRes.ok) setDeputies(dRes.data.deputies);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [mRes, rRes, dRes] = await Promise.all([fetchMembers(), fetchRolesAndPermissions(), fetchDeputies()]);
      if (!active) return;
      if (mRes.ok) setMembers(mRes.data.members);
      if (rRes.ok) setRoles(rRes.data.roles);
      if (dRes.ok) setDeputies(dRes.data.deputies);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const effectiveBranchId = branchId || allActiveBranches[0]?.id || "";
  const activeEvaluation = selectedRoleIds.length === 0 ? null : evaluation;

  useEffect(() => {
    if (selectedRoleIds.length === 0) {
      return;
    }
    let active = true;
    void (async () => {
      const res = await evaluateMemberRoles({ role_ids: selectedRoleIds });
      if (active && res.ok) {
        setEvaluation(res.data);
        if (!res.data.direct_staff_id_eligible && credentialMethod === "DIRECT_STAFF_ID") {
          setCredentialMethod("EMAIL");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedRoleIds, credentialMethod]);

  function toggleRoleSelection(roleId: string) {
    setSelectedRoleIds((prev) => (prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]));
  }

  function handleCreateMember(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setErrorMessage(null);
    setBlockPayload(null);

    startTransition(async () => {
      const res = await createMember({
        full_name: fullName,
        branch_id: effectiveBranchId || null,
        role_ids: selectedRoleIds,
        has_export_permission: hasExportPerm,
        credential_method: credentialMethod,
        email: credentialMethod === "EMAIL" ? email : undefined,
        staff_id: credentialMethod === "DIRECT_STAFF_ID" ? staffId : undefined,
        password,
        pos_pin: posPin || undefined,
      });

      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal mendaftarkan anggota baru."));
        return;
      }

      if (res.data.credential_slip) {
        setCredentialSlip(res.data.credential_slip);
      }

      setFullName("");
      setEmail("");
      setStaffId("");
      setPassword("");
      setPosPin("");
      setSelectedRoleIds([]);
      setShowInvite(false);
      setNotice("Anggota tim berhasil didaftarkan dan dicatat di audit log.");
      await loadAll();
    });
  }

  function openMoveModal(member: MemberSummaryDto) {
    setNotice(null);
    setErrorMessage(null);
    setBlockPayload(null);
    setMovePin("");
    const otherBranch = allActiveBranches.find((b) => b.id !== member.branch?.id);
    setMoveDestBranchId(otherBranch?.id ?? "");

    startTransition(async () => {
      const res = await fetchMoveMemberPreview(member.id);
      if (res.ok) {
        setMovePreview(res.data);
      } else {
        setErrorMessage(extractApiErrorMessage(res.data, "Gagal memuat pratinjau mutasi cabang."));
      }
    });
  }

  function handleExecuteMove(e: React.FormEvent) {
    e.preventDefault();
    if (!movePreview) return;
    setErrorMessage(null);
    setBlockPayload(null);

    startTransition(async () => {
      const res = await executeMoveMember(movePreview.member.id, {
        destination_branch_id: moveDestBranchId,
        online_pin: movePin,
      });

      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Mutasi cabang ditolak."));
        return;
      }

      setMovePreview(null);
      setNotice("Anggota berhasil dipindahkan; sesi lama dicabut dan context_version dinaikkan.");
      await loadAll();
    });
  }

  function handleDeactivateMember(member: MemberSummaryDto) {
    setNotice(null);
    setErrorMessage(null);
    setBlockPayload(null);
    startTransition(async () => {
      const res = await deactivateMember(member.id);
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal menonaktifkan anggota."));
        return;
      }
      setNotice(`Akun ${member.full_name} dinonaktifkan dan sesi dicabut.`);
      await loadAll();
    });
  }

  function handleCreateDeputy(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setErrorMessage(null);
    setBlockPayload(null);
    startTransition(async () => {
      const res = await createDeputyAssignment({
        deputy_user_id: deputyUserId,
        starts_at: new Date(deputyStartsAt).toISOString(),
        ends_at: new Date(deputyEndsAt).toISOString(),
        grant_payroll_final: grantPayrollFinal,
        grant_bank_settlement: grantBankSettlement,
        online_pin: deputyPin,
      });
      if (!res.ok) {
        if (isStructuredBlockPayload(res.data)) setBlockPayload(res.data);
        else setErrorMessage(extractApiErrorMessage(res.data, "Gagal menunjuk Deputy Approver."));
        return;
      }
      setDeputyPin("");
      setNotice("Deputy Approver berhasil ditunjuk.");
      await Promise.all([loadAll(), refreshContext()]);
    });
  }

  function handleRevokeDeputy(deputyId: string) {
    setNotice(null);
    setErrorMessage(null);
    startTransition(async () => {
      const res = await revokeDeputyAssignment(deputyId);
      if (!res.ok) {
        setErrorMessage(extractApiErrorMessage(res.data, "Gagal mencabut delegasi Deputy."));
        return;
      }
      setNotice("Delegasi Deputy Approver dicabut.");
      await Promise.all([loadAll(), refreshContext()]);
    });
  }

  const eligibleDeputies = members.filter(
    (m) =>
      m.status === "ACTIVE" &&
      !m.roles.some((r) => r.code === "TENANT_ADMIN" || r.code === "CO_ADMIN") &&
      !(m.roles.length === 1 && m.roles[0].code === "CASHIER"),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-accent">Workspace · Team &amp; Delegation</p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-ink">Members &amp; Deputy Approver</h1>
          <p className="mt-1 text-xs text-muted">
            Penugasan cabang tunggal (1 Akun = 1 Cabang), deteksi bentrokan SoD, Direct Staff ID UMKM, mutasi cabang,
            dan delegasi Deputy sementara.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowInvite((prev) => !prev)}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)]"
        >
          <UserPlus className="size-3.5" aria-hidden />
          <span>{showInvite ? "Tutup Form" : "Undang / Tambah Anggota"}</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-2 border-b border-line pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("members")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === "members" ? "bg-accent-soft text-ink" : "text-muted hover:text-ink"
          }`}
        >
          Team Members ({members.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("deputies")}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === "deputies" ? "bg-accent-soft text-ink" : "text-muted hover:text-ink"
          }`}
        >
          Deputy Approver ({deputies.filter((d) => d.is_currently_active).length} aktif)
        </button>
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

      {/* One-time Printable Credential Slip (PRD 14 §3 Step 4) */}
      {credentialSlip ? (
        <div className="space-y-3 rounded-2xl border border-positive/40 bg-tint-mint/50 p-5 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
              <Printer className="size-4 text-positive" aria-hidden />
              <span>Credential Slip (Ditampilkan Sekali — Cetak / Simpan Sekarang)</span>
            </h2>
            <button type="button" onClick={() => setCredentialSlip(null)} className="text-muted hover:text-ink">
              Tutup
            </button>
          </div>
          <dl className="grid gap-2 rounded-xl border border-line bg-bg/80 p-3.5 font-mono text-[11.5px] sm:grid-cols-2">
            <div>
              <dt className="text-muted">Workspace Slug</dt>
              <dd className="font-semibold text-ink">{credentialSlip.tenant_slug}</dd>
            </div>
            <div>
              <dt className="text-muted">Cabang</dt>
              <dd className="text-ink">{credentialSlip.branch_name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted">Staff ID / Username</dt>
              <dd className="font-semibold text-accent">{credentialSlip.staff_id}</dd>
            </div>
            <div>
              <dt className="text-muted">Password Awal</dt>
              <dd className="font-semibold text-ink">{credentialSlip.initial_password}</dd>
            </div>
            {credentialSlip.initial_pos_pin ? (
              <div>
                <dt className="text-muted">POS PIN 6-Digit</dt>
                <dd className="font-semibold text-positive">{credentialSlip.initial_pos_pin}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}

      {/* 5-Step Add Member Panel */}
      {showInvite ? (
        <form onSubmit={handleCreateMember} className="space-y-4 rounded-2xl border border-accent/50 bg-surface p-5">
          <h2 className="font-display text-base font-semibold text-ink">
            Pendaftaran Anggota 5 Langkah (PRD 14 §3)
          </h2>

          {/* Step 1 */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">1. Nama Lengkap</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Budi Santoso"
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted">
                1. Penugasan Cabang (1 Akun = 1 Cabang)
              </label>
              <select
                value={effectiveBranchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              >
                {allActiveBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.unitName} &gt; {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Step 2: Role selection */}
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-muted">2. Pilih Peran (Bawaan / Kustom)</p>
            <div className="flex flex-wrap gap-2">
              {roles
                .filter((r) => r.code !== "TENANT_ADMIN")
                .map((role) => {
                  const active = selectedRoleIds.includes(role.id);
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => toggleRoleSelection(role.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        active
                          ? "border-accent bg-accent-soft text-ink"
                          : "border-line bg-bg text-muted hover:border-line-strong hover:text-ink"
                      }`}
                    >
                      {role.name}
                    </button>
                  );
                })}
            </div>
            <label className="mt-2.5 inline-flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={hasExportPerm}
                onChange={(e) => setHasExportPerm(e.target.checked)}
              />
              <span>Grant Export Permission (CSV/PDF laporan cabang)</span>
            </label>
          </div>

          {/* Step 3: Live SoD evaluation */}
          {activeEvaluation ? (
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                activeEvaluation.status === "BLOCKED"
                  ? "border-danger-border bg-danger-soft text-danger-ink"
                  : activeEvaluation.status === "WARNING"
                    ? "border-warning/40 bg-tint-peach text-[var(--tint-ink-peach)]"
                    : "border-positive/35 bg-tint-mint text-[var(--tint-ink-mint)]"
              }`}
            >
              <p className="flex items-center gap-1.5 font-semibold">
                {activeEvaluation.status === "BLOCKED" ? (
                  <ShieldAlert className="size-4" aria-hidden />
                ) : activeEvaluation.status === "WARNING" ? (
                  <AlertTriangle className="size-4" aria-hidden />
                ) : (
                  <CheckCircle2 className="size-4" aria-hidden />
                )}
                <span>3. Evaluasi SoD ({activeEvaluation.sod_profile}): {activeEvaluation.status}</span>
              </p>
              {activeEvaluation.conflicts.length > 0 ? (
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {activeEvaluation.conflicts.map((c, i) => (
                    <li key={i}>{c.message}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1">Kombinasi peran aman tanpa bentrokan maker-checker.</p>
              )}
            </div>
          ) : null}

          {/* Step 4: Credential method */}
          <div className="space-y-3 rounded-xl border border-line bg-bg/50 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[11px] font-medium text-muted">4. Metode Kredensial:</span>
              <label className="inline-flex items-center gap-1.5 text-xs text-ink">
                <input
                  type="radio"
                  name="cred_method"
                  checked={credentialMethod === "EMAIL"}
                  onChange={() => setCredentialMethod("EMAIL")}
                />
                <span>Work Email</span>
              </label>
              <label
                className={`inline-flex items-center gap-1.5 text-xs ${
                  activeEvaluation?.direct_staff_id_eligible ? "text-ink" : "opacity-45"
                }`}
              >
                <input
                  type="radio"
                  name="cred_method"
                  disabled={!activeEvaluation?.direct_staff_id_eligible}
                  checked={credentialMethod === "DIRECT_STAFF_ID"}
                  onChange={() => setCredentialMethod("DIRECT_STAFF_ID")}
                />
                <span>Direct Staff ID (Khusus Kasir &amp; Staf Gudang)</span>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {credentialMethod === "EMAIL" ? (
                <div>
                  <label className="mb-1 block text-[11px] text-muted">Work Email (Unik Global)</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staf@perusahaan.co.id"
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-[11px] text-muted">Staff ID (Unik per Tenant)</label>
                  <input
                    type="text"
                    required
                    value={staffId}
                    onChange={(e) => setStaffId(e.target.value)}
                    placeholder="KSR-01"
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-[11px] text-muted">Password Awal (min 8 alfanumerik)</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Staff1234"
                  className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                />
              </div>
              {activeEvaluation?.requires_pos_pin ? (
                <div>
                  <label className="mb-1 block text-[11px] text-muted">POS PIN 6-Digit</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={posPin}
                    onChange={(e) => setPosPin(e.target.value.replace(/\D/g, ""))}
                    placeholder="482910"
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
                  />
                </div>
              ) : null}
            </div>
          </div>

          <button
            type="submit"
            disabled={isPending || selectedRoleIds.length === 0 || Boolean(activeEvaluation?.has_blocking_conflict)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-5 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
          >
            <span>{isPending ? "Menyimpan..." : "5. Save & Invite Member"}</span>
          </button>
        </form>
      ) : null}

      {/* Move User Pre-Check Guard Modal */}
      {movePreview ? (
        <form onSubmit={handleExecuteMove} className="space-y-4 rounded-2xl border border-accent/60 bg-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-ink">
              Mutasi Cabang: {movePreview.member.full_name}
            </h2>
            <button type="button" onClick={() => setMovePreview(null)} className="text-xs text-muted hover:text-ink">
              Batal
            </button>
          </div>

          {!movePreview.can_move ? (
            <div className="space-y-2 rounded-xl border border-danger-border bg-danger-soft p-4 text-xs text-danger-ink">
              <p className="font-semibold">Pre-Check Guard Memblokir Mutasi:</p>
              {movePreview.blockers.map((b, i) => (
                <p key={i}>
                  <span className="font-mono font-semibold">{b.code}</span> — {b.message}
                </p>
              ))}
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-line bg-bg/60 p-3.5 text-xs text-muted">
                <p>
                  Cabang asal: <strong className="text-ink">{movePreview.member.origin_branch_name ?? "HQ"}</strong>
                </p>
                <p className="mt-1">
                  Pengalihan draf/antrean tertunda ({movePreview.reassignment_preview.pending_submissions_count} item) →{" "}
                  <span className="font-mono text-ink">{movePreview.reassignment_preview.reassigned_to}</span>. Sesi
                  pengguna lama akan dicabut otomatis (`context_version++`).
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-muted">Cabang Tujuan</label>
                  <select
                    required
                    value={moveDestBranchId}
                    onChange={(e) => setMoveDestBranchId(e.target.value)}
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                  >
                    <option value="">Pilih cabang tujuan...</option>
                    {allActiveBranches
                      .filter((b) => b.id !== movePreview.member.origin_branch_id)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.unitName} &gt; {b.name} ({b.code})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-muted">Konfirmasi PIN Online Tenant Admin</label>
                  <input
                    type="password"
                    required
                    inputMode="numeric"
                    maxLength={8}
                    value={movePin}
                    onChange={(e) => setMovePin(e.target.value.replace(/\D/g, ""))}
                    placeholder="PIN 6-digit"
                    className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={isPending || !moveDestBranchId || movePin.length < 6}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
              >
                <ArrowRightLeft className="size-3.5" aria-hidden />
                <span>Eksekusi Mutasi Cabang</span>
              </button>
            </>
          )}
        </form>
      ) : null}

      {activeTab === "members" ? (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-bg/60 font-mono text-[10.5px] uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Anggota</th>
                <th className="px-4 py-3">Cabang</th>
                <th className="px-4 py-3">Peran &amp; SoD</th>
                <th className="px-4 py-3">Guard Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted">
                    Memuat daftar anggota...
                  </td>
                </tr>
              ) : (
                members.map((m) => {
                  const isTa = m.roles.some((r) => r.code === "TENANT_ADMIN" || r.code === "CO_ADMIN");
                  const hasClaim = Number(m.open_shortage_claim_balance) > 0;
                  return (
                    <tr key={m.id} className="hover:bg-surface-2/40">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{m.full_name}</p>
                        <p className="font-mono text-[10.5px] text-muted">
                          {m.email ?? `Staff ID: ${m.staff_id ?? m.username}`}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {m.branch ? (
                          <div>
                            <p className="font-medium text-ink">{m.branch.name}</p>
                            <p className="font-mono text-[10px] text-muted">{m.branch.code}</p>
                          </div>
                        ) : (
                          <span className="font-mono text-[10.5px] text-muted">All Branches (HQ)</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {m.roles.map((r) => (
                            <span
                              key={r.id}
                              className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-[10px] text-ink"
                            >
                              {r.name}
                            </span>
                          ))}
                          {m.has_export_permission ? (
                            <span className="rounded bg-tint-sky px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--tint-ink-sky)]">
                              Export
                            </span>
                          ) : null}
                          {m.active_deputy ? (
                            <span className="rounded bg-tint-lavender px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--tint-ink-lavender)]">
                              Deputy
                            </span>
                          ) : null}
                        </div>
                        {m.sod_evaluation.status !== "CLEAN" ? (
                          <p className="mt-1 font-mono text-[10px] text-warning">
                            SoD {m.sod_evaluation.status} ({m.sod_evaluation.conflicts.length})
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-[10.5px]">
                        <span
                          className={`rounded-full px-2 py-0.5 ${
                            m.status === "ACTIVE"
                              ? "bg-tint-mint text-[var(--tint-ink-mint)]"
                              : "bg-bg text-muted"
                          }`}
                        >
                          {m.status}
                        </span>
                        {m.has_open_pos_shift ? (
                          <p className="mt-1 text-warning">POS Shift Open</p>
                        ) : null}
                        {hasClaim ? (
                          <p className="mt-1 text-danger">Shortage Claim: Rp {Number(m.open_shortage_claim_balance).toLocaleString("id-ID")}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!isTa && m.status === "ACTIVE" ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => openMoveModal(m)}
                              className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-[11px] font-medium text-ink hover:border-line-strong"
                            >
                              <ArrowRightLeft className="size-3" aria-hidden />
                              <span>Move</span>
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDeactivateMember(m)}
                              className="inline-flex items-center gap-1 rounded-lg border border-danger-border bg-danger-soft px-2.5 py-1.5 text-[11px] font-medium text-danger-ink"
                            >
                              <UserMinus className="size-3" aria-hidden />
                              <span>Nonaktifkan</span>
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono text-[10px] text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={handleCreateDeputy} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
              <Users className="size-4 text-accent" aria-hidden />
              <span>Tunjuk Deputy Approver Sementara (PRD 16 §2.3)</span>
            </h2>
            <div>
              <label className="mb-1 block text-[11px] text-muted">Pilih Pejabat Cabang</label>
              <select
                required
                value={deputyUserId}
                onChange={(e) => setDeputyUserId(e.target.value)}
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
              >
                <option value="">Pilih anggota...</option>
                {eligibleDeputies.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} — {m.branch?.name ?? "Cabang"} ({m.roles.map((r) => r.name).join(", ")})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-muted">Mulai</label>
                <input
                  type="datetime-local"
                  required
                  value={deputyStartsAt}
                  onChange={(e) => setDeputyStartsAt(e.target.value)}
                  className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-muted">Selesai</label>
                <input
                  type="datetime-local"
                  required
                  value={deputyEndsAt}
                  onChange={(e) => setDeputyEndsAt(e.target.value)}
                  className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
                />
              </div>
            </div>
            <div className="space-y-2 rounded-xl border border-line bg-bg/60 p-3 text-xs">
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={grantPayrollFinal}
                  onChange={(e) => setGrantPayrollFinal(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-ink">Grant access to Payroll Final Approval</strong> (terkunci bawaan; gaji
                  Deputy &amp; eksekutif tetap tersembunyi).
                </span>
              </label>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={grantBankSettlement}
                  onChange={(e) => setGrantBankSettlement(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="text-ink">Grant Bank Settlement &amp; Payroll Disbursement Authority</strong>.
                </span>
              </label>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-muted">Konfirmasi PIN Online TA</label>
              <input
                type="password"
                required
                inputMode="numeric"
                maxLength={8}
                value={deputyPin}
                onChange={(e) => setDeputyPin(e.target.value.replace(/\D/g, ""))}
                placeholder="PIN 6-digit"
                className="w-full rounded-lg border border-line-strong bg-bg px-3 py-2 font-mono text-xs text-ink"
              />
            </div>
            <button
              type="submit"
              disabled={isPending || !deputyUserId || deputyPin.length < 6}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-semibold text-[var(--cta-ink)] disabled:opacity-50"
            >
              <span>Tetapkan Deputy Approver</span>
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-display text-sm font-semibold text-ink">Riwayat &amp; Delegasi Aktif</h2>
            {deputies.length === 0 ? (
              <p className="text-xs text-muted">Belum ada penunjukan Deputy Approver.</p>
            ) : (
              deputies.map((d) => (
                <div key={d.id} className="flex items-start justify-between gap-3 rounded-xl border border-line bg-bg/60 p-3.5 text-xs">
                  <div>
                    <p className="font-semibold text-ink">{d.deputy?.full_name ?? "Anggota"}</p>
                    <p className="font-mono text-[10.5px] text-muted">
                      Status: {d.status} · Payroll Final: {d.grant_payroll_final ? "Ya" : "Terkunci"} · Bank:{" "}
                      {d.grant_bank_settlement ? "Ya" : "Terkunci"}
                    </p>
                  </div>
                  {d.status === "ACTIVE" || d.status === "SCHEDULED" ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRevokeDeputy(d.id)}
                      className="rounded-lg border border-danger-border bg-danger-soft px-2.5 py-1 text-[11px] font-medium text-danger-ink"
                    >
                      Cabut
                    </button>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
