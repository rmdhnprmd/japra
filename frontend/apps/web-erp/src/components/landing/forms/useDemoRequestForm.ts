"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { PlanInterest } from "../content/types";
import { PLAN_EVENT } from "../pricing/PlanInterestButton";
import {
  EMPTY_DEMO_FORM,
  submitDemoRequest,
  validateDemoForm,
  type DemoFormErrors,
  type DemoFormPayload,
  type DemoFormStatus,
} from "./demoFormApi";

export type { DemoFormErrors, DemoFormPayload, DemoFormStatus };

export function useDemoRequestForm() {
  const [values, setValues] = useState<DemoFormPayload>(EMPTY_DEMO_FORM);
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

  const set = useCallback(<K extends keyof DemoFormPayload>(key: K, value: DemoFormPayload[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((er) => (er[key] ? { ...er, [key]: undefined } : er));
  }, []);

  const handleTurnstileToken = useCallback(
    (token: string | null) => {
      set("turnstile_token", token ?? "");
    },
    [set],
  );

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current || honeyRef.current?.value) return;

    const found = validateDemoForm(values);
    setErrors(found);
    const errorKeys = Object.keys(found);
    if (errorKeys.length > 0) {
      document.getElementById(`demo-${errorKeys[0]}`)?.focus();
      return;
    }

    submittingRef.current = true;
    setStatus({ kind: "submitting" });
    try {
      const nextStatus = await submitDemoRequest(values);
      setStatus(nextStatus);
      if (nextStatus.kind === "success") {
        setValues((prev) => ({ ...EMPTY_DEMO_FORM, turnstile_token: prev.turnstile_token }));
      }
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
    handleTurnstileToken,
    onSubmit,
  };
}
