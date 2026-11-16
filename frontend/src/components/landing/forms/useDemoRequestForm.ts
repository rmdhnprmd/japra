"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { PlanInterest } from "../content/types";
import { PLAN_EVENT } from "../pricing/PlanInterestButton";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9\s-]{9,16}$/;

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

const API = process.env.NEXT_PUBLIC_API_BASE_URL;

const EMPTY: DemoFormPayload = {
  full_name: "",
  company_name: "",
  email: "",
  whatsapp: "",
  branch_count_tier: "",
  primary_need: "",
  plan_interest: "general",
  turnstile_token: "",
};

function validate(v: DemoFormPayload): DemoFormErrors {
  const e: DemoFormErrors = {};
  if (v.full_name.trim().length < 2) e.full_name = "Enter your full name.";
  if (v.company_name.trim().length < 2) e.company_name = "Enter your company name.";
  if (!EMAIL_RE.test(v.email)) e.email = "Enter a valid email address.";
  if (!PHONE_RE.test(v.whatsapp)) e.whatsapp = "Enter 9–16 digits, e.g. +62 812-xxxx-xxxx.";
  if (!v.branch_count_tier) e.branch_count_tier = "Select your branch count.";
  return e;
}

export function useDemoRequestForm() {
  const [values, setValues] = useState<DemoFormPayload>(EMPTY);
  const [errors, setErrors] = useState<DemoFormErrors>({});
  const [status, setStatus] = useState<DemoFormStatus>({ kind: "idle" });
  const honeyRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    const onPlan = (e: Event) => {
      const plan = (e as CustomEvent<PlanInterest>).detail;
      setValues((v) => ({ ...v, plan_interest: plan }));
    };
    window.addEventListener(PLAN_EVENT, onPlan);
    return () => window.removeEventListener(PLAN_EVENT, onPlan);
  }, []);

  const set = <K extends keyof DemoFormPayload>(key: K, value: DemoFormPayload[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((er) => (er[key] ? { ...er, [key]: undefined } : er));
  };

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current || honeyRef.current?.value) return;

    const found = validate(values);
    setErrors(found);
    const errorKeys = Object.keys(found);
    if (errorKeys.length > 0) {
      document.getElementById(`demo-${errorKeys[0]}`)?.focus();
      return;
    }

    const endpoint = API ? `${API}/api/public/demo-requests` : "/api/public/demo-requests";
    submittingRef.current = true;
    setStatus({ kind: "submitting" });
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
        setStatus({ kind: "error", message: "Too many requests. Try again in 1 hour." });
        return;
      }
      if (!res.ok) {
        setStatus({ kind: "error", message: "We couldn't send your request. Please try again." });
        return;
      }
      setStatus({ kind: "success" });
      setValues(EMPTY);
    } catch {
      setStatus({ kind: "error", message: "Network error. Check your connection." });
    } finally {
      submittingRef.current = false;
    }
  }

  return {
    values,
    errors,
    status,
    busy: status.kind === "submitting",
    honeyRef,
    set,
    onSubmit,
  };
}

