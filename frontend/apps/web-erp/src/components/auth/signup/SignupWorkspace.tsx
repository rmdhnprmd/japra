"use client";

import dynamic from "next/dynamic";
import { Lock } from "lucide-react";
import { AuthShell } from "../layout/AuthShell";
import { SearchParamSync } from "../layout/SearchParamSync";
import { AuthLinkButton } from "../primitives/AuthButton";
import { SignupShowcasePanel } from "../showcase/SignupShowcasePanel";
import { SignupShowcasePanelSkeleton } from "../skeletons/ShowcaseSkeleton";
import { SignupFormSkeleton, SignupHandoffSkeleton } from "../skeletons/SignupSkeletons";
import { SignupForm } from "./SignupForm";
import { SignupHandoffCard } from "./SignupHandoffCard";
import { parsePlanIntent } from "./signupValidation";
import { useSignupFlow } from "./useSignupFlow";

const SignupPreviewBar = dynamic(
  () => import("./SignupPreviewBar").then((mod) => mod.SignupPreviewBar),
  { ssr: false },
);

export function SignupWorkspace() {
  const flow = useSignupFlow();

  return (
    <>
      <SearchParamSync
        paramName="plan"
        onResolve={(rawPlan) => flow.handlePlanResolved(parsePlanIntent(rawPlan))}
      />

      <AuthShell
        showBackToSignIn={false}
        domainLabel="japra.com/signup"
        headerRight={
          <AuthLinkButton href="/login" variant="ghost" size="sm">
            Sign in
          </AuthLinkButton>
        }
        footerRight={
          <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-muted">
            <Lock className="size-3 text-accent" aria-hidden />
            <span>UU PDP protected · 60s single-use handoff</span>
          </span>
        }
        showcase={
          flow.showSkeleton ? (
            <SignupShowcasePanelSkeleton />
          ) : (
            <SignupShowcasePanel
              planIntent={flow.planIntent}
              fullName={flow.fullName}
              motionKey={flow.completed ? "handoff" : flow.planIntent}
            />
          )
        }
      >
        {flow.completed ? (
          flow.showSkeleton ? (
            <SignupHandoffSkeleton />
          ) : (
            <SignupHandoffCard completed={flow.completed} />
          )
        ) : flow.showSkeleton ? (
          <SignupFormSkeleton showErrorBanner={Boolean(flow.serverError)} />
        ) : (
          <SignupForm flow={flow} />
        )}
      </AuthShell>

      {process.env.NODE_ENV === "development" ? (
        <SignupPreviewBar
          activePreset={flow.activePreset}
          onSelectPreset={flow.handleSelectPreset}
          skeletonPinned={flow.skeletonPinned}
          onToggleSkeletonPin={flow.handleToggleSkeletonPin}
          onReplaySkeleton={flow.handleReplaySkeleton}
        />
      ) : null}
    </>
  );
}
