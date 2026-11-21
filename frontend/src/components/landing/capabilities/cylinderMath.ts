export const DESKTOP_RADIUS = 268;
export const TABLET_RADIUS = 224;
export const MOBILE_RADIUS = 185;
export const STEP_DEG = 19.5;
export const MAX_OFFSET = 2.4;
export const PIN_TALL_MARGIN = 96;
export const PIN_TOP_OFFSET = 76;
export const PIN_CENTER_OFFSET = 32;
export const CLOSING_ENTER_CLAMPED = 0.85;
export const CLOSING_POINTER_THRESHOLD = 0.65;
export const DEFAULT_CLOSING_TRAVEL = 380;

export type CylinderPose = {
  y: number;
  z: number;
  rotateX: number;
  scale: number;
  opacity: number;
  zIndex: number;
  isVisible: boolean;
  isFocused: boolean;
  isInteractable: boolean;
};

/** Pure cylindrical projection math shared between SSR initial paint and GSAP scrub updates. */
export function computeCylinderPose(offset: number, radius: number): CylinderPose {
  const absD = Math.abs(offset);
  const zIndex = Math.round(20 - absD * 2);

  if (absD >= MAX_OFFSET) {
    return {
      y: offset > 0 ? radius : -radius,
      z: -radius,
      rotateX: offset > 0 ? -86 : 86,
      scale: 0.44,
      opacity: 0,
      zIndex,
      isVisible: false,
      isFocused: false,
      isInteractable: false,
    };
  }

  const angleDeg = offset * STEP_DEG;
  const angleRad = (angleDeg * Math.PI) / 180;
  const y = Math.sin(angleRad) * radius;
  const z = (Math.cos(angleRad) - 1) * (radius * 0.86);
  const rotateX = -angleDeg;
  const scale = Math.max(0.46, 1 - absD * 0.13);
  const focus = Math.max(0, 1 - absD * 1.45);
  // Keep every visible drum item >= 0.62 opacity (passes WCAG AA >= 4.5:1 on --text) while edge overlays handle the soft fade.
  const opacity = Math.min(1, 0.62 + focus * 0.38);

  return {
    y,
    z,
    rotateX,
    scale,
    opacity,
    zIndex,
    isVisible: true,
    isFocused: absD < 0.42,
    isInteractable: opacity > 0.08,
  };
}

/** Computes normalized reveal progress [0..1] for the closing overlay near the end of the drum. */
export function computeClosingReveal(clampedIndex: number, itemsCount: number): number {
  if (itemsCount <= 1) return 1;
  const endStart = Math.max(0, itemsCount - 1 - CLOSING_ENTER_CLAMPED);
  return Math.max(0, Math.min(1, (clampedIndex - endStart) / CLOSING_ENTER_CLAMPED));
}

/** Determines whether the pinned stage is too tall to center vertically in the viewport. */
export function isTallPin(pinHeight: number, viewportHeight: number): boolean {
  return pinHeight > viewportHeight - PIN_TALL_MARGIN;
}

export function formatTransform(pose: CylinderPose): string {
  return `translate3d(-50%, calc(-50% + ${pose.y.toFixed(2)}px), ${pose.z.toFixed(2)}px) rotateX(${pose.rotateX.toFixed(2)}deg) scale(${pose.scale.toFixed(4)})`;
}

