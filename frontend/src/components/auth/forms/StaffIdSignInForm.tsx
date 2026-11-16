"use client";

import { useState, type FormEvent } from "react";
import { Building2, User } from "lucide-react";
import type { StaffCredentialMode, StaffSignInInput } from "@/lib/auth/types";
import { AuthTextField } from "../primitives/AuthTextField";
import { SubmitButton } from "../primitives/SubmitButton";
import { OfflinePosCallout } from "./staff/OfflinePosCallout";
import { StaffCredentialSection } from "./staff/StaffCredentialSection";

interface StaffIdSignInFormProps {
  isPending: boolean;
  onSubmitStaff: (input: StaffSignInInput) => void;
}

export function StaffIdSignInForm({ isPending, onSubmitStaff }: StaffIdSignInFormProps) {
  const [tenantSlug, setTenantSlug] = useState("kopi-nusantara");
  const [staffId, setStaffId] = useState("KASIR-01");
  const [credentialMode, setCredentialMode] = useState<StaffCredentialMode>("pos_pin");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanSlug = tenantSlug.trim();
    const cleanStaff = staffId.trim();

    if (!cleanSlug) {
      setValidationError("Workspace Code / Tenant Slug is required.");
      return;
    }
    if (!cleanStaff) {
      setValidationError("Username / Staff ID is required.");
      return;
    }

    if (credentialMode === "pos_pin") {
      if (pin.length !== 6) {
        setValidationError("Enter your 6-digit POS PIN.");
        return;
      }
      setValidationError(null);
      onSubmitStaff({
        tenantSlug: cleanSlug,
        staffId: cleanStaff,
        credentialMode,
        credential: pin,
      });
      return;
    }

    if (password.length < 8) {
      setValidationError("Password must be at least 8 alphanumeric characters.");
      return;
    }

    setValidationError(null);
    onSubmitStaff({
      tenantSlug: cleanSlug,
      staffId: cleanStaff,
      credentialMode,
      credential: password,
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] text-ink">
          Branch staff sign-in
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
          Sign in with your workspace code and Staff ID — no personal email required.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <AuthTextField
          id="auth-tenant-slug"
          name="tenantSlug"
          label="Workspace Code / Tenant Slug"
          hint={<span className="font-mono text-[11px] text-muted">e.g. kopi-nusantara</span>}
          leftIcon={<Building2 className="size-4" aria-hidden />}
          autoComplete="organization"
          required
          disabled={isPending}
          value={tenantSlug}
          onChange={(next) => {
            setTenantSlug(next);
            if (validationError) setValidationError(null);
          }}
          placeholder="kopi-nusantara"
          inputClassName="text-[13px] font-medium"
        />

        <AuthTextField
          id="auth-staff-id"
          name="staffId"
          label="Username / Staff ID"
          hint={<span className="text-[11.5px] text-muted">Cashier or Warehouse</span>}
          leftIcon={<User className="size-4" aria-hidden />}
          autoComplete="username"
          required
          disabled={isPending}
          value={staffId}
          onChange={(next) => {
            setStaffId(next.toUpperCase());
            if (validationError) setValidationError(null);
          }}
          placeholder="KASIR-01"
          inputClassName="text-[13px] font-semibold"
        />

        <StaffCredentialSection
          credentialMode={credentialMode}
          pin={pin}
          password={password}
          disabled={isPending}
          onChangeMode={(mode) => {
            setCredentialMode(mode);
            setValidationError(null);
          }}
          onChangePin={(next) => {
            setPin(next);
            if (validationError) setValidationError(null);
          }}
          onChangePassword={(next) => {
            setPassword(next);
            if (validationError) setValidationError(null);
          }}
        />

        {validationError ? (
          <p role="alert" className="text-[12px] font-medium text-danger">
            {validationError}
          </p>
        ) : null}

        <OfflinePosCallout />

        <SubmitButton
          isPending={isPending}
          label="Sign In to Workspace"
          pendingLabel="Signing in..."
        />
      </form>

      <p className="text-center text-[12px] text-muted">
        Direct cashier register?{" "}
        <span className="font-mono text-ink">Open pos.japra.com/login</span>
      </p>
    </div>
  );
}
