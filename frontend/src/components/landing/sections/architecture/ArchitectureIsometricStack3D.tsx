"use client";

import { useEffect, useRef } from "react";
import { MQ } from "../../motion/tokens";
import type { ArchitectureStackController } from "./architectureStackScene";

/** Static isometric SVG fallback for SSR, non-WebGL, or reduced-motion browsers. */
function StaticIsometricStackSvg({
  activeStep,
  onSelectStep,
}: {
  activeStep: number;
  onSelectStep?: (idx: number) => void;
}) {
  return (
    <svg
      viewBox="0 0 360 340"
      role="img"
      aria-label="4-layer isometric architecture stack"
      className="mx-auto h-auto w-full max-w-[23rem] select-none"
    >
      {[0, 1, 2, 3].map((idx) => {
        const isActive = idx === activeStep;
        const yBase = 68 + idx * 54 + (isActive ? -10 : 0);
        const topFill = isActive ? "#d591fe" : "#1b1d22";
        const sideLeft = isActive ? "#a855f7" : "#121316";
        const sideRight = isActive ? "#7e22ce" : "#262930";
        const stroke = isActive ? "#ffffff" : "rgba(175,184,194,0.35)";
        return (
          <g
            key={idx}
            onClick={() => onSelectStep?.(idx)}
            className="cursor-pointer transition-transform duration-300"
          >
            {/* Top diamond face */}
            <polygon
              points={`180,${yBase} 308,${yBase + 54} 180,${yBase + 108} 52,${yBase + 54}`}
              fill={topFill}
              stroke={stroke}
              strokeWidth="1.2"
            />
            {/* Left thickness face */}
            <polygon
              points={`52,${yBase + 54} 180,${yBase + 108} 180,${yBase + 122} 52,${yBase + 68}`}
              fill={sideLeft}
            />
            {/* Right thickness face */}
            <polygon
              points={`308,${yBase + 54} 180,${yBase + 108} 180,${yBase + 122} 308,${yBase + 68}`}
              fill={sideRight}
            />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Viewport-deferred Vanilla Three.js Orthographic 4-layer isometric stack.
 * Defers Three.js loading & WebGL context creation until #architecture approaches
 * the viewport, and renders strictly on-demand when activeStep changes or pointer tilts.
 */
export function ArchitectureIsometricStack3D({
  activeStep,
  onSelectStep,
}: {
  activeStep: number;
  onSelectStep?: (stepIndex: number) => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<ArchitectureStackController | null>(null);
  const activeStepRef = useRef(activeStep);
  const onSelectRef = useRef(onSelectStep);

  useEffect(() => {
    onSelectRef.current = onSelectStep;
  }, [onSelectStep]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    if (window.matchMedia(MQ.reduce).matches) {
      mount.removeAttribute("data-webgl-ready");
      return;
    }

    let cancelled = false;
    let started = false;

    const start = async () => {
      if (started || cancelled) return;
      started = true;

      const { mountArchitectureStackScene } = await import("./architectureStackScene");
      if (cancelled || !mountRef.current) return;

      const initialStep = activeStepRef.current;
      const controller = mountArchitectureStackScene(
        mountRef.current,
        initialStep,
        onSelectRef,
      );
      if (!controller) return;

      controllerRef.current = controller;
      if (activeStepRef.current !== initialStep) {
        controller.setActiveStep(activeStepRef.current);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          void start();
        }
      },
      { rootMargin: "700px 0px", threshold: 0.01 },
    );
    io.observe(mount);

    return () => {
      cancelled = true;
      io.disconnect();
      controllerRef.current?.destroy();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    activeStepRef.current = activeStep;
    controllerRef.current?.setActiveStep(activeStep);
  }, [activeStep]);

  return (
    <div className="relative flex aspect-square max-h-[25rem] w-full items-center justify-center">
      <div
        ref={mountRef}
        className="h-full w-full [&[data-webgl-ready=true]+div]:hidden"
      />
      <div className="pointer-events-auto absolute inset-0 flex items-center justify-center">
        <StaticIsometricStackSvg activeStep={activeStep} onSelectStep={onSelectStep} />
      </div>
    </div>
  );
}
