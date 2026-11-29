"use client";

import { useEffect, useRef, type RefObject } from "react";

type RefOrRefs = RefObject<HTMLElement | null> | ReadonlyArray<RefObject<HTMLElement | null>>;

interface UseDismissibleLayerOptions {
  onEscape?: () => void;
}

/** Closes a popover/menu when the user clicks outside `containerRef`(s) or presses Escape. */
export function useDismissibleLayer(
  open: boolean,
  containerRef: RefOrRefs,
  onClose: () => void,
  options?: UseDismissibleLayerOptions,
) {
  const refsRef = useRef(containerRef);
  useEffect(() => {
    refsRef.current = containerRef;
  });

  const onEscape = options?.onEscape;

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      const currentRefs = Array.isArray(refsRef.current) ? refsRef.current : [refsRef.current];
      const isInsideAny = currentRefs.some((ref) => ref.current?.contains(target));
      if (!isInsideAny) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        (onEscape ?? onClose)();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose, onEscape]);
}
