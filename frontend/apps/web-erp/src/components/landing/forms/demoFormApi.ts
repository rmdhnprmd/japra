import type { PlanInterest } from "../content/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9\s-]{9,16}$/;
const API = process.env.NEXT_PUBLIC_API_BASE_URL;

export type DemoFormPayload = {
  full_name: string;
  company_name: string;
  email: string;
  whatsapp: string;
  branch_count_tier: string;
  primary_need: string;
  plan_interest: PlanInterest;
  turnstile_token: string;
};

export type DemoFormErrors = Partial<Record<keyof DemoFormPayload, string>>;

export type DemoFormStatus =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "success" }
  | { kind: "error"; message: string };

export const EMPTY_DEMO_FORM: DemoFormPayload = {
  full_name: "",
  company_name: "",
  email: "",
  whatsapp: "",
  branch_count_tier: "",
  primary_need: "",
  plan_interest: "general",
  turnstile_token: "",
};

export function validateDemoForm(values: DemoFormPayload): DemoFormErrors {
  const errors: DemoFormErrors = {};
  if (values.full_name.trim().length < 2) errors.full_name = "Enter your full name.";
  if (values.company_name.trim().length < 2) errors.company_name = "Enter your company name.";
  if (!EMAIL_RE.test(values.email)) errors.email = "Enter a valid email address.";
  if (!PHONE_RE.test(values.whatsapp)) {
    errors.whatsapp = "Enter 9–16 digits, e.g. +62 812-xxxx-xxxx.";
  }
  if (!values.branch_count_tier) errors.branch_count_tier = "Select your branch count.";
  if (!values.turnstile_token) errors.turnstile_token = "Wait for the security check to finish.";
  return errors;
}

export async function submitDemoRequest(values: DemoFormPayload): Promise<DemoFormStatus> {
  const endpoint = API ? `${API}/api/public/demo-requests` : "/api/public/demo-requests";

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "CF-Turnstile-Response": values.turnstile_token,
      },
      body: JSON.stringify(values),
    });

    if (res.status === 429) {
      return { kind: "error", message: "Too many requests. Try again in 1 hour." };
    }
    if (res.status === 422) {
      const payload = (await res.json().catch(() => null)) as { message?: string } | null;
      return {
        kind: "error",
        message: payload?.message || "Verification failed or fields are invalid. Please try again.",
      };
    }
    if (!res.ok) {
      return { kind: "error", message: "We couldn't send your request. Please try again." };
    }
    return { kind: "success" };
  } catch {
    return { kind: "error", message: "Network error. Check your connection." };
  }
}

