import { AuthShell } from "@/components/auth/layout/AuthShell";
import { SignupShowcasePanelSkeleton } from "@/components/auth/signup/SignupShowcaseSkeleton";
import { SkeletonBlock } from "@/components/auth/skeletons/SkeletonBase";

export default function SignupLoading() {
  return (
    <AuthShell
      showBackToSignIn={false}
      domainLabel="japra.com/signup"
      showcase={<SignupShowcasePanelSkeleton />}
    >
      <div className="animate-pulse space-y-5" aria-busy="true" aria-label="Loading sign-up form">
        <div className="space-y-2.5">
          <SkeletonBlock className="h-6 w-56 rounded-full" />
          <SkeletonBlock className="h-8 w-72" />
          <SkeletonBlock className="h-4 w-64" />
        </div>

        <div className="space-y-3.5">
          {["name", "email", "phone", "password"].map((field) => (
            <div key={field} className="space-y-1.5">
              <SkeletonBlock className="h-3.5 w-32" />
              <SkeletonBlock className="h-11 w-full rounded-lg" />
            </div>
          ))}
          <SkeletonBlock className="h-14 w-full rounded-lg" />
          <SkeletonBlock className="h-5 w-full" />
          <SkeletonBlock className="h-11 w-full rounded-lg" />
        </div>
      </div>
    </AuthShell>
  );
}

