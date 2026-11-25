"use client";

import { memo, useEffect, useRef } from "react";
import { MQ } from "../../motion/tokens";
import type { ArchitectureStackController } from "./architectureStackScene";
import { StaticIsometricStackSvg } from "./StaticIsometricStackSvg";

/**
 * Viewport-deferred Vanilla Three.js Orthographic 4-layer isometric stack.
 * Defers Three.js loading, shader pre-compilation, and WebGL context creation until
 * #architecture approaches the viewport (700px), then wakes the ~60fps interactive
 * ambient loop within 140px and sleeps completely when off-screen or tab-hidden.
 */
export const ArchitectureIsometricStack3D = memo(function ArchitectureIsometricStack3D({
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
    <div className="relative flex aspect-[5/4] max-h-[28rem] w-full max-w-[38rem] items-center justify-center lg:h-[clamp(18rem,44vh,28rem)] lg:max-h-none lg:aspect-auto">
      <div
        ref={mountRef}
        className="h-full w-full [&[data-webgl-ready=true]+div]:hidden"
      />
      <div className="pointer-events-auto absolute inset-0 flex items-center justify-center">
        <StaticIsometricStackSvg activeStep={activeStep} onSelectStep={onSelectStep} />
      </div>
    </div>
  );
});
