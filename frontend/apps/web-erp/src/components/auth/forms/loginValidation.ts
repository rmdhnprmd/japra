import { IS_MOCK_AUTH } from "@/lib/auth/authMode";
import type { EmailSignInInput, StaffCredentialMode, StaffSignInInput } from "@/lib/auth/types";
import { isValidEmailAddress, normalizeEmailAddress } from "../emailValidation";

export const DEMO_SIGNIN_DEFAULTS = {
  email: IS_MOCK_AUTH ? "budi@kopinusantara.co.id" : "",
  tenantSlug: IS_MOCK_AUTH ? "kopi-nusantara" : "",
  staffId: IS_MOCK_AUTH ? "KASIR-01" : "",
} as const;

export type ValidationResult<T> = { ok: true; payload: T } | { ok: false; error: string };

/** Validates work email + password sign-in inputs and builds the normalized payload. */
export function validateEmailSignIn(args: {
  email: string;
  password: string;
  rememberDevice: boolean;
}): ValidationResult<EmailSignInInput> {
  const trimmedEmail = normalizeEmailAddress(args.email);
  if (!isValidEmailAddress(trimmedEmail)) {
    return { ok: false, error: "Enter a valid work email address." };
  }
  if (args.password.length < 8) {
    return {
      ok: false,
      error: "Password must be at least 8 characters (10+ for Tenant Admins).",
    };
  }
  return {
    ok: true,
    payload: {
      email: trimmedEmail,
      password: args.password,
      rememberDevice: args.rememberDevice,
    },
  };
}

/** Validates branch staff sign-in inputs (slug, staff ID, and PIN or password). */
export function validateStaffSignIn(args: {
  tenantSlug: string;
  staffId: string;
  credentialMode: StaffCredentialMode;
  pin: string;
  password: string;
}): ValidationResult<StaffSignInInput> {
  const cleanSlug = args.tenantSlug.trim();
  const cleanStaff = args.staffId.trim();

  if (!cleanSlug) {
    return { ok: false, error: "Workspace Code / Tenant Slug is required." };
  }
  if (!cleanStaff) {
    return { ok: false, error: "Username / Staff ID is required." };
  }

  const credential = args.credentialMode === "pos_pin" ? args.pin : args.password;
  if (args.credentialMode === "pos_pin" && credential.length !== 6) {
    return { ok: false, error: "Enter your 6-digit POS PIN." };
  }
  if (args.credentialMode === "password" && credential.length < 8) {
    return {
      ok: false,
      error: "Password must be at least 8 alphanumeric characters.",
    };
  }

  return {
    ok: true,
    payload: {
      tenantSlug: cleanSlug,
      staffId: cleanStaff,
      credentialMode: args.credentialMode,
      credential,
    },
  };
}

/** Validates the work email entered for a password reset request. */
export function validateForgotPassword(email: string): ValidationResult<string> {
  const clean = normalizeEmailAddress(email);
  if (!isValidEmailAddress(clean)) {
    return {
      ok: false,
      error: "Enter the work email registered to your workspace.",
    };
  }
  return { ok: true, payload: clean };
}
