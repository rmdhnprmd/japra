"use client";

import gsap from "gsap";
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { cn } from "@/lib/utils";
import {
  ERP_ALERT_PRESETS,
  type ErpAlertExplainerStep,
  type ErpAlertPreset,
  type ErpAlertTone,
  type ErpAlertVariant,
} from "./ErpAlertScene.types";
import {
  TONE_VARS,
  getReducedMotionServerSnapshot,
  getReducedMotionSnapshot,
  subscribeReducedMotion,
  type AlertExplainerPalette,
} from "./alert-explainer/alertExplainerTheme";
import { buildAlertExplainerTimeline } from "./alert-explainer/buildAlertExplainerTimeline";
import { GateExplainerSvg } from "./alert-explainer/GateExplainerSvg";
import { ModuleExplainerSvg } from "./alert-explainer/ModuleExplainerSvg";
import { TraceExplainerSvg } from "./alert-explainer/TraceExplainerSvg";

interface ErpAlertMotionExplainerProps {
  variant: ErpAlertVariant;
  tone?: ErpAlertTone;
  steps?: readonly [ErpAlertExplainerStep, ErpAlertExplainerStep, ErpAlertExplainerStep];
  className?: string;
}

/**
 * Memoized static backdrop + isolated SVG stage so periodic step-state updates
 * never re-render the radial gradient overlay or SVG DOM.
 */
const AlertExplainerStage = memo(function AlertExplainerStage({
  uid,
  preset,
  palette,
}: {
  uid: string;
  preset: ErpAlertPreset;
  palette: AlertExplainerPalette;
}) {
  return (
    <>
      {/* Subtle ambient radial tint anchored behind the geometric focal point */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(68% 62% at 52% 42%, ${palette.glow} 0%, transparent 72%)`,
        }}
      />

      {/* Main SVG Motion Stage — single isolated layer so the static backdrop is not repainted */}
      <div
        className="relative z-10 my-3 flex flex-1 items-center justify-center"
        style={{ contain: "layout style paint", transform: "translateZ(0)" }}
      >
        {preset.sceneType === "gate" ? (
          <GateExplainerSvg
            uid={uid}
            palette={palette}
            leftLabel={preset.leftNodeLabel}
            centerLabel={preset.centerNodeLabel}
            rightLabel={preset.rightNodeLabel}
          />
        ) : preset.sceneType === "module" ? (
          <ModuleExplainerSvg
            uid={uid}
            palette={palette}
            leftLabel={preset.leftNodeLabel}
            rightLabel={preset.rightNodeLabel}
          />
        ) : (
          <TraceExplainerSvg
            uid={uid}
            palette={palette}
            leftLabel={preset.leftNodeLabel}
            rightLabel={preset.rightNodeLabel}
          />
        )}
      </div>
    </>
  );
});

export function ErpAlertMotionExplainer({
  variant,
  tone,
  steps,
  className,
}: ErpAlertMotionExplainerProps) {
  const preset = ERP_ALERT_PRESETS[variant];
  const resolvedTone = tone ?? preset.tone;
  const resolvedSteps = steps ?? preset.steps;
  const palette = TONE_VARS[resolvedTone];
  const uid = useId().replace(/:/g, "");

  const stageRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const [activeStep, setActiveStep] = useState<0 | 1 | 2>(0);
  const [manualStep, setManualStep] = useState<0 | 1 | 2 | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  useEffect(() => {
    const el = stageRef.current;
    if (!el || reducedMotion) return;

    let isInView = true;
    const orbitEl = el.querySelector<SVGElement>(".m-gate-orbit");

    const ctx = gsap.context(() => {
      const { timeline } = buildAlertExplainerTimeline(preset.sceneType, setActiveStep);
      timelineRef.current = timeline;
    }, el);

    const syncPlayback = () => {
      const shouldRun = isInView && !document.hidden;
      if (shouldRun) {
        timelineRef.current?.resume();
      } else {
        timelineRef.current?.pause();
      }
      if (orbitEl) {
        orbitEl.style.animationPlayState = shouldRun ? "running" : "paused";
      }
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              isInView = entry.isIntersecting;
              syncPlayback();
            },
            { threshold: 0.05 },
          )
        : null;

    observer?.observe(el);
    document.addEventListener("visibilitychange", syncPlayback);
    syncPlayback();

    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", syncPlayback);
      if (orbitEl) {
        orbitEl.style.animationPlayState = "";
      }
      timelineRef.current = null;
      ctx.revert();
    };
  }, [preset.sceneType, reducedMotion]);

  const handleJumpStep = useCallback(
    (index: 0 | 1 | 2) => {
      setActiveStep(index);
      setManualStep(index);
      if (reducedMotion || !timelineRef.current) return;
      timelineRef.current.play(`step-${index}`);
    },
    [reducedMotion],
  );

  const displayedStep: 0 | 1 | 2 = reducedMotion ? (manualStep ?? 1) : activeStep;
  const currentStep = resolvedSteps[displayedStep];

  return (
    <div
      ref={stageRef}
      className={cn(
        "relative flex h-full flex-col justify-between overflow-hidden p-5 sm:p-7",
        className,
      )}
    >
      {/* Top micro-bar: active step indicator */}
      <div className="relative z-10 flex items-center gap-2">
        <span
          className="inline-block size-2 rounded-full"
          style={{ backgroundColor: palette.primary }}
          aria-hidden
        />
        <span className="font-mono text-[10.5px] font-medium tracking-[0.04em] text-muted">
          {currentStep.title}
        </span>
      </div>

      <AlertExplainerStage uid={uid} preset={preset} palette={palette} />

      {/* Interactive 3-step caption & scrubber bar */}
      <div className="relative z-10 space-y-2.5 border-t border-line/80 pt-3.5">
        <p className="min-h-[2.25rem] text-xs leading-relaxed text-muted">
          <span className="font-semibold text-ink">{currentStep.title}:</span>{" "}
          {currentStep.caption}
        </p>

        <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Policy explainer steps">
          {resolvedSteps.map((step, idx) => {
            const stepIndex = idx as 0 | 1 | 2;
            const isActive = displayedStep === stepIndex;
            const isPassed = displayedStep > stepIndex;

            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleJumpStep(stepIndex)}
                className={cn(
                  "group flex min-w-0 flex-col gap-1.5 rounded-lg px-2 py-1.5 text-left transition-colors",
                  isActive
                    ? "bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-muted hover:bg-surface/60 hover:text-ink",
                )}
              >
                <span className="h-[2.5px] w-full overflow-hidden rounded-full bg-line">
                  <span
                    className="block h-full w-full origin-left rounded-full transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                    style={{
                      transform: isActive || isPassed ? "scaleX(1)" : "scaleX(0)",
                      backgroundColor: isActive ? palette.primary : "var(--muted)",
                      opacity: isActive ? 1 : 0.45,
                    }}
                  />
                </span>
                <span className="truncate text-[10.5px] font-medium leading-none">
                  {step.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
