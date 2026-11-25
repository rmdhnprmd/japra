import {
  GLYPH_PERCH_ANCHORS,
  WORDMARK_LETTERS,
  type CachedGlyphMetric,
  type GlyphOffset,
  type LayoutCache,
  type WordmarkRippleState,
} from "./wordmarkTypes";

/** Measures stage, wordmark, and per-glyph base coordinates without layout drift from active ripple transforms. */
export function measureWordmarkLayout(
  stageEl: HTMLDivElement | null,
  wordEl: HTMLDivElement | null,
  glyphEls: (HTMLSpanElement | null)[],
  glyphOffsets: GlyphOffset[],
): LayoutCache | null {
  if (!stageEl || !wordEl) return null;

  const stageRect = stageEl.getBoundingClientRect();
  const wordRect = wordEl.getBoundingClientRect();
  if (stageRect.width <= 0) return null;

  const glyphs: CachedGlyphMetric[] = [];
  for (let i = 0; i < WORDMARK_LETTERS.length; i++) {
    const gEl = glyphEls[i];
    const anchor = GLYPH_PERCH_ANCHORS[i];
    if (!gEl || !anchor) continue;
    const gRect = gEl.getBoundingClientRect();
    const off = glyphOffsets[i];
    const baseLeft = gRect.left - stageRect.left - (off ? off.shiftX : 0);
    const baseTop = gRect.top - stageRect.top - (off ? off.liftY : 0);

    glyphs.push({
      baseLeft,
      baseTop,
      width: gRect.width,
      height: gRect.height,
      centerX: baseLeft + gRect.width * 0.5,
      topPerchX: baseLeft + gRect.width * anchor.topX,
      topPerchY: baseTop + gRect.height * anchor.topY,
      holePerchX: baseLeft + gRect.width * anchor.holeX,
      holePerchY: baseTop + gRect.height * anchor.holeY,
      climbBaseX: baseLeft + gRect.width * anchor.climbBaseX,
      climbBaseY: baseTop + gRect.height * anchor.climbBaseY,
      climbFacing: anchor.climbFacing,
    });
  }

  return {
    valid: glyphs.length === WORDMARK_LETTERS.length,
    stageLeft: stageRect.left,
    stageTop: stageRect.top,
    stageWidth: stageRect.width,
    stageHeight: stageRect.height,
    wordWidth: wordRect.width,
    glyphs,
  };
}

/** Updates pointer-proximity kinetic ripple on wordmark glyphs and the 1px drafting crosshair hairline. */
export function updateWordmarkRipple(
  state: WordmarkRippleState,
  layout: LayoutCache,
  hairlineEl: HTMLSpanElement | null,
  glyphEls: (HTMLSpanElement | null)[],
  shadowEls: (HTMLSpanElement | null)[],
  glyphOffsets: GlyphOffset[],
): void {
  if (state.reducedMotion || state.rippleSettled) return;

  const stageWidth = layout.stageWidth;
  state.currentX += (state.targetX - state.currentX) * 0.14;
  state.currentOpacity += (state.targetOpacity - state.currentOpacity) * 0.16;

  const isDone =
    !state.active &&
    state.currentOpacity < 0.003 &&
    Math.abs(state.targetX - state.currentX) < 0.002;

  if (isDone) {
    state.currentOpacity = 0;
    state.rippleSettled = true;
    if (hairlineEl) {
      hairlineEl.style.opacity = "0";
    }
    for (let i = 0; i < WORDMARK_LETTERS.length; i++) {
      glyphOffsets[i] = { shiftX: 0, liftY: 0, scale: 1 };
      const glyph = glyphEls[i];
      const shadow = shadowEls[i];
      if (glyph) glyph.style.transform = "";
      if (shadow) {
        shadow.style.opacity = "0";
        shadow.style.transform = "";
      }
    }
    return;
  }

  if (hairlineEl) {
    hairlineEl.style.transform = `translate3d(${(state.currentX * stageWidth).toFixed(1)}px, 0, 0)`;
    hairlineEl.style.opacity = state.currentOpacity.toFixed(3);
  }

  const pointerLocalX = state.currentX * stageWidth;
  const span = Math.max(layout.wordWidth * 0.19, 110);
  const glyphs = layout.glyphs;

  for (let i = 0; i < glyphs.length; i++) {
    const glyph = glyphEls[i];
    const metric = glyphs[i];
    if (!glyph || !metric) continue;

    const normDist = (metric.centerX - pointerLocalX) / span;
    const influence =
      state.currentOpacity * Math.exp(-(normDist * normDist) * 1.45);

    const liftY = -influence * 14;
    const scale = 1 + influence * 0.045;
    const shiftX = normDist * influence * 3.5;

    glyphOffsets[i] = { shiftX, liftY, scale };
    glyph.style.transform = `translate3d(${shiftX.toFixed(2)}px, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;

    const shadow = shadowEls[i];
    if (shadow) {
      shadow.style.opacity = (influence * 0.28).toFixed(3);
      shadow.style.transform = `translate3d(${(shiftX + influence * 5).toFixed(2)}px, ${(liftY + influence * 6).toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    }
  }
}

