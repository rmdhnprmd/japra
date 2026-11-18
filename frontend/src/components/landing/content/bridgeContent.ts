/**
 * Content, timing, 3D morph/beat config, and theme configuration for the Hero -> Bridge transition.
 * Edit `BRIDGE_CONTENT` to change copy, `BRIDGE_TIMING` for scroll duration, `BRIDGE_HEART_3D`
 * for particle count/BPM, or `bridgeParams` for heart position, scale, and readability.
 */

export type BridgeParams = {
  /** Shared horizontal center offset in NDC units (0 = exact 50% horizontal center of viewport, frame, labels & 3D object). */
  HEART_OFFSET_X: number;
  /** Shared vertical center offset in NDC units (0 = exact 50% vertical center of full viewport, frame, labels & 3D object). */
  HEART_OFFSET_Y: number;
  /**
   * Overall heart scale multiplier (1.0 = calibrated to HEART_TO_TEXT_HEIGHT_RATIO,
   * automatically clamped inside frame bounds at peak beat scale).
   */
  HEART_SCALE: number;
  /** Target rest heart height relative to the "BUILT ON ONE LEDGER." headline height (1.3-1.6x). */
  HEART_TO_TEXT_HEIGHT_RATIO: number;
  /** Minimum heart size ratio relative to mobile (<768px) viewport width so the heart frames wrapped text. */
  HEART_MOBILE_WIDTH_RATIO: number;
  /** Maximum fraction of half-frame clearance allowed at peak cardiac beat so top lobe/sides never touch the border. */
  HEART_MAX_FRAME_FILL_RATIO: number;
  /**
   * Maximum cardiac expansion multiplier during peak lub-dub + breathing in `pointsShaders.ts`
   * (1 + 0.024 breath + 0.115 beat) * 1.045 systolic plump + ripple/perspective margin.
   */
  HEART_BEAT_MAX_SCALE: number;
  /** Fallback viewport-height fractions used only before DOM headline measurements are available. */
  HEART_HEIGHT_FRACTION_DESKTOP: number;
  HEART_HEIGHT_FRACTION_MOBILE: number;
  /** Subtle heart saturation & dark-crevice dampening once morph completes so dark text reads crisply. */
  HEART_OVERLAY_SOFTEN_DESAT: number;
  HEART_OVERLAY_SOFTEN_LIFT: number;
  /** Target viewfinder aspect ratio (width / height) for the compact Phase 2 frame around the 3D knot. */
  FRAME_COMPACT_ASPECT: number;
  /** Balanced fraction of object size added as clearance padding on each side of the compact viewfinder frame. */
  FRAME_PADDING_RATIO: number;
  /** Consistent horizontal gap (px) between outside left/right frame borders and mono labels on desktop. */
  FRAME_LABEL_GAP_DESKTOP: number;
  /** Consistent vertical gap (px) between outside top/bottom frame borders and mono labels on mobile (<768px). */
  FRAME_LABEL_GAP_MOBILE: number;
  /** Variant A purple-magenta palette for the 3D heart & pulse ring (sRGB hex). */
  heartColorBase: string;
  heartColorHighlight: string;
  heartColorShadow: string;
  heartGlowColor: string;
  ringColor: string;
  /** Peak pulse ring opacity in range [0.35, 0.5]. */
  ringOpacity: number;
};

/**
 * Single source of truth for Heart & Bridge shared anchor center, frame proportions, labels, scaling, and color tuning.
 */
export const bridgeParams: BridgeParams = {
  HEART_OFFSET_X: 0,
  HEART_OFFSET_Y: 0,
  HEART_SCALE: 1.0,
  HEART_TO_TEXT_HEIGHT_RATIO: 1.48,
  HEART_MOBILE_WIDTH_RATIO: 0.44,
  HEART_MAX_FRAME_FILL_RATIO: 0.82,
  HEART_BEAT_MAX_SCALE: 1.22,
  HEART_HEIGHT_FRACTION_DESKTOP: 0.28,
  HEART_HEIGHT_FRACTION_MOBILE: 0.22,
  HEART_OVERLAY_SOFTEN_DESAT: 0,
  HEART_OVERLAY_SOFTEN_LIFT: 0,
  FRAME_COMPACT_ASPECT: 4 / 3,
  FRAME_PADDING_RATIO: 0.14,
  FRAME_LABEL_GAP_DESKTOP: 28,
  FRAME_LABEL_GAP_MOBILE: 20,
  heartColorBase: "#8E2DE2",
  heartColorHighlight: "#B65CFF",
  heartColorShadow: "#6A1FB5",
  heartGlowColor: "#D08BFF",
  ringColor: "#A24BFF",
  ringOpacity: 0.44,
};

export const BRIDGE_CONTENT = {
  /** Primary display headline revealed letter-by-letter during Phase 3. */
  headline: "BUILT ON ONE LEDGER.",
  /** Left monospace viewfinder label (Phase 2 -> Phase 3). */
  leftLabel: "One ledger",
  /** Right monospace viewfinder label (Phase 2 -> Phase 3). */
  rightLabel: "every branch.",
} as const;

export const BRIDGE_TIMING = {
  /** Scroll distance multiplier on desktop (>= 768px): "+=300%" viewport height. */
  desktopPinPercent: 300,
  /** Scroll distance multiplier on mobile (< 768px): "+=200%" viewport height. */
  mobilePinPercent: 200,
  /** Viewport width breakpoint separating desktop vs simplified mobile frame/duration. */
  mobileBreakpointPx: 768,
  /** GSAP ScrollTrigger scrub smoothing factor on desktop. */
  scrub: 0.28,
  /** Tighter scrub on mobile so fast upward touch flings never lag behind at scroll top. */
  mobileScrub: 0.12,
  /** ScrollTrigger refresh priority (runs above CapabilitiesDial 1.5 and Architecture 1). */
  refreshPriority: 3,
} as const;

export const BRIDGE_HEART_3D = {
  /** Number of paired knot <-> heart surface points rendered on desktop viewports (>= 768px). */
  desktopPointCount: 40_000,
  /** Number of paired knot <-> heart surface points rendered on mobile viewports (< 768px). */
  mobilePointCount: 15_000,
  /** Resting heart rate in beats per minute (~72 BPM -> 0.833s lub-dub period). */
  bpm: 72,
} as const;

export const BRIDGE_THEME_FALLBACK = {
  bgStart: "#121314",
  bgEnd: "#d591fe",
  inkStart: "#f8fcfd",
  inkEnd: "#121314",
  frameStart: "rgba(175, 184, 194, 0.56)",
  frameEnd: "rgba(18, 19, 20, 0.54)",
} as const;

