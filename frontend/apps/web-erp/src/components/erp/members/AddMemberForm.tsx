"use client";

import type {
  MemberCredentialSlipDto,
  RoleEvaluationResultDto,
  RoleSummaryDto,
} from "@japra/api-contract";
import { AlertTriangle, CheckCircle2, ShieldAlert } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { createMember, evaluateMemberRoles } from "@/lib/workspace/workspaceClient";
import type { ActiveBranchOption } from "./types";

interface AddMemberFormProps {
  branches: ActiveBranchOption[];
  roles: RoleSummaryDto[];
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCreated: (slip: MemberCredentialSlipDto | null) => Promise<void> | void;
}

export function AddMemberForm({
  branches,
  roles,
  onBeforeSubmit,
  onError,
  onCreated,
}: AddMemberFormProps) {
  const [isPending, startTransition] = useTransition();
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

  const effectiveBranchId = branchId || branches[0]?.id || "";
  const activeEvaluation = selectedRoleIds.length === 0 ? null : evaluation;

  useEffect(() => {
    if (selectedRoleIds.length === 0) return;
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
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onBeforeSubmit();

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
        onError(res.data, "Gagal mendaftarkan anggota baru.");
        return;
      }

      setFullName("");
      setEmail("");
      setStaffId("");
      setPassword("");
      setPosPin("");
      setSelectedRoleIds([]);
      await onCreated(res.data.credential_slip ?? null);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-accent/50 bg-surface p-5">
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
            {branches.map((b) => (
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
            <span>
              3. Evaluasi SoD ({activeEvaluation.sod_profile}): {activeEvaluation.status}
            </span>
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
  );
}
