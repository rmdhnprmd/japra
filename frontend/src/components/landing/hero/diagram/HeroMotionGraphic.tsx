"use client";

import { useRef } from "react";
import { HERO_VISUAL } from "../../content/heroVisualContent";
import { PixelXMarker } from "../../primitives/BlueprintGrid";
import { FlowConnector } from "./FlowConnector";
import { HeroCorePill, LedgerReportCard } from "./LedgerReportCard";
import { DESKTOP_CORE_BRIDGE, OrbitCanvas } from "./OrbitCanvas";
import {
  DESKTOP_ORBIT,
  DESKTOP_ROLE_COORDS,
  MOBILE_ORBIT,
  MOBILE_ROLE_COORDS,
} from "./orbitGeometry";
import { useHeroWorkflowCycle } from "./useHeroWorkflowCycle";
import { WorkflowSwitcher } from "./WorkflowSwitcher";

const { workflows, callouts } = HERO_VISUAL;

/** Static JSX hoisted outside component to avoid re-creation on workflow switches. */
const TOP_BAR = (
  <div
    data-intro="stage-topbar"
    className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-line px-2 pt-1 pb-3 sm:px-3"
  >
    <p className="flex items-center gap-2 font-mono text-[11.5px] font-medium uppercase tracking-[0.06em] text-ink">
      <span className="relative flex size-2">
        <span className="hero-motion-anim ping-dot absolute inline-flex size-full animate-ping bg-positive opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2 bg-positive" />
      </span>
      {HERO_VISUAL.eyebrow}
    </p>
    <p className="mono-tag uppercase tracking-[0.06em] text-muted">{HERO_VISUAL.meta}</p>
  </div>
);

const BOTTOM_CALLOUTS = (
  <div
    data-intro="stage-footer"
    className="relative z-10 grid gap-5 border-t border-dotted border-line px-2 pt-5 sm:px-3 sm:pt-6 md:grid-cols-2 md:gap-10"
  >
    {callouts.map((item) => (
      <div key={item.title}>
        <p className="font-mono text-[0.8125rem] font-semibold uppercase tracking-[0.05em] text-ink">
          {item.title}
        </p>
        <p className="mt-1.5 font-mono text-[0.8125rem] leading-relaxed text-muted">
          {item.body}
        </p>
      </div>
    ))}
  </div>
);

/**
 * Hero Motion Visualizer (PRD 01–06 & 11 §3.2):
 * All 10 PRD roles orbit the unified JapraERP core, streaming cross-role workflows
 * horizontally on desktop and vertically on mobile into an auto-posted ledger report.
 * Pure compositor CSS animations pause automatically when offscreen or tab-hidden
 * (via MotionController's [data-pause-offscreen]), eliminating 60fps JS/SVG overhead.
 */
export function HeroMotionGraphic() {
  const rootRef = useRef<HTMLDivElement>(null);
  const {
    activeIndex,
    activeWorkflow,
    activeRoleSet,
    viewport,
    handleSelectRole,
    handleSelectWorkflow,
    handleMouseEnter,
    handleMouseLeave,
  } = useHeroWorkflowCycle(rootRef);

  return (
    <div
      ref={rootRef}
      data-pause-offscreen
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="relative border border-dotted border-line-strong bg-[#121314]/88 p-3 sm:p-5"
    >
      <PixelXMarker corner="tl" />
      <PixelXMarker corner="tr" />
      <PixelXMarker corner="bl" />
      <PixelXMarker corner="br" />
      {TOP_BAR}

      {/* Main 3-stage Orbit → Core → Stacked Report diagram (vertical on mobile, horizontal on lg+) */}
      <div className="relative z-10 grid items-center gap-0 py-2 lg:grid-cols-[minmax(0,1.16fr)_auto_13.75rem_auto_minmax(0,1fr)] lg:px-2 lg:py-4">
        {/* Stage 1: 10-Role Orbit Hub (vertical portrait ring on <lg, landscape ring on lg+) */}
        <div
          data-cell
          data-hero-cell="0"
          className="hero-stage-cell relative w-full"
        >
          <div data-intro="stage-node" className="w-full">
            {viewport !== "desktop" ? (
              <OrbitCanvas
                geometry={MOBILE_ORBIT}
                coords={MOBILE_ROLE_COORDS}
                activeRoleSet={activeRoleSet}
                primaryRole={activeWorkflow.primaryRole}
                onSelectRole={handleSelectRole}
                className="mx-auto aspect-[340/430] w-full max-w-[340px] sm:max-w-[380px] lg:hidden"
              />
            ) : null}

            {viewport !== "mobile" ? (
              <OrbitCanvas
                geometry={DESKTOP_ORBIT}
                coords={DESKTOP_ROLE_COORDS}
                activeRoleSet={activeRoleSet}
                primaryRole={activeWorkflow.primaryRole}
                onSelectRole={handleSelectRole}
                className="hidden aspect-[460/364] w-full lg:block"
              >
                {DESKTOP_CORE_BRIDGE}
              </OrbitCanvas>
            ) : null}
          </div>
        </div>

        <FlowConnector variant="hub-to-core" viewport={viewport} />

        <HeroCorePill coreTag={activeWorkflow.coreTag} />

        <FlowConnector variant="core-to-report" viewport={viewport} />

        <LedgerReportCard workflow={activeWorkflow} />
      </div>

      <WorkflowSwitcher
        workflows={workflows}
        activeIndex={activeIndex}
        routeSummary={activeWorkflow.routeSummary}
        onSelectWorkflow={handleSelectWorkflow}
      />

      {BOTTOM_CALLOUTS}
    </div>
  );
}
