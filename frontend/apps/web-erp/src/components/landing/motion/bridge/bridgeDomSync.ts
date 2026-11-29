import { createLatch, toggleBoolAttr } from "../dom-latch";

export const HERO_TEXT_EXIT_DURATION = 0.17;
export const HERO_TEXT_HIDDEN_AT = 0.175;
export const LINE_MORPH_START = 0.18;
export const FRAME_HANDOFF_AT = 0.4;
export const LINE_MORPH_DURATION = FRAME_HANDOFF_AT - LINE_MORPH_START;

type BridgeDomSyncTargets = {
  heroSection: HTMLElement | null;
  heroContent: HTMLElement | null;
  vignette: HTMLElement | null;
  frameEl: HTMLElement;
  lineOverlayEl: SVGSVGElement | null;
  curtainEl: HTMLElement;
  leftLabelEl: HTMLElement | null;
  rightLabelEl: HTMLElement | null;
  headlineEl: HTMLElement | null;
};

type CurtainAnimMode = "none" | "bg" | "wipe";
type ProgressRange = readonly [min: number, max: number];

const HERO_TEXT_EXIT_MIN_PROGRESS = 0.0005;
const HERO_POINTER_NONE_AT = 0.04;
const CURTAIN_WIPE_START = 0.78;
const CURTAIN_HIDDEN_AT = 0.998;

const ANIM_WINDOWS = {
  vignette: [0.2, 0.48],
  frame: [0.39, 0.58],
  labelDock: [0.26, 0.58],
  chars: [0.5, 0.68],
  headlineIn: [0.49, 0.56],
  curtainBg: [0.24, 0.54],
} as const satisfies Record<string, ProgressRange>;

function inClosedRange(progress: number, [min, max]: ProgressRange): boolean {
  return progress >= min && progress <= max;
}

function createAttrLatch(
  attr: string,
  ...elements: Array<HTMLElement | null>
): (active: boolean) => void {
  return createLatch<boolean>((active) => {
    for (const el of elements) {
      toggleBoolAttr(el, attr, active);
    }
  });
}

function createVisibilityLatch(
  el: HTMLElement | SVGSVGElement | null,
  hideWhenTrue: boolean,
): (flag: boolean) => void {
  return createLatch<boolean>((flag) => {
    if (!el) return;
    const hidden = hideWhenTrue ? flag : !flag;
    el.style.visibility = hidden ? "hidden" : "";
  });
}

/**
 * Creates a transition-cached DOM/GPU attribute synchronizer for `buildBridgeTimeline`.
 * Scroll ticks only mutate `.style` or `data-*` attributes when a boolean/mode state changes.
 */
export function createBridgeDomSync({
  heroSection,
  heroContent,
  vignette,
  frameEl,
  lineOverlayEl,
  curtainEl,
  leftLabelEl,
  rightLabelEl,
  headlineEl,
}: BridgeDomSyncTargets): (progress: number) => void {
  const setHeroTextExiting = createAttrLatch("data-hero-text-exiting", heroSection);
  const setHeroSvgLines = createAttrLatch("data-hero-svg-lines", heroSection);
  const setVignetteAnim = createAttrLatch("data-vignette-anim", vignette);
  const setFrameAnim = createAttrLatch("data-frame-anim", frameEl);
  const setLabelAnim = createAttrLatch("data-label-anim", leftLabelEl, rightLabelEl);
  const setCharsAnim = createAttrLatch("data-chars-anim", headlineEl);
  const setHeadlineAnim = createAttrLatch("data-headline-anim", headlineEl);

  const setHeroPointerNone = createLatch<boolean>((pointerNone) => {
    if (heroContent) {
      heroContent.style.pointerEvents = pointerNone ? "none" : "";
    }
  });

  const setHeroHidden = createVisibilityLatch(heroContent, true);
  const setLineOverlayVisible = createVisibilityLatch(lineOverlayEl, false);
  // Use compositor-safe opacity + pointer-events instead of `visibility: hidden` on the
  // `overflow: clip` curtain so Android Chrome never drops/fails to repaint its layer after
  // fast bottom-to-top touch flings (`heroContent` still toggles `visibility: hidden` for a11y).
  const setCurtainHidden = createLatch<boolean>((hidden) => {
    curtainEl.style.opacity = hidden ? "0" : "";
    curtainEl.style.pointerEvents = hidden ? "none" : "";
  });

  const setFrameDomOwner = createLatch<boolean>((domOwner) => {
    if (domOwner) frameEl.setAttribute("data-frame-owner", "dom");
    else frameEl.removeAttribute("data-frame-owner");
  });

  const setCurtainMode = createLatch<CurtainAnimMode>((mode) => {
    if (mode === "none") curtainEl.removeAttribute("data-curtain-anim");
    else curtainEl.setAttribute("data-curtain-anim", mode);
  });

  return (progress: number) => {
    if (heroSection) {
      // Keep `.hero-exit-mask` clipping active slightly past `HERO_TEXT_HIDDEN_AT` so forward & reverse transitions overlap safely.
      setHeroTextExiting(progress > HERO_TEXT_EXIT_MIN_PROGRESS && progress <= LINE_MORPH_START);
    }

    if (heroContent) {
      setHeroPointerNone(progress > HERO_POINTER_NONE_AT);
      setHeroHidden(progress > HERO_TEXT_HIDDEN_AT);
    }

    const svgLinesActive = progress > HERO_TEXT_HIDDEN_AT;
    setHeroSvgLines(svgLinesActive);
    setFrameDomOwner(progress >= FRAME_HANDOFF_AT);
    setLineOverlayVisible(svgLinesActive && progress < FRAME_HANDOFF_AT);
    setCurtainHidden(progress >= CURTAIN_HIDDEN_AT);

    // Apply `will-change` ONLY while each element is actively animating, releasing GPU layers immediately after.
    const isWipeActive = progress >= CURTAIN_WIPE_START && progress < CURTAIN_HIDDEN_AT;
    setVignetteAnim(inClosedRange(progress, ANIM_WINDOWS.vignette));
    setFrameAnim(inClosedRange(progress, ANIM_WINDOWS.frame));
    setLabelAnim(inClosedRange(progress, ANIM_WINDOWS.labelDock) || isWipeActive);
    setCharsAnim(inClosedRange(progress, ANIM_WINDOWS.chars));
    setHeadlineAnim(inClosedRange(progress, ANIM_WINDOWS.headlineIn) || isWipeActive);

    const curtainMode: CurtainAnimMode = isWipeActive
      ? "wipe"
      : inClosedRange(progress, ANIM_WINDOWS.curtainBg)
        ? "bg"
        : "none";
    setCurtainMode(curtainMode);
  };
}

