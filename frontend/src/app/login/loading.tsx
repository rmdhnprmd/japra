import { AuthShell } from "@/components/auth/layout/AuthShell";
import { AuthShowcasePanelSkeleton } from "@/components/auth/skeletons/ShowcaseSkeleton";
import {
  AuthMethodTabsSkeleton,
  EmailSignInSkeleton,
} from "@/components/auth/skeletons/SignInSkeletons";

export default function LoginLoading() {
  return (
    <AuthShell
      securityFooterText="Host-Only Cookie · 2FA & Zero JIT SSO"
      showBackToSignIn={false}
      showcase={<AuthShowcasePanelSkeleton variant="auth-01" />}
    >
      <div className="mb-6">
        <AuthMethodTabsSkeleton />
      </div>
      <EmailSignInSkeleton />
    </AuthShell>
  );
}
