export const WORDMARK_LETTERS = ["J", "A", "P", "R", "A", "E", "R", "P"] as const;

export type PerchKind = "floor" | "top" | "hole";

export type CatMode =
  | "idle"
  | "sit_front"
  | "sleep"
  | "walk"
  | "run"
  | "stretch"
  | "groom"
  | "crouch"
  | "jump"
  | "climb";

export interface GlyphPerchAnchor {
  topX: number;
  topY: number;
  holeX: number;
  holeY: number;
  climbBaseX: number;
  climbBaseY: number;
  climbFacing: 1 | -1;
}

/**
 * Relative anchor coordinates inside each glyph bounding box for:
 * - `top`: standing/walking on top of the letter cap line
 * - `hole`: sitting inside the counter hole / inner aperture of the letter
 * - `climbBaseX` / `climbBaseY`: foot of the letter stem where the cat latches on to climb
 * - `climbFacing`: direction (1 = right, -1 = left) the cat faces while clinging to the stem
 */
export const GLYPH_PERCH_ANCHORS: ReadonlyArray<GlyphPerchAnchor> = [
  // 0: J (right vertical stem)
  {
    topX: 0.56,
    topY: 0.08,
    holeX: 0.42,
    holeY: 0.71,
    climbBaseX: 0.74,
    climbBaseY: 0.86,
    climbFacing: -1,
  },
  // 1: A (left diagonal stem climbing up to apex)
  {
    topX: 0.5,
    topY: 0.08,
    holeX: 0.5,
    holeY: 0.66,
    climbBaseX: 0.18,
    climbBaseY: 0.88,
    climbFacing: 1,
  },
  // 2: P (left vertical stem)
  {
    topX: 0.48,
    topY: 0.08,
    holeX: 0.54,
    holeY: 0.5,
    climbBaseX: 0.2,
    climbBaseY: 0.88,
    climbFacing: 1,
  },
  // 3: R (left vertical stem)
  {
    topX: 0.48,
    topY: 0.08,
    holeX: 0.52,
    holeY: 0.48,
    climbBaseX: 0.2,
    climbBaseY: 0.88,
    climbFacing: 1,
  },
  // 4: A (right diagonal stem climbing up to apex)
  {
    topX: 0.5,
    topY: 0.08,
    holeX: 0.5,
    holeY: 0.66,
    climbBaseX: 0.82,
    climbBaseY: 0.88,
    climbFacing: -1,
  },
  // 5: E (left vertical stem)
  {
    topX: 0.5,
    topY: 0.08,
    holeX: 0.56,
    holeY: 0.48,
    climbBaseX: 0.2,
    climbBaseY: 0.88,
    climbFacing: 1,
  },
  // 6: R (right leg/bowl stem)
  {
    topX: 0.48,
    topY: 0.08,
    holeX: 0.52,
    holeY: 0.48,
    climbBaseX: 0.8,
    climbBaseY: 0.88,
    climbFacing: -1,
  },
  // 7: P (left vertical stem)
  {
    topX: 0.48,
    topY: 0.08,
    holeX: 0.54,
    holeY: 0.5,
    climbBaseX: 0.2,
    climbBaseY: 0.88,
    climbFacing: 1,
  },
];

export interface CachedGlyphMetric {
  baseLeft: number;
  baseTop: number;
  width: number;
  height: number;
  centerX: number;
  topPerchX: number;
  topPerchY: number;
  holePerchX: number;
  holePerchY: number;
  climbBaseX: number;
  climbBaseY: number;
  climbFacing: 1 | -1;
}

export interface LayoutCache {
  valid: boolean;
  stageLeft: number;
  stageTop: number;
  stageWidth: number;
  stageHeight: number;
  wordWidth: number;
  glyphs: CachedGlyphMetric[];
}

export interface GlyphOffset {
  shiftX: number;
  liftY: number;
  scale: number;
}

export interface WordmarkRippleState {
  active: boolean;
  rippleSettled: boolean;
  targetX: number;
  currentX: number;
  pointerPxX: number;
  pointerPxY: number;
  pointerVx: number;
  pointerVy: number;
  targetOpacity: number;
  currentOpacity: number;
  rafId: number;
  reducedMotion: boolean;
  inView: boolean;
  tabVisible: boolean;
}

export interface CatNPCState {
  initialized: boolean;
  mode: CatMode;
  perch: PerchKind;
  glyphIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  renderX: number;
  renderY: number;
  facing: 1 | -1;
  targetX: number;
  speed: number;
  // Walk-then-climb queued intention
  pendingClimbGlyphIdx: number;
  pendingClimbDestPerch: "top" | "hole" | null;
  // Jump trajectory state
  jumpStartX: number;
  jumpStartY: number;
  jumpEndX: number;
  jumpEndY: number;
  jumpElapsed: number;
  jumpDuration: number;
  jumpVx: number;
  jumpVy0: number;
  jumpGravity: number;
  nextPerch: PerchKind;
  nextGlyphIndex: number;
  // Climb trajectory state (climbing up or down a letter stem)
  climbStartX: number;
  climbStartY: number;
  climbMidX: number;
  climbMidY: number;
  climbEndX: number;
  climbEndY: number;
  climbElapsed: number;
  climbDuration: number;
  climbDir: 1 | -1; // 1 = climbing up, -1 = climbing down
  climbCycle: number;
  // Stretch state
  stretchElapsed: number;
  stretchDuration: number;
  // Groom state
  groomElapsed: number;
  groomDuration: number;
  groomStyle: "paw" | "shoulder";
  // Continuous Pose-to-Pose Transition & Body Pivot State
  sleepBlend: number;
  frontSitBlend: number;
  poseTransitionTimer: number;
  poseTransitionDuration: number;
  facingScale: number;
  // Timers & animation phases
  modeTimer: number;
  walkCycle: number;
  tailPhase: number;
  breathePhase: number;
  blinkTimer: number;
  isBlinking: boolean;
  alertTimer: number;
  landSquashTimer: number;
  headLookAngle: number;
  targetHeadLookAngle: number;
  lastTime: number;
  lastPointerMoveAt: number;
}

