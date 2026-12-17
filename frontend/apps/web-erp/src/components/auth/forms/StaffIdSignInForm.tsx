"use client";

import { useCallback, useState, type FormEvent } from "react";
import { Building2, User } from "lucide-react";
import { TurnstileWidget } from "@/components/shared/TurnstileWidget";
import type { StaffCredentialMode, StaffSignInInput } from "@/lib/auth/types";
import { useValidationError } from "../hooks/useValidationError";
import { AuthFormFooterNote, AuthFormHeader } from "../primitives/AuthFormHeader";
import { AuthTextField } from "../primitives/AuthTextField";
import { FormValidationError } from "../primitives/FormValidationError";
import { SubmitButton } from "../primitives/SubmitButton";
import { DEMO_SIGNIN_DEFAULTS, validateStaffSignIn } from "./loginValidation";
import { OfflinePosCallout } from "./staff/OfflinePosCallout";
import { StaffCredentialSection } from "./staff/StaffCredentialSection";

interface StaffIdSignInFormProps {
  isPending: boolean;
  onSubmitStaff: (input: StaffSignInInput) => void;
}

export function StaffIdSignInForm({ isPending, onSubmitStaff }: StaffIdSignInFormProps) {
  const [tenantSlug, setTenantSlug] = useState<string>(DEMO_SIGNIN_DEFAULTS.tenantSlug);
  const [staffId, setStaffId] = useState<string>(DEMO_SIGNIN_DEFAULTS.staffId);
  const [credentialMode, setCredentialMode] = useState<StaffCredentialMode>("pos_pin");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const { validationError, setValidationError, clearValidationError, bindClearError } =
    useValidationError();

  const handleTurnstileToken = useCallback(
    (token: string | null) => {
      setTurnstileToken(token);
      if (token) clearValidationError();
    },
    [clearValidationError],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = validateStaffSignIn({
      tenantSlug,
      staffId,
      credentialMode,
      pin,
      password,
    });
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    if (!turnstileToken) {
      setValidationError("Complete the browser security check before signing in.");
      return;
    }
    clearValidationError();
    onSubmitStaff({ ...result.payload, turnstileToken });
  };

  return (
    <div className="space-y-4">
      <AuthFormHeader
        title="Branch staff sign-in"
        description="Sign in with your workspace code and Staff ID — no personal email required."
      />

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <AuthTextField
          id="auth-tenant-slug"
          name="tenantSlug"
          label="Workspace Code / Tenant Slug"
          hint="e.g. kopi-nusantara"
          leftIcon={<Building2 className="size-4" aria-hidden />}
          autoComplete="organization"
          required
          disabled={isPending}
          value={tenantSlug}
          onChange={bindClearError(setTenantSlug)}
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
          onChange={bindClearError((next: string) => setStaffId(next.toUpperCase()))}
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
            clearValidationError();
          }}
          onChangePin={bindClearError(setPin)}
          onChangePassword={bindClearError(setPassword)}
        />

        <TurnstileWidget disabled={isPending} onTokenChange={handleTurnstileToken} />

        <FormValidationError message={validationError} />

        <OfflinePosCallout />

        <SubmitButton
          isPending={isPending}
          label="Sign In to Workspace"
          pendingLabel="Signing in..."
        />
      </form>

      <AuthFormFooterNote className="text-[12px]">
        Direct cashier register?{" "}
        <span className="font-mono text-ink">Open pos.japra.com/login</span>
      </AuthFormFooterNote>
    </div>
  );
}
