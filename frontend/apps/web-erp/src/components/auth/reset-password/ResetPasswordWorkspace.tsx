"use client";

import { Suspense } from "react";
import { Lock } from "lucide-react";
import { AuthShell } from "../layout/AuthShell";
import { AuthLinkButton } from "../primitives/AuthButton";
import { AuthShowcasePanel } from "../showcase/AuthShowcasePanel";
import { ForgotPasswordSkeleton } from "../skeletons/SignInSkeletons";
import { ResetPasswordForm } from "./ResetPasswordForm";

export function ResetPasswordWorkspace() {
  return (
    <AuthShell
      showBackToSignIn={false}
      domainLabel="app.japra.com/reset-password"
      headerRight={
        <AuthLinkButton href="/login" variant="ghost" size="sm">
          Sign in
        </AuthLinkButton>
      }
      footerRight={
        <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-muted">
          <Lock className="size-3 text-accent" aria-hidden />
          <span>Single-use token · Revokes active sessions</span>
        </span>
      }
      showcase={<AuthShowcasePanel variant="auth-01" motionKey="reset-password" />}
    >
      <Suspense fallback={<ForgotPasswordSkeleton />}>
        <ResetPasswordForm />
      </Suspense>
    </AuthShell>
  );
}
