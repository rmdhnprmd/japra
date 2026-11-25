import { AuthShell } from "@/components/auth/layout/AuthShell";
import { SignupShowcasePanelSkeleton } from "@/components/auth/signup/SignupShowcaseSkeleton";
import { SignupFormSkeleton } from "@/components/auth/signup/SignupSkeletons";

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

