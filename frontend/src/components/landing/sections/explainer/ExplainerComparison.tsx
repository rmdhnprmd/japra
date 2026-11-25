"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import { cn } from "@/lib/utils";
import { EXPLAINER } from "../../content/explainerContent";
import { MQ } from "../../motion/tokens";
import { BlueprintCell, PixelXMarker } from "../../primitives/BlueprintGrid";
import { ScrambleLink, ScrambleSlot, useScrambleHover } from "../../primitives/ScrambleLink";

type ComparisonMode = "after" | "before";

const INITIAL_MODE: ComparisonMode = "after";
const INITIAL_HERO_STAT = EXPLAINER.modes[INITIAL_MODE].heroStat;
const COUNT_DURATION_MS = 650;
const COUNT_MIN_DURATION_MS = 240;

function ComparisonModePill({
  buttonRef,
  label,
  active,
  activeClassName,
  dataCursorLavender,
  onClick,
}: {
  buttonRef: Ref<HTMLButtonElement>;
  label: string;
  active: boolean;
  activeClassName: string;
  dataCursorLavender?: "true";
  onClick: () => void;
}) {
  const { displayRef, handlePointerEnter } = useScrambleHover(label);

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-pressed={active}
      data-cursor-mode="morph"
      data-cursor-lavender={dataCursorLavender}
      onClick={onClick}
      onPointerEnter={handlePointerEnter}
      className={cn(
        "scramble-link group relative z-10 font-mono cursor-pointer rounded-full px-4 py-1.5 text-[11px] font-medium tracking-[0.03em] transition-[color,transform] duration-200 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d591fe]",
        active
          ? cn(activeClassName, "group-data-[pill-ready=true]/toggle:bg-transparent")
          : "text-[var(--nc-muted)] hover:text-[var(--nc-strong)]",
      )}
    >
      <ScrambleSlot label={label} displayRef={displayRef} />
    </button>
  );
}