export interface CatDomDirtyCache {
  loafVisible: boolean;
  eyesClosed: boolean;
  badgeVisible: boolean;
  earFlattenQ: number;
  legsHidden: boolean;
  tongueVisible: boolean;
  frontSitActive: boolean;
  frontEyesClosed: boolean;
  rootTransform: string;
  bodyTransform: string;
  headTransform: string;
  frontHeadTransform: string;
  frontBodyD: string;
  frontTailD: string;
  shadowRx: string;
  shadowOpacity: string;
  collarD: string;
  bellCx: string;
  bellCy: string;
  torsoD: string;
  tailD: string;
  legFLD: string;
  legFRD: string;
  legBRD: string;
  legBLD: string;
}

export interface CatDomElements {
  root: HTMLDivElement | null;
  bodyGroup: SVGGElement | null;
  shadow: SVGEllipseElement | null;
  tail: SVGPathElement | null;
  torso: SVGPathElement | null;
  collar: SVGPathElement | null;
  bell: SVGCircleElement | null;
  legFL: SVGPathElement | null;
  legFR: SVGPathElement | null;
  legBL: SVGPathElement | null;
  legBR: SVGPathElement | null;
  headGroup: SVGGElement | null;
  earL: SVGPolygonElement | null;
  earR: SVGPolygonElement | null;
  eyes: SVGGElement | null;
  tongue: SVGPathElement | null;
  loafPaws: SVGGElement | null;
  sideProfileGroup: SVGGElement | null;
  frontSitGroup: SVGGElement | null;
  frontBody: SVGPathElement | null;
  frontTail: SVGPathElement | null;
  frontHeadGroup: SVGGElement | null;
  frontEyes: SVGGElement | null;
  badge: HTMLSpanElement | null;
}

export function createInitialGlyphOffsets(): GlyphOffset[] {
  return WORDMARK_LETTERS.map(() => ({
    shiftX: 0,
    liftY: 0,
    scale: 1,
  }));
}

export function createInitialLayoutCache(): LayoutCache {
  return {
    valid: false,
    stageLeft: 0,
    stageTop: 0,
    stageWidth: 0,
    stageHeight: 0,
    wordWidth: 0,
    glyphs: [],
  };
}

export function createInitialDomDirtyCache(): CatDomDirtyCache {
  return {
    loafVisible: false,
    eyesClosed: false,
    badgeVisible: false,
    earFlattenQ: -1,
    legsHidden: false,
    tongueVisible: false,
    frontSitActive: false,
    frontEyesClosed: false,
    rootTransform: "",
    bodyTransform: "",
    headTransform: "",
    frontHeadTransform: "",
    frontBodyD: "",
    frontTailD: "",
    shadowRx: "",
    shadowOpacity: "",
    collarD: "",
    bellCx: "",
    bellCy: "",
    torsoD: "",
    tailD: "",
    legFLD: "",
    legFRD: "",
    legBRD: "",
    legBLD: "",
  };
}

export function createInitialRippleState(): WordmarkRippleState {
  return {
    active: false,
    rippleSettled: true,
    targetX: 0.5,
    currentX: 0.5,
    pointerPxX: -9999,
    pointerPxY: -9999,
    pointerVx: 0,
    pointerVy: 0,
    targetOpacity: 0,
    currentOpacity: 0,
    rafId: 0,
    reducedMotion: false,
    inView: true,
    tabVisible: true,
  };
}

export function createInitialCatState(): CatNPCState {
  return {
    initialized: false,
    mode: "idle",
    perch: "floor",
    glyphIndex: -1,
    x: 140,
    y: 120,
    vx: 0,
    vy: 0,
    renderX: 140,
    renderY: 120,
    facing: 1,
    targetX: 240,
    speed: 78,
    pendingClimbGlyphIdx: -1,
    pendingClimbDestPerch: null,
    jumpStartX: 140,
    jumpStartY: 120,
    jumpEndX: 220,
    jumpEndY: 60,
    jumpElapsed: 0,
    jumpDuration: 0.52,
    jumpVx: 0,
    jumpVy0: 0,
    jumpGravity: 1100,
    nextPerch: "floor",
    nextGlyphIndex: -1,
    climbStartX: 140,
    climbStartY: 120,
    climbMidX: 140,
    climbMidY: 70,
    climbEndX: 150,
    climbEndY: 40,
    climbElapsed: 0,
    climbDuration: 1.15,
    climbDir: 1,
    climbCycle: 0,
    stretchElapsed: 0,
    stretchDuration: 2.3,
    groomElapsed: 0,
    groomDuration: 2.8,
    groomStyle: "paw",
    sleepBlend: 0,
    frontSitBlend: 0,
    poseTransitionTimer: 0,
    poseTransitionDuration: 0.28,
    facingScale: 1,
    modeTimer: 1.0,
    walkCycle: 0,
    tailPhase: 0,
    breathePhase: 0,
    blinkTimer: 2.4,
    isBlinking: false,
    alertTimer: 0,
    landSquashTimer: 0,
    headLookAngle: 0,
    targetHeadLookAngle: 0,
    lastTime: 0,
    lastPointerMoveAt: 0,
  };
}
