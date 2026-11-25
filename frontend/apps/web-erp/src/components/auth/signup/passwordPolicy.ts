import type { PlanIntent } from "@/lib/auth/types";

export interface PasswordPolicyEvaluation {
  minLength: boolean;
  hasUpperAndLower: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  isValid: boolean;
  label: "Empty" | "Weak" | "Fair" | "Good" | "Strong";
  missingHint: string | null;
}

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

export function formatPlanIntentLabel(plan: PlanIntent): string {
  switch (plan) {
    case "basic":
      return "Basic Plan Intent";
    case "business":
      return "Business Plan Intent";
    case "enterprise":
      return "Enterprise Intent";
    case "custom":
      return "Custom Plan Intent";
    default:
      return "Trial 14d";
  }
}

export function evaluatePasswordPolicy(password: string): PasswordPolicyEvaluation {
  const minLength = password.length >= 10;
  const hasUpperAndLower = /[A-Z]/.test(password) && /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  const checks = [minLength, hasUpperAndLower, hasNumber, hasSymbol];
  const score = checks.filter(Boolean).length as 0 | 1 | 2 | 3 | 4;
  const isValid = score === 4;

  let label: PasswordPolicyEvaluation["label"] = "Empty";
  if (password.length > 0) {
    if (score <= 1) label = "Weak";
    else if (score === 2) label = "Fair";
    else if (score === 3) label = "Good";
    else label = "Strong";
  }

  let missingHint: string | null = null;
  if (password.length > 0 && !isValid) {
    if (!minLength) missingHint = `${password.length} / 10 chars`;
    else if (!hasUpperAndLower) missingHint = "Missing upper & lowercase";
    else if (!hasNumber) missingHint = "Missing number";
    else if (!hasSymbol) missingHint = "Missing symbol";
  }

  return {
    minLength,
    hasUpperAndLower,
    hasNumber,
    hasSymbol,
    score,
    isValid,
    label,
    missingHint,
  };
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

