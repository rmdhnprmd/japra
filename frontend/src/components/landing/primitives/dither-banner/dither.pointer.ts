export type PointerLightState = {
  active: boolean;
  targetX: number;
  targetY: number;
  moveUntil: number;
  invalidateRect: () => void;
  cleanup: () => void;
};

/**
 * Tracks pointer position over the banner to steer dynamic scene lighting
 * without forcing per-frame DOM layout reads.
 */
export function attachPointerLight(
  container: HTMLDivElement,
  initialLight: { x: number; y: number },
  canAnimate: () => boolean,
  onMove: () => void,
): PointerLightState {
  let cachedRect: DOMRect | null = null;

  const state: PointerLightState = {
    active: false,
    targetX: initialLight.x,
    targetY: initialLight.y,
    moveUntil: 0,
    invalidateRect: () => {
      cachedRect = null;
    },
    cleanup: () => {
      window.removeEventListener("scroll", state.invalidateRect);
      container.removeEventListener("pointerenter", onPointerEnter);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
    },
  };

  const onPointerEnter = () => {
    cachedRect = container.getBoundingClientRect();
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!canAnimate()) return;
    const rect = cachedRect ?? (cachedRect = container.getBoundingClientRect());
    if (rect.width <= 0 || rect.height <= 0) return;
    state.active = true;
    state.targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 1.4;
    state.targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 1.4;
    state.moveUntil = performance.now() + 250;
    onMove();
  };

  const onPointerLeave = () => {
    state.active = false;
  };

  window.addEventListener("scroll", state.invalidateRect, { passive: true });
  container.addEventListener("pointerenter", onPointerEnter, { passive: true });
  container.addEventListener("pointermove", onPointerMove, { passive: true });
  container.addEventListener("pointerleave", onPointerLeave, { passive: true });

  return state;
}

