import type { AuthOutcome, EmailSignInInput, SsoProvider, StaffSignInInput } from "../types";
import {
  createRoutingResult,
  DEFAULT_MFA_CHALLENGE,
  DEFAULT_MFA_SETUP_NUDGE,
  pause,
  PRESET_ERRORS,
} from "./presets";

export async function signInWithEmail(input: EmailSignInInput): Promise<AuthOutcome> {
  await pause();
  const normalized = input.email.trim().toLowerCase();

  if (normalized.includes("unprovisioned")) {
    return { status: "error", error: PRESET_ERRORS.ssoNotProvisioned };
  }

  if (normalized.includes("suspended")) {
    return {
      status: "authenticated",
      routing: createRoutingResult({
        destinationPath: "/workspace/billing",
        destinationLabel: "app.japra.com/workspace/billing",
        roleLabel: "Tenant Admin (Hard Suspended)",
        identifier: normalized,
        tenantName: "Kopi Nusantara",
        branchLabel: "Billing & Account Recovery Only",
        notes:
          "PRD 12 §2.3: Hard Suspended Tenant Admin is restricted to Billing, Branch Archive, Data Export, 2FA, and Support Session.",
      }),
    };
  }

  if (normalized.includes("trial")) {
    return {
      status: "mfa_setup_required",
      setup: {
        ...DEFAULT_MFA_SETUP_NUDGE,
        identifier: normalized,
        mode: "trial_soft_nudge",
      },
    };
  }

  if (normalized.includes("enforce")) {
    return { status: "error", error: PRESET_ERRORS.mfaSetupWithCooling };
  }

  if (normalized.includes("onboarding")) {
    return {
      status: "authenticated",
      routing: createRoutingResult({
        destinationPath: "/onboarding/step-3",
        destinationLabel: "app.japra.com/onboarding/step-3",
        roleLabel: "Tenant Admin (Onboarding)",
        identifier: normalized,
        tenantName: "Kopi Nusantara",
        branchLabel: "Wizard Step 3 of 7",
        notes: "PRD 12 §2.3: Incomplete onboarding redirects to the last saved wizard step.",
      }),
    };
  }

  return {
    status: "mfa_required",
    challenge: {
      ...DEFAULT_MFA_CHALLENGE,
      identifier: normalized,
      roleLabel: normalized.includes("finance") ? "Branch Accountant" : "Tenant Admin",
    },
  };
}

export async function signInWithSso(provider: SsoProvider): Promise<AuthOutcome> {
  await pause(380);

  if (provider === "okta") {
    return { status: "error", error: PRESET_ERRORS.ssoNotProvisioned };
  }

  return {
    status: "mfa_required",
    challenge: {
      ...DEFAULT_MFA_CHALLENGE,
      identifier:
        provider === "google"
          ? "budi@kopinusantara.co.id"
          : "rina.kusuma@kopinusantara.co.id",
      roleLabel: "Tenant Admin · SSO Verified",
    },
  };
}

export async function signInWithStaffId(input: StaffSignInInput): Promise<AuthOutcome> {
  await pause();
  const slug = input.tenantSlug.trim().toLowerCase() || "kopi-nusantara";
  const staff = input.staffId.trim().toUpperCase() || "KASIR-01";

  if (staff.includes("LOCK")) {
    return {
      status: "error",
      error: PRESET_ERRORS.rateLimitExceeded(staff, slug),
    };
  }

  if (staff.includes("SUSP") || slug.includes("suspended")) {
    return {
      status: "error",
      error: PRESET_ERRORS.hardSuspended,
    };
  }

  const isCashier = staff.startsWith("KASIR") || input.credentialMode === "pos_pin";

  if (isCashier) {
    return {
      status: "authenticated",
      routing: createRoutingResult({
        destinationPath: "/pos/register?handoff_code=hf_9f3c8a1e72b0",
        destinationLabel: "pos.japra.com/pos/register?handoff_code=hf_9f3c8a1e72b0",
        roleLabel: "POS Cashier",
        identifier: staff,
        tenantName: slug,
        branchLabel: "Outlet Sudirman · POS-04",
        handoffCode: "hf_9f3c8a1e72b0 (TTL 60s)",
        notes:
          "PRD 12 §2.3: Pure Cashiers have no ERP dashboard and hand off via a 60s single-use ticket to the offline-ready POS PWA.",
      }),
    };
  }

  return {
    status: "authenticated",
    routing: createRoutingResult({
      destinationPath: "/dashboard",
      destinationLabel: "app.japra.com/dashboard",
      roleLabel: "Warehouse Staff",
      identifier: staff,
      tenantName: slug,
      branchLabel: "Outlet Sudirman",
      notes: "PRD 12 §2.3: Back-office branch staff route directly to their assigned branch dashboard.",
    }),
  };
}

export async function requestPasswordReset(email: string): Promise<{ sentTo: string }> {
  await pause(280);
  return { sentTo: email.trim() };
}

