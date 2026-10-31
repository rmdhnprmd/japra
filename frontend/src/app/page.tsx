import * as React from "react";
import {
  AmbientBackground,
  LandingHeader,
  HeroSection,
  MarqueeTicker,
  ExplainerSection,
  AboutSection,
  ModulesSection,
  ArchitectureSection,
  CtaSection,
  LandingFooter,
} from "@/components/landing";

export const metadata = {
  title: "Japra Technologies — Precision Multi-Tenant Cloud ERP & POS Ecosystem",
  description:
    "Company Profile of PT Japra Solusi Teknologi. Next-generation Multi-Tenant Cloud ERP, Sub-10ms Point of Sale, Double-Entry General Ledger, and Real-Time Executive Intelligence.",
};

export default function CompanyProfilePage() {
  return (
    <div className="lp-root min-h-screen flex flex-col selection:bg-indigo-500 selection:text-white overflow-x-clip">
      <AmbientBackground />
      <LandingHeader />
      <main>
        <HeroSection />
        <MarqueeTicker />
        <ExplainerSection />
        <AboutSection />
        <ModulesSection />
        <ArchitectureSection />
        <CtaSection />
      </main>
      <LandingFooter />
    </div>
  );
}
