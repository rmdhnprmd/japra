import { clamp01, smoothstep } from "../core/math/heroCoreMath";
import { setHeroIntroProgress } from "../core/state/introProgressStore";
import type { HeroIntroOverlayRefs, HeroIntroTargets } from "./heroIntroTypes";

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
  alpha?: number,
): string {
  const k = clamp01(t);
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  return alpha === undefined ? `rgb(${r}, ${g}, ${bl})` : `rgba(${r}, ${g}, ${bl}, ${alpha.toFixed(3)})`;
}

export type IntroVisualState = {
  load: number;
  reveal: number;
};

/**
 * Creates the per-tick Act 1 visual synchronizer: pushes progress to the 3D WebGL store,
 * updates the SVG crosshair lines, tabular counter, GPU-composited Alabaster -> Obsidian backdrop,
 * portal flash, HUD ink contrast, and docked-lines flag.
 */
export function createIntroVisualSync(
  rootEl: HTMLElement,
  refs: HeroIntroOverlayRefs,
  targets: HeroIntroTargets,
  introState: IntroVisualState,
): () => void {
  let lastCounterStr = "000";
  let lastReveal = -1;
  let hasDockedLines = false;
  let hasFlippedDarkGround = false;

  return () => {
    const load = clamp01(introState.load);
    const reveal = clamp01(introState.reveal);
    setHeroIntroProgress(load, reveal);
    refs.lineOverlay?.update(load, reveal);

    if (refs.counterEl) {
      const pct = Math.min(100, Math.round(load * 100));
      const formatted = String(pct).padStart(3, "0");
      if (formatted !== lastCounterStr) {
        lastCounterStr = formatted;
        refs.counterEl.textContent = formatted;
      }
    }

    if (reveal === lastReveal) {
      return;
    }
    lastReveal = reveal;

    // Keep Alabaster ground and dark HUD until counter finishes 100%; transform strictly during `reveal`
    const bgT = smoothstep(0.0, 0.56, reveal);
    const portalIn = smoothstep(0.0, 0.28, reveal);
    const portalOut = 1 - smoothstep(0.5, 0.88, reveal);
    const portalOp = portalIn * portalOut;
    const portalScale = 1.55 - 0.85 * smoothstep(0.0, 0.8, reveal);
    const vignetteOp = smoothstep(0.12, 0.75, reveal);

    // Composite Obsidian over Alabaster on a single GPU opacity layer (zero root style recalc/repaint)
    if (targets.backdropDarkEl) {
      targets.backdropDarkEl.style.opacity = bgT.toFixed(3);
    }
    if (!hasFlippedDarkGround && bgT >= 0.999) {
      hasFlippedDarkGround = true;
      rootEl.setAttribute("data-intro-dark", "true");
    }
    if (targets.portalEl) {
      targets.portalEl.style.opacity = portalOp.toFixed(3);
      targets.portalEl.style.transform = `scale(${portalScale.toFixed(3)})`;
    }
    if (targets.vignetteEl) {
      targets.vignetteEl.style.setProperty("--intro-vignette-opacity", vignetteOp.toFixed(3));
    }
    if (refs.hudWrap) {
      const hudInkT = smoothstep(0.04, 0.28, reveal);
      const inkColor = mixRgb([24, 29, 38], [238, 240, 244], hudInkT);
      const mutedAlpha = 0.62 + (0.72 - 0.62) * hudInkT;
      const mutedColor = mixRgb([24, 29, 38], [238, 240, 244], hudInkT, mutedAlpha);
      refs.hudWrap.style.setProperty("--intro-hud-ink", inkColor);
      refs.hudWrap.style.setProperty("--intro-hud-muted", mutedColor);
    }
    if (refs.counterWrap) {
      const expandShift = smoothstep(0.04, 0.55, reveal) * 44;
      refs.counterWrap.style.transform = `translate3d(-50%, ${expandShift.toFixed(1)}px, 0)`;
    }

    if (!hasDockedLines && reveal >= 0.86) {
      hasDockedLines = true;
      rootEl.setAttribute("data-intro-lines-docked", "true");
    }
  };
}

