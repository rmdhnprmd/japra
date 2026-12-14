"use client";

import type { DocumentTraceDto } from "@japra/api-contract";
import gsap from "gsap";
import { useCallback, useEffect, useRef } from "react";

interface UseDocumentTraceMotionParams {
  trace: DocumentTraceDto;
  selectedKey: string;
}

export function useDocumentTraceMotion({
  trace,
  selectedKey,
}: UseDocumentTraceMotionParams) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const explainerRef = useRef<HTMLDivElement | null>(null);
  const ambientTimelinesRef = useRef<gsap.core.Animation[]>([]);
  const isVisibleRef = useRef(true);

  const syncAmbientPlayback = useCallback(() => {
    const shouldPlay = isVisibleRef.current && !document.hidden;
    // CSS connector loops: pause via attribute (animation-play-state)
    containerRef.current?.toggleAttribute("data-trace-paused", !shouldPlay);
    for (const anim of ambientTimelinesRef.current) {
      if (shouldPlay) {
        anim.play();
      } else {
        anim.pause();
      }
    }
  }, []);

  const traceSignature = `${trace.flow_variant ?? ""}:${trace.progress_percent}:${trace.steps
    .map((s) => `${s.key}:${s.status}:${s.is_current_stage ? 1 : 0}`)
    .join("|")}`;
  const progressPercent = trace.progress_percent;

  // Main GPU-optimized GSAP entrance + ambient motion lifecycle
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    ambientTimelinesRef.current = [];
    const allNodes = Array.from(container.querySelectorAll<HTMLElement>("[data-trace-node]"));
    const checkPaths = Array.from(container.querySelectorAll<SVGPathElement>("[data-trace-check]"));
    const connectorPaths = Array.from(
      container.querySelectorAll<HTMLElement>("[data-trace-connector]"),
    );
    const pulseRings = Array.from(container.querySelectorAll<HTMLElement>("[data-trace-pulse-ring]"));
    const progressBar = container.querySelector<HTMLElement>("[data-trace-progress-bar]");
    const visibleNodes = allNodes.filter((el) => el.getClientRects().length > 0);
    const targetNodes = visibleNodes.length > 0 ? visibleNodes : allNodes;

    const ctx = gsap.context(() => {
      if (connectorPaths.length > 0) {
        gsap.set(connectorPaths, { scaleX: prefersReducedMotion ? 1 : 0 });
      }

      checkPaths.forEach((path) => {
        const len = path.getTotalLength();
        if (len > 0) {
          gsap.set(path, {
            strokeDasharray: len,
            strokeDashoffset: prefersReducedMotion ? 0 : len,
          });
        }
      });

      if (prefersReducedMotion) {
        if (allNodes.length > 0) {
          gsap.set(allNodes, { opacity: 1, y: 0, scale: 1, clearProps: "opacity,transform,willChange" });
        }
        if (progressBar) {
          gsap.set(progressBar, { scaleX: Math.max(0, Math.min(1, progressPercent / 100)) });
        }
        return;
      }

      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        onComplete: () => {
          if (targetNodes.length > 0) {
            gsap.set(targetNodes, { clearProps: "opacity,transform,willChange" });
          }
        },
      });

      if (progressBar) {
        tl.fromTo(
          progressBar,
          { scaleX: 0 },
          { scaleX: Math.max(0, Math.min(1, progressPercent / 100)), duration: 0.55, ease: "power3.out" },
          0,
        );
      }

      if (targetNodes.length > 0) {
        tl.fromTo(
          targetNodes,
          { opacity: 0, y: 8, scale: 0.96, willChange: "transform, opacity" },
          { opacity: 1, y: 0, scale: 1, duration: 0.36, stagger: 0.09 },
          0.04,
        );
      }

      if (connectorPaths.length > 0) {
        tl.to(connectorPaths, { scaleX: 1, duration: 0.42, stagger: 0.1, ease: "power2.inOut" }, 0.16);
      }

      if (checkPaths.length > 0) {
        tl.to(checkPaths, { strokeDashoffset: 0, duration: 0.28, stagger: 0.08, ease: "power2.out" }, 0.24);
      }

      if (pulseRings.length > 0) {
        const ringTween = gsap.fromTo(
          pulseRings,
          { scale: 1, opacity: 0.65 },
          { scale: 1.38, opacity: 0, duration: 1.9, repeat: -1, ease: "power1.out", delay: 0.5 },
        );
        ambientTimelinesRef.current.push(ringTween);
      }

      syncAmbientPlayback();
    }, container);

    return () => {
      ambientTimelinesRef.current = [];
      ctx.revert();
      if (allNodes.length > 0) {
        gsap.set(allNodes, { clearProps: "opacity,transform,willChange" });
      }
    };
  }, [traceSignature, progressPercent, syncAmbientPlayback]);

  // Smooth explainer strip transition when focused step changes
  useEffect(() => {
    const el = explainerRef.current;
    if (!el) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const tween = gsap.fromTo(
      el,
      { opacity: 0, y: 4 },
      { opacity: 1, y: 0, duration: 0.22, ease: "power2.out", clearProps: "transform" },
    );
    return () => {
      tween.kill();
    };
  }, [selectedKey]);

  // Auto-pause ambient animations when offscreen or browser tab is hidden
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleVisibility = () => syncAmbientPlayback();
    document.addEventListener("visibilitychange", handleVisibility);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          isVisibleRef.current = entries[0]?.isIntersecting ?? true;
          syncAmbientPlayback();
        },
        { threshold: 0.05 },
      );
      observer.observe(container);
    }

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      observer?.disconnect();
    };
  }, [syncAmbientPlayback]);

  return { containerRef, explainerRef };
}