export function ExplainerComparison() {
  const [mode, setMode] = useState<ComparisonMode>(INITIAL_MODE);
  const [switchCount, setSwitchCount] = useState(0);
  const isAfter = mode === "after";
  const current = isAfter ? EXPLAINER.modes.after : EXPLAINER.modes.before;
  const targetPercent = Number.parseInt(current.heroStat, 10);

  const groupRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const afterBtnRef = useRef<HTMLButtonElement>(null);
  const beforeBtnRef = useRef<HTMLButtonElement>(null);

  const statContainerRef = useRef<HTMLParagraphElement>(null);
  const statRef = useRef<HTMLSpanElement>(null);
  const currentValueRef = useRef<number>(targetPercent);

  const handleSelectMode = (nextMode: ComparisonMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setSwitchCount((prev) => prev + 1);
  };

  useLayoutEffect(() => {
    const group = groupRef.current;
    const indicator = indicatorRef.current;
    const activeBtn = isAfter ? afterBtnRef.current : beforeBtnRef.current;
    if (!group || !indicator || !activeBtn) return;

    const syncIndicator = (instant: boolean) => {
      if (instant) {
        indicator.style.transition = "none";
      }
      indicator.style.width = `${activeBtn.offsetWidth}px`;
      indicator.style.transform = `translate3d(${activeBtn.offsetLeft}px, 0, 0)`;
      if (instant) {
        void indicator.offsetWidth;
        indicator.style.transition = "";
      }
    };

    const firstMeasure = group.dataset.pillReady !== "true";
    syncIndicator(firstMeasure);
    if (firstMeasure) {
      group.dataset.pillReady = "true";
    }

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => syncIndicator(true))
        : null;
    observer?.observe(group);

    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) syncIndicator(true);
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [isAfter]);

  useEffect(() => {
    const statEl = statRef.current;
    if (!statEl) return;

    const from = currentValueRef.current;
    const to = targetPercent;

    if (from === to) {
      statEl.textContent = `${to}%`;
      return;
    }

    if (window.matchMedia(MQ.reduce).matches) {
      currentValueRef.current = to;
      statEl.textContent = `${to}%`;
      return;
    }

    const distance = Math.abs(to - from);
    const durationMs = Math.max(
      COUNT_MIN_DURATION_MS,
      Math.round((COUNT_DURATION_MS * distance) / 100),
    );

    const popAnimation = statContainerRef.current?.animate(
      [
        { transform: "translate3d(0, 4px, 0) scale(0.95)" },
        { transform: "translate3d(0, 0, 0) scale(1)" },
      ],
      {
        duration: 360,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    );

    let rafId = 0;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }

      const progress = Math.min((now - startTime) / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextValue =
        progress >= 1 ? to : Math.round(from + (to - from) * eased);

      currentValueRef.current = nextValue;
      statEl.textContent = `${nextValue}%`;

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      popAnimation?.cancel();
    };
  }, [targetPercent]);

  return (
    <div className="flex flex-col">
      {/* Top Showcase Cell: Pill Toggle + Hero Stat + Dual Pill CTAs */}
      <BlueprintCell
        borders={{ top: true, right: true, bottom: true }}
        nodes={[{ corner: "br", mode: "tee-left" }]}
        className="bp-border-l flex flex-1 flex-col items-center justify-between gap-10 px-6 py-10 text-center max-lg:border-t-0 sm:px-8 sm:py-12 lg:border-l-0 lg:px-12 lg:py-14"
      >
        <PixelXMarker corner="tr" className="hidden lg:grid" />
        <PixelXMarker corner="bl" mode="tee-right" />

        <div
          ref={groupRef}
          role="group"
          aria-label="Operational comparison mode"
          className="group/toggle relative inline-flex items-center rounded-full border border-solid border-[var(--nc-border)] bg-[#0c0d0e] p-1"
        >
          <span
            ref={indicatorRef}
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute top-1 bottom-1 left-0 rounded-full opacity-0 transition-[transform,width,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[pill-ready=true]/toggle:opacity-100 motion-reduce:transition-none",
              isAfter ? "bg-[#d591fe]" : "bg-[#afb8c2]",
            )}
          />
          <ComparisonModePill
            buttonRef={afterBtnRef}
            label={EXPLAINER.modes.after.toggleLabel}
            active={isAfter}
            activeClassName="bg-[#d591fe] text-[#121314]"
            dataCursorLavender={isAfter ? "true" : undefined}
            onClick={() => handleSelectMode("after")}
          />
          <ComparisonModePill
            buttonRef={beforeBtnRef}
            label={EXPLAINER.modes.before.toggleLabel}
            active={!isAfter}
            activeClassName="bg-[#afb8c2] text-[#121314]"
            onClick={() => handleSelectMode("before")}
          />
        </div>

        <div aria-live="polite" className="my-2">
          <p
            ref={statContainerRef}
            className={cn(
              "font-display tabular text-[clamp(4rem,7vw,6rem)] leading-none font-semibold tracking-[-0.04em] transition-colors duration-300",
              isAfter ? "text-[#d591fe]" : "text-[#afb8c2]",
            )}
          >
            <span className="sr-only">{current.heroStat}</span>
            <span ref={statRef} aria-hidden="true">
              {INITIAL_HERO_STAT}
            </span>
          </p>
          <p
            key={`caption-${switchCount}`}
            className={cn(
              "font-mono mt-3 text-xs tracking-[0.02em] text-[var(--nc-muted)]",
              switchCount > 0 && "explainer-swap-in",
            )}
          >
            {current.heroCaption}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <ScrambleLink
            useNextLink
            href={EXPLAINER.ctas.trial.href}
            label={EXPLAINER.ctas.trial.label}
            cursorMode="morph"
            dataCursorLavender="true"
            className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#e3b5ff] px-6 py-2.5 font-mono text-xs font-medium tracking-[0.02em] text-[#121314] transition-colors hover:bg-[#edd0ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e3b5ff]"
          />
          <ScrambleLink
            href={EXPLAINER.ctas.demo.href}
            label={EXPLAINER.ctas.demo.label}
            cursorMode="morph"
            dataCursorLavender="true"
            className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#b469ff] px-6 py-2.5 font-mono text-xs font-medium tracking-[0.02em] text-[#121314] transition-colors hover:bg-[#c384ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b469ff]"
          />
        </div>
      </BlueprintCell>

      {/* Middle 2-Column Metric Split */}
      <div className="grid sm:grid-cols-2">
        {current.metrics.map((metric, idx) => (
          <BlueprintCell
            key={idx}
            borders={{ right: true, bottom: true }}
            nodes={
              idx === 0
                ? [
                    { corner: "br", mode: "tee-left", className: "sm:hidden" },
                    { corner: "br", mode: "tee-up", className: "hidden sm:grid" },
                  ]
                : [{ corner: "br", mode: "tee-left" }]
            }
            className={cn(
              "p-6 sm:p-8",
              idx === 0
                ? "bp-border-l lg:border-l-0"
                : "bp-border-l sm:border-l-0",
            )}
          >
            {idx === 0 ? (
              <>
                <PixelXMarker corner="tr" mode="tee-down" className="hidden sm:grid" />
                <PixelXMarker corner="bl" mode="tee-right" className="lg:hidden" />
              </>
            ) : (
              <PixelXMarker corner="bl" mode="tee-right" className="sm:hidden" />
            )}
            <div
              key={`metric-${idx}-${switchCount}`}
              style={
                switchCount > 0
                  ? ({ "--explainer-delay": `${idx * 55}ms` } as CSSProperties)
                  : undefined
              }
              className={cn(switchCount > 0 && "explainer-swap-in")}
            >
              <p className="font-display tabular text-[clamp(1.5rem,2.4vw,2.125rem)] leading-none font-semibold tracking-[-0.025em] text-[var(--nc-strong)] uppercase">
                {metric.value}
              </p>
              <p className="font-mono mt-2.5 text-xs leading-relaxed text-[var(--nc-muted)]">
                {metric.label}
              </p>
            </div>
          </BlueprintCell>
        ))}
      </div>
    </div>
  );
}
