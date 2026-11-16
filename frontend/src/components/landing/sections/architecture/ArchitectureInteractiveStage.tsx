"use client";

import { useCallback, useRef, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { ARCHITECTURE } from "../../content/architectureContent";
import { loadScrollTrigger, scheduleScrollTriggerRefresh } from "../../motion/load-gsap";
import { scrollToY } from "../../motion/scroll-control";
import { MQ } from "../../motion/tokens";
import { useIdleEffect } from "../../motion/use-idle-effect";
import { BlueprintCell, PixelXMarker } from "../../primitives/BlueprintGrid";
import { ArchitectureIsometricStack3D } from "./ArchitectureIsometricStack3D";

const HEADER_CLEARANCE_PX = 88;
const PIN_CENTER_OFFSET_PX = 32;

const BI_LAYER_META = {
  id: "bi",
  index: "Layer 4 · Output",
  title: "Executive BI & reporting",
  items: ["Live Gross Margin", "Multi-Branch Cash Flow", "Zero Month-End Close"],
} as const;

type ScrollTriggerInstance = ReturnType<
  Awaited<ReturnType<typeof loadScrollTrigger>>["ScrollTrigger"]["create"]
>;

export function ArchitectureInteractiveStage() {
  const [activeStep, setActiveStep] = useState(0);
  const triggerRef = useRef<ScrollTriggerInstance | null>(null);

  const setupDesktopScroll = useCallback(async (isCancelled: () => boolean) => {
    const stage = document.getElementById("architecture-stage");
    if (!stage) return;

    const { gsap, ScrollTrigger } = await loadScrollTrigger();
    if (isCancelled()) return;

    const mm = gsap.matchMedia();

    mm.add(`${MQ.motion} and ${MQ.desktop}`, () => {
      const st = ScrollTrigger.create({
        trigger: stage,
        start: () => {
          const vh = window.innerHeight;
          if (stage.offsetHeight > vh - HEADER_CLEARANCE_PX - 24) {
            return `top top+=${HEADER_CLEARANCE_PX}`;
          }
          return `center center+=${PIN_CENTER_OFFSET_PX}`;
        },
        end: () => `+=${Math.round(window.innerHeight * 2.1)}`,
        pin: true,
        pinType: "transform",
        pinSpacing: true,
        scrub: 0.4,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        refreshPriority: 1,
        onUpdate: (self) => {
          const next = Math.min(
            ARCHITECTURE.steps.length - 1,
            Math.floor(self.progress * ARCHITECTURE.steps.length),
          );
          setActiveStep((prev) => (prev === next ? prev : next));
        },
      });
      triggerRef.current = st;

      return () => {
        st.kill();
        if (triggerRef.current === st) {
          triggerRef.current = null;
        }
      };
    });

    scheduleScrollTriggerRefresh(ScrollTrigger);

    return () => {
      mm.revert();
    };
  }, []);

  useIdleEffect(setupDesktopScroll, { fallbackMs: 140 });

  const handleSelectStep = useCallback((idx: number) => {
    setActiveStep(idx);
    const st = triggerRef.current;
    if (st && st.isActive) {
      const targetProgress = (idx + 0.5) / ARCHITECTURE.steps.length;
      const targetY = st.start + (st.end - st.start) * targetProgress;
      scrollToY(targetY, 0.55);
    }
  }, []);

  const currentLayer =
    activeStep < ARCHITECTURE.layers.length
      ? ARCHITECTURE.layers[activeStep]
      : BI_LAYER_META;

  return (
    <div id="architecture-stage" className="grid lg:grid-cols-2">
      {/* Left 50% Cell: Three.js 4-Layer Isometric Stack + Layer Hairline Tags */}
      <BlueprintCell
        borders={{ right: true, bottom: true, left: true }}
        nodes={["bl", "br"]}
        className="flex flex-col justify-between p-6 sm:p-8 lg:p-10"
      >
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--nc-strong)] uppercase">
            {currentLayer.index}
          </span>
          <span className="font-mono text-[11px] text-[var(--nc-muted)]">
            {currentLayer.title}
          </span>
        </div>

        <div className="my-6 flex flex-1 items-center justify-center">
          <ArchitectureIsometricStack3D
            activeStep={activeStep}
            onSelectStep={handleSelectStep}
          />
        </div>

        <ul className="flex flex-wrap gap-2">
          {currentLayer.items.map((item) => (
            <li
              key={item}
              className="font-mono border border-[var(--nc-border)] bg-[var(--nc-bg)] px-2.5 py-1 text-[11px] text-[var(--nc-strong)]"
            >
              {item}
            </li>
          ))}
        </ul>
      </BlueprintCell>

      {/* Right 50% Cell: Stacked Dotted Accordion Rows */}
      <div className="relative flex flex-col">
        {ARCHITECTURE.steps.map((step, i) => {
          const isOpen = activeStep === i;
          return (
            <BlueprintCell
              key={step.id}
              borders={{
                right: true,
                bottom: true,
                left: false,
              }}
              nodes={i === ARCHITECTURE.steps.length - 1 ? ["br"] : ["tr", "br"]}
              className={cn(
                "flex-1 transition-colors duration-200 lg:border-l-0 border-l bp-border-l",
                isOpen ? "bg-[#d591fe]/16" : "hover:bg-[#121314]/[0.04]",
              )}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => handleSelectStep(i)}
                className="flex w-full cursor-pointer items-start justify-between gap-4 px-5 py-6 text-left sm:px-8 sm:py-7"
              >
                <div>
                  <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--nc-muted)] uppercase">
                    {`0${i + 1} // STEP`}
                  </span>
                  <h3 className="font-display mt-1.5 text-[clamp(1.2rem,2vw,1.65rem)] leading-[1.15] font-semibold tracking-[-0.02em] text-[var(--nc-strong)]">
                    {step.title}
                  </h3>
                </div>
                <span className="mt-2 shrink-0 text-[var(--nc-strong)]">
                  <PixelXMarker mode={isOpen ? "minus" : "cross"} />
                </span>
              </button>

              {isOpen ? (
                <div className="px-5 pb-6 sm:px-8 sm:pb-7">
                  <p className="font-mono max-w-[52ch] text-[0.8125rem] leading-[1.7] text-[var(--nc-muted)]">
                    {step.body}
                  </p>
                  {i === ARCHITECTURE.steps.length - 1 ? (
                    <p className="font-mono mt-4 inline-flex items-center gap-2 bg-[#121314] px-3 py-1.5 text-[11px] font-medium tracking-[0.06em] text-[#d591fe] uppercase">
                      <Check className="size-3.5" aria-hidden />
                      No month-end spreadsheet close required.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </BlueprintCell>
          );
        })}
      </div>
    </div>
  );
}
