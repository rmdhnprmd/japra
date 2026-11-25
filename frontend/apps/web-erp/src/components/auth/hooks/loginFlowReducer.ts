import {
  DEFAULT_MFA_CHALLENGE,
  DEFAULT_MFA_SETUP_NUDGE,
  PRESET_ERRORS,
} from "@/lib/auth/mockAuthClient";
import type {
  AuthErrorPayload,
  AuthOutcome,
  AuthPreviewPresetId,
  AuthStep,
  AuthTab,
  MfaChallengeContext,
  PostLoginRoutingResult,
  TwoFactorSetupContext,
} from "@/lib/auth/types";

export interface LoginFlowState {
  tab: AuthTab;
  step: AuthStep;
  error: AuthErrorPayload | null;
  challenge: MfaChallengeContext;
  setupContext: TwoFactorSetupContext;
  routingResult: PostLoginRoutingResult | null;
  resetSentTo: string | null;
  activePreset: AuthPreviewPresetId | null;
  formResetKey: number;
}

export type LoginFlowAction =
  | { type: "APPLY_OUTCOME"; outcome: AuthOutcome }
  | { type: "SWITCH_TAB"; tab: AuthTab }
  | { type: "BACK_TO_SIGN_IN" }
  | { type: "SELECT_PRESET"; preset: AuthPreviewPresetId }
  | { type: "SKIP_TRIAL_SETUP" }
  | { type: "PASSWORD_RESET_SENT"; sentTo: string }
  | { type: "DISMISS_ERROR" }
  | { type: "START_MFA_SETUP_FROM_ERROR" }
  | { type: "OPEN_FORGOT_PASSWORD" }
  | { type: "OPEN_SETUP_PREVIEW" }
  | { type: "SYNC_STAFF_QUERY" };

export function createInitialState(initialTab: AuthTab): LoginFlowState {
  return {
    tab: initialTab,
    step: "sign-in",
    error: null,
    challenge: DEFAULT_MFA_CHALLENGE,
    setupContext: DEFAULT_MFA_SETUP_NUDGE,
    routingResult: null,
    resetSentTo: null,
    activePreset: initialTab === "staff" ? "auth-02" : "auth-01",
    formResetKey: 0,
  };
}

function resolvePresetPatch(preset: AuthPreviewPresetId): Partial<LoginFlowState> {
  switch (preset) {
    case "auth-01":
      return { tab: "email", step: "sign-in", error: null };
    case "auth-01-sso-error":
      return { tab: "email", step: "sign-in", error: PRESET_ERRORS.ssoNotProvisioned };
    case "auth-02":
      return { tab: "staff", step: "sign-in", error: null };
    case "auth-02-rate-limit":
      return { tab: "staff", step: "sign-in", error: PRESET_ERRORS.rateLimitExceeded() };
    case "auth-02-hard-suspended":
      return { tab: "staff", step: "sign-in", error: PRESET_ERRORS.hardSuspended };
    case "auth-03-challenge":
      return { challenge: DEFAULT_MFA_CHALLENGE, step: "mfa-challenge", error: null };
    case "auth-03-setup-nudge":
      return { setupContext: DEFAULT_MFA_SETUP_NUDGE, step: "mfa-setup", error: null };
    case "auth-03-mfa-cooling":
      return {
        challenge: DEFAULT_MFA_CHALLENGE,
        step: "mfa-challenge",
        error: PRESET_ERRORS.mfaSetupWithCooling,
      };
  }
}

export function loginFlowReducer(state: LoginFlowState, action: LoginFlowAction): LoginFlowState {
  switch (action.type) {
    case "APPLY_OUTCOME": {
      const { outcome } = action;
      if (outcome.status === "error") {
        return { ...state, error: outcome.error };
      }
      if (outcome.status === "mfa_required") {
        return {
          ...state,
          error: null,
          challenge: outcome.challenge,
          step: "mfa-challenge",
          activePreset: "auth-03-challenge",
        };
      }
      if (outcome.status === "mfa_setup_required") {
        return {
          ...state,
          error: null,
          setupContext: outcome.setup,
          step: "mfa-setup",
          activePreset: "auth-03-setup-nudge",
        };
      }
      return {
        ...state,
        error: null,
        routingResult: outcome.routing,
        step: "authenticated",
        activePreset: null,
      };
    }

    case "SWITCH_TAB":
      if (action.tab === state.tab && !state.error) return state;
      return {
        ...state,
        tab: action.tab,
        error: null,
        activePreset: action.tab === "email" ? "auth-01" : "auth-02",
      };

    case "BACK_TO_SIGN_IN": {
      const nextPreset: AuthPreviewPresetId =
        state.activePreset === "auth-02" ||
        state.activePreset === "auth-02-rate-limit" ||
        state.activePreset === "auth-02-hard-suspended" ||
        state.tab === "staff"
          ? "auth-02"
          : "auth-01";
      return {
        ...state,
        step: "sign-in",
        error: null,
        routingResult: null,
        resetSentTo: null,
        formResetKey: state.formResetKey + 1,
        activePreset: nextPreset,
      };
    }

    case "SELECT_PRESET":
      return {
        ...state,
        activePreset: action.preset,
        routingResult: null,
        resetSentTo: null,
        formResetKey: state.formResetKey + 1,
        ...resolvePresetPatch(action.preset),
      };

    case "SKIP_TRIAL_SETUP":
      return {
        ...state,
        error: null,
        step: "authenticated",
        routingResult: {
          destinationPath: "/dashboard",
          destinationLabel: "app.japra.com/dashboard",
          roleLabel: "Tenant Admin (14-Day Trial)",
          identifier: state.setupContext.identifier,
          tenantName: "Kopi Nusantara",
          branchLabel: "2FA Skipped in Trial Mode · Soft-Nudge Active",
          sessionCookieName: "japra_erp_session",
          notes:
            "PRD 12 §2.2: Trial Soft-Nudge allows skipping 2FA for now, but 6 sensitive actions remain hard-gated by 403 MFA_SETUP_REQUIRED.",
        },
      };

    case "PASSWORD_RESET_SENT":
      return { ...state, resetSentTo: action.sentTo };

    case "DISMISS_ERROR":
      return { ...state, error: null };

    case "START_MFA_SETUP_FROM_ERROR":
      return {
        ...state,
        error: null,
        setupContext: { ...DEFAULT_MFA_SETUP_NUDGE, mode: "mandatory" },
        step: "mfa-setup",
      };

    case "OPEN_FORGOT_PASSWORD":
      return { ...state, error: null, resetSentTo: null, step: "forgot-password" };

    case "OPEN_SETUP_PREVIEW":
      return {
        ...state,
        error: null,
        setupContext: DEFAULT_MFA_SETUP_NUDGE,
        step: "mfa-setup",
        activePreset: "auth-03-setup-nudge",
      };

    case "SYNC_STAFF_QUERY":
      return { ...state, tab: "staff", activePreset: "auth-02" };
  }
}

