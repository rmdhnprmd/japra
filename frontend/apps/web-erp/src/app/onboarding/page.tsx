import type { Metadata } from "next";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";

export const metadata: Metadata = {
  title: "Workspace Onboarding | JapraERP",
  description: "Configure your JapraERP workspace entity, SoD profile, first branch, modules, and approval limits.",
  robots: { index: false, follow: false },
};

export default function OnboardingPage() {
  return <OnboardingWizard />;
}

