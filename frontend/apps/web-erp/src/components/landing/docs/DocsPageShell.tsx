import "@/styles/landing.css";

import type { ReactNode } from "react";

import { LandingBackground } from "@/components/landing/layout/LandingBackground";
import { LandingFooter } from "@/components/landing/layout/LandingFooter";
import { LandingHeader } from "@/components/landing/layout/LandingHeader";
import { MotionController } from "@/components/landing/motion/MotionController";
import { NorthStageController } from "@/components/landing/motion/NorthStageController";
import { SmoothScroll } from "@/components/landing/motion/SmoothScroll";
import { CtaSection } from "@/components/landing/sections/CtaSection";

import { DocsSkipLink } from "./DocsLocaleProvider";

export function DocsPageShell({ children }: { children: ReactNode }) {
  return (
    <>
      <DocsSkipLink />

      <LandingHeader />
      <SmoothScroll />
      <MotionController />
      <NorthStageController />

      <main id="main" className="relative isolate">
        <LandingBackground />
        <div id="docs-page">{children}</div>
        <CtaSection />
      </main>

      <LandingFooter />
    </>
  );
}
