import { AuthShell } from "@/components/auth/layout/AuthShell";
import { SignupShowcasePanelSkeleton } from "@/components/auth/skeletons/ShowcaseSkeleton";
import { SignupFormSkeleton } from "@/components/auth/skeletons/SignupSkeletons";

export default function SignupLoading() {
  return (
    <AuthShell
      showBackToSignIn={false}
      domainLabel="japra.com/signup"
      showcase={<SignupShowcasePanelSkeleton />}
    >
      <SignupFormSkeleton />
    </AuthShell>
  );
}

