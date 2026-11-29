import type {
  PlanIntent,
  SignupErrorPayload,
  TenantSignupSuccess,
} from "@/lib/auth/signupTypes";
import {
  resolveSignupPreviewPreset,
  type SignupPreviewPresetId,
} from "./signupPreviewPresets";

export interface SignupFlowState {
  planIntent: PlanIntent;
  fullName: string;
  email: string;
  phoneInput: string;
  password: string;
  uupdpAccepted: boolean;
  turnstileToken: string | null;
  showPasswordChecklist: boolean;
  validationError: string | null;
  consentError: string | null;
  serverError: SignupErrorPayload | null;
  completed: TenantSignupSuccess | null;
  activePreset: SignupPreviewPresetId | null;
}

export type SignupFlowAction =
  | { type: "RESOLVE_PLAN"; planIntent: PlanIntent }
  | { type: "SET_FULL_NAME"; value: string }
  | { type: "SET_EMAIL"; value: string }
  | { type: "SET_PHONE"; value: string }
  | { type: "SET_PASSWORD"; value: string }
  | { type: "SET_CONSENT"; checked: boolean }
  | { type: "SET_TURNSTILE_TOKEN"; token: string | null }
  | { type: "SET_VALIDATION_FAILURE"; field: "validation" | "consent" | "password"; message: string }
  | { type: "PREPARE_SUBMIT" }
  | { type: "SUBMIT_ERROR"; error: SignupErrorPayload }
  | { type: "SUBMIT_SUCCESS"; data: TenantSignupSuccess }
  | { type: "DISMISS_ERROR" }
  | { type: "SELECT_PRESET"; preset: SignupPreviewPresetId };

export function createInitialSignupState(): SignupFlowState {
  return {
    planIntent: "trial",
    fullName: "",
    email: "",
    phoneInput: "",
    password: "",
    uupdpAccepted: false,
    turnstileToken: null,
    showPasswordChecklist: false,
    validationError: null,
    consentError: null,
    serverError: null,
    completed: null,
    activePreset: "signup-01",
  };
}

export function signupFlowReducer(
  state: SignupFlowState,
  action: SignupFlowAction,
): SignupFlowState {
  switch (action.type) {
    case "RESOLVE_PLAN":
      return { ...state, planIntent: action.planIntent };

    case "SET_FULL_NAME":
      return { ...state, fullName: action.value, validationError: null };

    case "SET_EMAIL":
      return {
        ...state,
        email: action.value,
        validationError: null,
        serverError:
          state.serverError?.code === "EMAIL_ALREADY_REGISTERED_GLOBALLY"
            ? null
            : state.serverError,
      };

    case "SET_PHONE":
      return { ...state, phoneInput: action.value, validationError: null };

    case "SET_PASSWORD":
      return {
        ...state,
        password: action.value,
        showPasswordChecklist: state.showPasswordChecklist || action.value.length > 0,
        validationError: null,
      };

    case "SET_CONSENT":
      return {
        ...state,
        uupdpAccepted: action.checked,
        consentError: action.checked ? null : state.consentError,
      };

    case "SET_TURNSTILE_TOKEN":
      return { ...state, turnstileToken: action.token };

    case "SET_VALIDATION_FAILURE":
      if (action.field === "consent") {
        return { ...state, consentError: action.message };
      }
      return {
        ...state,
        showPasswordChecklist:
          action.field === "password" ? true : state.showPasswordChecklist,
        validationError: action.message,
      };

    case "PREPARE_SUBMIT":
      return {
        ...state,
        serverError: null,
        validationError: null,
        consentError: null,
      };

    case "SUBMIT_ERROR":
      return { ...state, serverError: action.error };

    case "SUBMIT_SUCCESS":
      return { ...state, completed: action.data };

    case "DISMISS_ERROR":
      return { ...state, serverError: null };

    case "SELECT_PRESET": {
      const patch = resolveSignupPreviewPreset(action.preset);
      return {
        ...state,
        activePreset: action.preset,
        planIntent: patch.planIntent,
        serverError: patch.serverError,
        completed: patch.completed,
        validationError: null,
        consentError: null,
      };
    }
  }
}
