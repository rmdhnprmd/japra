"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Manages transient skeleton transitions and pinned skeleton preview state. */
export function useSkeletonTransition() {
  const [isTransitionSkeleton, setIsTransitionSkeleton] = useState(false);
  const [skeletonPinned, setSkeletonPinned] = useState(false);
  const skeletonTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (skeletonTimerRef.current !== null) {
        window.clearTimeout(skeletonTimerRef.current);
      }
    };
  }, []);

  const triggerStateSkeleton = useCallback((durationMs = 340) => {
    if (skeletonTimerRef.current !== null) {
      window.clearTimeout(skeletonTimerRef.current);
    }
    setIsTransitionSkeleton(true);
    skeletonTimerRef.current = window.setTimeout(() => {
      setIsTransitionSkeleton(false);
      skeletonTimerRef.current = null;
    }, durationMs);
  }, []);

  const handleToggleSkeletonPin = useCallback(() => {
    setSkeletonPinned((prev) => !prev);
  }, []);

  const handleReplaySkeleton = useCallback(() => {
    setSkeletonPinned(false);
    triggerStateSkeleton(500);
  }, [triggerStateSkeleton]);

  return {
    skeletonPinned,
    showSkeleton: isTransitionSkeleton || skeletonPinned,
    handleToggleSkeletonPin,
    handleReplaySkeleton,
  };
}

