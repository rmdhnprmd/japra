"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { Lock } from "lucide-react";
import type { PlanIntent } from "@/lib/auth/signupTypes";
import { AuthShell } from "../layout/AuthShell";
import { parsePlanIntent } from "./passwordPolicy";
import { SignupForm } from "./SignupForm";
import { SignupHandoffCard } from "./SignupHandoffCard";
import { SignupShowcasePanel } from "./SignupShowcasePanel";
import { useSignupFlow } from "./useSignupFlow";

/** Isolated query-string reader so /signup stays statically pre-rendered under Suspense. */
function SignupPlanQuerySync({ onPlanResolved }: { onPlanResolved: (plan: PlanIntent) => void }) {
  const searchParams = useSearchParams();
  const rawPlan = searchParams.get("plan");

  useEffect(() => {
    onPlanResolved(parsePlanIntent(rawPlan));
  }, [rawPlan, onPlanResolved]);

  return null;
}

export function SignupWorkspace() {
  const flow = useSignupFlow();

  return (
    <>
      <Suspense fallback={null}>
        <SignupPlanQuerySync onPlanResolved={flow.handlePlanResolved} />
      </Suspense>

      <AuthShell
        showBackToSignIn={false}
        domainLabel="japra.com/signup"
        headerRight={
          <Link
            href="/login"
            className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            Sign in
          </Link>
        }
        footerRight={
          <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-muted">
            <Lock className="size-3 text-accent" aria-hidden />
            <span>UU PDP · 60s One-Time Handoff Guard</span>
          </span>
        }
        showcase={<SignupShowcasePanel planIntent={flow.planIntent} fullName={flow.fullName} />}
      >
        {flow.completed ? (
          <SignupHandoffCard completed={flow.completed} />
        ) : (
          <SignupForm flow={flow} />
        )}
      </AuthShell>
    </>
  );
}
