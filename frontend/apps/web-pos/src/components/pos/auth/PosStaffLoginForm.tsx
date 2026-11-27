"use client";

import { PosButton, PosInput, PosSelect } from "@/components/pos/ui";
import { UserCheck } from "lucide-react";
import { useState, type FormEvent } from "react";

interface PosStaffLoginFormProps {
  busy: boolean;
  disabled?: boolean;
  onSubmit: (payload: {
    tenant_slug: string;
    staff_id: string;
    credential_mode: "pos_pin" | "password";
    credential: string;
  }) => Promise<void>;
}

export function PosStaffLoginForm({ busy, disabled = false, onSubmit }: PosStaffLoginFormProps) {
  const [tenantSlug, setTenantSlug] = useState("");
  const [staffId, setStaffId] = useState("");
  const [credMode, setCredMode] = useState<"pos_pin" | "password">("pos_pin");
  const [credential, setCredential] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSubmit({
      tenant_slug: tenantSlug.trim(),
      staff_id: staffId.trim(),
      credential_mode: credMode,
      credential: credential.trim(),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <PosInput
        label="Slug Workspace"
        required
        autoComplete="organization"
        placeholder="kopinusantara"
        value={tenantSlug}
        onChange={(e) => setTenantSlug(e.target.value)}
      />

      <PosInput
        label="Staff ID Kasir"
        required
        mono
        autoComplete="username"
        placeholder="KSR-01"
        value={staffId}
        onChange={(e) => setStaffId(e.target.value)}
      />

      <PosSelect
        label="Metode Kredensial"
        value={credMode}
        onChange={(e) => {
          setCredMode(e.target.value as "pos_pin" | "password");
          setCredential("");
        }}
      >
        <option value="pos_pin">PIN POS (6 digit)</option>
        <option value="password">Kata Sandi Akun</option>
      </PosSelect>

      <PosInput
        label={credMode === "pos_pin" ? "PIN POS (6 digit)" : "Kata Sandi"}
        required
        type="password"
        numericOnly={credMode === "pos_pin"}
        maxLength={credMode === "pos_pin" ? 6 : undefined}
        mono
        autoComplete="current-password"
        placeholder={credMode === "pos_pin" ? "••••••" : "Masukkan kata sandi"}
        value={credential}
        onChange={(e) => setCredential(e.target.value)}
      />

      <PosButton
        type="submit"
        variant="primary"
        size="lg"
        loading={busy}
        disabled={disabled}
        leftIcon={<UserCheck className="size-4" aria-hidden />}
        className="w-full"
      >
        Masuk sebagai Kasir
      </PosButton>
    </form>
  );
}
