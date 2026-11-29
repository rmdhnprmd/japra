import { apiRequest } from "../apiClient";
import { IS_MOCK_AUTH } from "./authMode";
import type {
  SignupErrorPayload,
  TenantSignupInput,
  TenantSignupOutcome,
} from "./signupTypes";

const USE_MOCK_AUTH = IS_MOCK_AUTH;

function mapSignupError(status: number, raw: Record<string, unknown>): SignupErrorPayload {
  const ruleCode = String(raw.rule_code ?? raw.code ?? "");

  if (status === 409 || ruleCode === "EMAIL_ALREADY_REGISTERED_GLOBALLY") {
    return {
      httpStatus: 409,
      code: "EMAIL_ALREADY_REGISTERED_GLOBALLY",
      title: "Use another work email",
      message: String(
        raw.user_message ??
          raw.message ??
          "Each email connects to one workspace (1 Email = 1 Tenant). Sign in to your existing account or enter a different work email.",
      ),
    };
  }

  if (status === 429 || ruleCode === "RATE_LIMIT_EXCEEDED") {
    return {
      httpStatus: 429,
      code: "RATE_LIMIT_EXCEEDED",
      title: "Too many sign-up attempts",
      message: String(
        raw.user_message ??
          raw.message ??
          "You reached the limit of 3 sign-ups per hour from this IP. Wait a few minutes and try again.",
      ),
    };
  }

  if (status === 422 && raw.errors && typeof raw.errors === "object") {
    const rawErrors = raw.errors as Record<string, unknown>;
    const fieldErrors: SignupErrorPayload["fieldErrors"] = {};
    for (const key of ["full_name", "email", "phone_number", "password"] as const) {
      const value = rawErrors[key];
      if (Array.isArray(value) && value.length > 0) {
        fieldErrors[key] = String(value[0]);
      } else if (typeof value === "string") {
        fieldErrors[key] = value;
      }
    }

    return {
      httpStatus: 422,
      code: "VALIDATION_ERROR",
      title: "Check your details",
      message:
        Object.values(fieldErrors)[0] ??
        String(raw.message ?? "Fix the highlighted fields and try again."),
      fieldErrors,
    };
  }

  return {
    httpStatus: status || 400,
    code: "VALIDATION_ERROR",
    title: "Sign-up failed",
    message: String(raw.user_message ?? raw.message ?? "We could not create your workspace. Try again."),
  };
}

function mockSignUpTrialTenant(input: TenantSignupInput): TenantSignupOutcome {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (
    normalizedEmail === "budi@kopinusantara.co.id" ||
    normalizedEmail === "existing@kopinusantara.co.id"
  ) {
    return { status: "error", error: mapSignupError(409, {}) };
  }

  const mockCode = `hf_trial_${Math.random().toString(16).slice(2, 12)}`;
  return {
    status: "signup_completed",
    data: {
      tenant: {
        id: "mock-tenant-id",
        slug: "trial-workspace",
        status: "TRIAL",
        selectedPlanIntent: input.selectedPlanIntent.toUpperCase(),
        trialEndsAt: new Date(Date.now() + 14 * 86_400_000).toISOString(),
      },
      user: {
        id: "mock-user-id",
        fullName: input.fullName.trim(),
        email: normalizedEmail,
      },
      handoffCode: mockCode,
      redirectPath: `/onboarding?handoff_code=${mockCode}`,
    },
  };
}

export async function signUpTrialTenant(input: TenantSignupInput): Promise<TenantSignupOutcome> {
  if (USE_MOCK_AUTH) {
    return mockSignUpTrialTenant(input);
  }

  try {
    const headers: Record<string, string> = {};
    if (input.turnstileToken) {
      headers["CF-Turnstile-Response"] = input.turnstileToken;
    }

    const res = await apiRequest<Record<string, unknown>>("/api/auth/signup", {
      method: "POST",
      headers,
      body: JSON.stringify({
        full_name: input.fullName.trim(),
        email: input.email.trim().toLowerCase(),
        phone_number: input.phoneNumber.trim() || null,
        password: input.password,
        selected_plan_intent: input.selectedPlanIntent,
      }),
    });

    if (!res.ok || res.data.status !== "signup_completed") {
      return { status: "error", error: mapSignupError(res.status, res.data) };
    }

    const tenant = (res.data.tenant ?? {}) as Record<string, unknown>;
    const user = (res.data.user ?? {}) as Record<string, unknown>;
    const handoffCode = String(res.data.handoff_code ?? "");
    const redirectPath = String(
      res.data.redirect_path ??
        (handoffCode ? `/onboarding?handoff_code=${handoffCode}` : "/onboarding"),
    );

    return {
      status: "signup_completed",
      data: {
        tenant: {
          id: String(tenant.id ?? ""),
          slug: String(tenant.slug ?? ""),
          status: String(tenant.status ?? "TRIAL"),
          selectedPlanIntent: String(
            tenant.selected_plan_intent ?? input.selectedPlanIntent.toUpperCase(),
          ),
          trialEndsAt:
            typeof tenant.trial_ends_at === "string" ? tenant.trial_ends_at : undefined,
        },
        user: {
          id: String(user.id ?? ""),
          fullName: String(user.full_name ?? input.fullName.trim()),
          email: String(user.email ?? input.email.trim().toLowerCase()),
        },
        handoffCode,
        redirectPath,
      },
    };
  } catch {
    return {
      status: "error",
      error: {
        httpStatus: 0,
        code: "API_UNAVAILABLE",
        title: "Cannot reach JapraERP",
        message: "We could not connect to the server. Check your connection and try again.",
      },
    };
  }
}

