import {
  getFloorY,
  launchBallisticJumpDirect,
  startCatClimb,
  triggerPoseTransition,
} from "./catActions";
import type {
  CatNPCState,
  LayoutCache,
  WordmarkRippleState,
} from "./wordmarkTypes";

/** Triggers startle/flee reaction when the mouse approaches the cat. */
export function triggerCatMouseReaction(
  cat: CatNPCState,
  state: WordmarkRippleState,
  pointerX: number,
  pointerY: number,
  stageWidth: number,
  stageHeight: number,
): void {
  if (!cat.initialized || state.reducedMotion) return;
  if (cat.mode === "jump" || cat.mode === "crouch" || cat.mode === "climb") {
    return;
  }

  const now = performance.now();
  const dx = cat.renderX - pointerX;
  const dy = cat.renderY - pointerY;
  const dist = Math.hypot(dx, dy);

  const minX = 38;
  const maxX = Math.max(minX + 40, stageWidth - 38);
  const floorY = getFloorY(stageHeight);

  if ((cat.perch === "top" || cat.perch === "hole") && dist < 145) {
    cat.alertTimer = 0.9;
    cat.lastPointerMoveAt = now;
    const fleeRight = pointerX < stageWidth * 0.5;
    const landX = fleeRight
      ? Math.min(maxX, Math.max(pointerX + 165, stageWidth * 0.72))
      : Math.max(minX, Math.min(pointerX - 165, stageWidth * 0.28));

    launchBallisticJumpDirect(cat, landX, floorY, "floor", -1, true);
    return;
  }

  if (
    cat.perch === "floor" &&
    (dist < 240 || (cat.mode !== "run" && now - cat.lastPointerMoveAt > 240))
  ) {
    cat.lastPointerMoveAt = now;
    cat.alertTimer = 0.85;
    cat.mode = "run";
    cat.pendingClimbGlyphIdx = -1;
    cat.pendingClimbDestPerch = null;
    cat.speed = 275 + Math.random() * 65;

    let escapeX: number;
    if (Math.abs(dx) < 180) {
      const dir =
        dx >= 0
          ? pointerX > stageWidth * 0.65
            ? -1
            : 1
          : pointerX < stageWidth * 0.35
            ? 1
            : -1;
      escapeX = cat.x + dir * (170 + Math.random() * 130);
    } else {
      escapeX =
        pointerX < stageWidth * 0.5
          ? stageWidth * (0.68 + Math.random() * 0.22)
          : stageWidth * (0.1 + Math.random() * 0.22);
    }

    if (escapeX < minX + 15) {
      escapeX = Math.min(maxX, pointerX + 190);
    } else if (escapeX > maxX - 15) {
      escapeX = Math.max(minX, pointerX - 190);
    }

    cat.targetX = Math.max(minX, Math.min(maxX, escapeX));
    cat.facing = cat.targetX >= cat.x ? 1 : -1;
  }
}

/** Handles clicking directly on the cat (cycles poses) or on a glyph (climbs or jumps to it). */
export function handleCatStageClick(
  cat: CatNPCState,
  layout: LayoutCache,
  clickX: number,
  clickY: number,
): void {
  if (!cat.initialized || cat.mode === "jump" || cat.mode === "climb") return;

  if (Math.hypot(clickX - cat.renderX, clickY - (cat.renderY - 16)) < 36) {
    cat.vx = 0;
    cat.vy = 0;
    triggerPoseTransition(cat, 0.32);
    if (cat.mode !== "sit_front" && Math.random() < 0.35) {
      cat.mode = "sit_front";
      cat.modeTimer = 3.2;
      cat.targetHeadLookAngle = (Math.random() - 0.5) * 14;
    } else if (cat.mode !== "sleep" && Math.random() < 0.45) {
      cat.mode = "sleep";
      cat.modeTimer = 3.6;
      cat.targetHeadLookAngle = 14;
    } else if (cat.mode !== "groom" && Math.random() < 0.6) {
      cat.mode = "groom";
      cat.groomElapsed = 0;
      cat.groomDuration = 2.85;
      cat.groomStyle = Math.random() < 0.65 ? "paw" : "shoulder";
      cat.modeTimer = 2.85;
    } else {
      cat.mode = "stretch";
      cat.stretchElapsed = 0;
      cat.stretchDuration = 2.25;
      cat.modeTimer = 2.25;
    }
    return;
  }

  let closestIdx = -1;
  let closestDist = Infinity;
  let chosenKind: "top" | "hole" = "hole";
  let targetPt = { x: clickX, y: getFloorY(layout.stageHeight) };

  for (let i = 0; i < layout.glyphs.length; i++) {
    const g = layout.glyphs[i];
    if (!g) continue;
    const cx = g.centerX;
    const cy = g.baseTop + g.height * 0.5;
    const d = Math.hypot(clickX - cx, clickY - cy);
    if (d < closestDist) {
      closestDist = d;
      closestIdx = i;
      const isUpperClick = clickY < g.baseTop + g.height * 0.28;
      chosenKind = isUpperClick ? "top" : "hole";
      targetPt =
        chosenKind === "top"
          ? { x: g.topPerchX, y: g.topPerchY }
          : { x: g.holePerchX, y: g.holePerchY };
    }
  }

  if (closestIdx >= 0 && closestDist < layout.stageWidth * 0.22) {
    const g = layout.glyphs[closestIdx];
    if (cat.perch === "floor" && g) {
      if (Math.abs(cat.x - g.climbBaseX) <= 22) {
        startCatClimb(cat, layout, closestIdx, chosenKind, 1);
      } else {
        cat.mode = "run";
        cat.targetX = g.climbBaseX;
        cat.facing = g.climbBaseX >= cat.x ? 1 : -1;
        cat.speed = 230;
        cat.pendingClimbGlyphIdx = closestIdx;
        cat.pendingClimbDestPerch = chosenKind;
      }
      return;
    }

    launchBallisticJumpDirect(
      cat,
      targetPt.x,
      targetPt.y,
      chosenKind,
      closestIdx,
      false,
    );
  }
}

