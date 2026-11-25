import type { Metadata } from "next";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";

export const metadata: Metadata = {
  title: "Workspace Onboarding | JapraERP",
  robots: { index: false, follow: false },
};

export default async function OnboardingStepPage({
  params,
}: {
  params: Promise<{ step: string }>;
}) {
  const { step } = await params;
  const match = /^step-([1-7])$/.exec(step);
  const initialStep = match ? Number(match[1]) : 1;

  return <OnboardingWizard initialStep={initialStep} />;
}

