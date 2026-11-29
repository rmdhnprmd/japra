import type { PlanIntent } from "@/lib/auth/types";
import { isValidEmailAddress, normalizeEmailAddress } from "../emailValidation";

const PLAN_INTENT_SET: ReadonlySet<PlanIntent> = new Set([
  "trial",
  "basic",
  "business",
  "enterprise",
  "custom",
]);

export function parsePlanIntent(raw: string | null): PlanIntent {
  const normalized = (raw ?? "").trim().toLowerCase() as PlanIntent;
  return PLAN_INTENT_SET.has(normalized) ? normalized : "trial";
}

/**
 * Normalizes an Indonesian WhatsApp/phone input entered after the +62 prefix
 * into an E.164 string (e.g. "0812-3456-7890" -> "+6281234567890").
 */
export function normalizeIndonesianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) {
    return `+${digits}`;
  }
  if (digits.startsWith("0")) {
    return `+62${digits.slice(1)}`;
  }
  return `+62${digits}`;
}

export function isValidIndonesianPhone(raw: string): boolean {
  const normalized = normalizeIndonesianPhone(raw);
  const localDigits = normalized.replace(/^\+62/, "");
  return localDigits.length >= 8 && localDigits.length <= 13;
}

export type SignupValidationResult =
  | {
      ok: true;
      trimmedName: string;
      trimmedEmail: string;
      normalizedPhone: string;
      turnstileToken: string;
    }
  | {
      ok: false;
      field: "validation" | "consent" | "password";
      message: string;
    };

/** Pure validation of signup fields, phone format, password strength, Turnstile, and UU PDP consent. */
export function validateSignupInput(input: {
  fullName: string;
  email: string;
  phoneInput: string;
  passwordValid: boolean;
  turnstileToken: string | null;
  uupdpAccepted: boolean;
}): SignupValidationResult {
  const trimmedName = input.fullName.trim();
  const trimmedEmail = normalizeEmailAddress(input.email);

  if (trimmedName.length < 2) {
    return {
      ok: false,
      field: "validation",
      message: "Enter your full name (at least 2 characters).",
    };
  }

  if (!isValidEmailAddress(trimmedEmail)) {
    return { ok: false, field: "validation", message: "Enter a valid work email." };
  }

  if (!isValidIndonesianPhone(input.phoneInput)) {
    return {
      ok: false,
      field: "validation",
      message: "Enter a valid WhatsApp or phone number (e.g., 812-3456-7890).",
    };
  }

  if (!input.passwordValid) {
    return {
      ok: false,
      field: "password",
      message: "Use at least 10 characters with uppercase, lowercase, a number, and a symbol.",
    };
  }

  if (!input.turnstileToken) {
    return {
      ok: false,
      field: "validation",
      message: "Wait for the security check to finish.",
    };
  }

  if (!input.uupdpAccepted) {
    return {
      ok: false,
      field: "consent",
      message: "Accept the Terms of Service and Privacy Policy to continue.",
    };
  }

  return {
    ok: true,
    trimmedName,
    trimmedEmail,
    normalizedPhone: normalizeIndonesianPhone(input.phoneInput),
    turnstileToken: input.turnstileToken,
  };
}
