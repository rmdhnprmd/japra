import {
  WORDMARK_LETTERS,
  type CatNPCState,
  type LayoutCache,
  type PerchKind,
} from "./wordmarkTypes";

export function getFloorY(stageHeight: number): number {
  return Math.max(24, stageHeight - 5);
}

export function getCachedPerchPoint(
  layout: LayoutCache,
  glyphIdx: number,
  kind: "top" | "hole",
): { x: number; y: number } | null {
  const g = layout.glyphs[glyphIdx];
  if (!g) return null;
  return kind === "top"
    ? { x: g.topPerchX, y: g.topPerchY }
    : { x: g.holePerchX, y: g.holePerchY };
}

export function triggerPoseTransition(cat: CatNPCState, duration = 0.28): void {
  cat.poseTransitionDuration = duration;
  cat.poseTransitionTimer = duration;
}

/** Starts a vertical/sloped feline climb up or down a specific letter stem. */
export function startCatClimb(
  cat: CatNPCState,
  layout: LayoutCache,
  glyphIdx: number,
  destPerch: PerchKind,
  dir: 1 | -1,
): boolean {
  const g = layout.glyphs[glyphIdx];
  if (!g) return false;

  const floorY = getFloorY(layout.stageHeight);

  if (cat.mode !== "climb") {
    triggerPoseTransition(cat, 0.22);
  }
  cat.mode = "climb";
  cat.vx = 0;
  cat.vy = 0;
  cat.glyphIndex = glyphIdx;
  cat.nextGlyphIndex = destPerch === "floor" ? -1 : glyphIdx;
  cat.nextPerch = destPerch;
  cat.climbDir = dir;
  cat.climbElapsed = 0;
  cat.climbCycle = 0;
  cat.pendingClimbGlyphIdx = -1;
  cat.pendingClimbDestPerch = null;

  if (dir === 1) {
    const endPt =
      destPerch === "top"
        ? { x: g.topPerchX, y: g.topPerchY }
        : { x: g.holePerchX, y: g.holePerchY };

    cat.climbStartX = cat.x;
    cat.climbStartY = cat.y;
    // Mid-climb point follows the letter stem upward before mantling onto the ledge
    cat.climbMidX = g.climbBaseX + (endPt.x - g.climbBaseX) * 0.35;
    cat.climbMidY = endPt.y + 14;
    cat.climbEndX = endPt.x;
    cat.climbEndY = endPt.y;
    cat.facing = g.climbFacing;

    const totalDist =
      Math.hypot(cat.climbMidX - cat.climbStartX, cat.climbMidY - cat.climbStartY) +
      Math.hypot(cat.climbEndX - cat.climbMidX, cat.climbEndY - cat.climbMidY);
    cat.climbDuration = Math.max(0.85, Math.min(1.55, totalDist / 92));
  } else {
    const endPt =
      destPerch === "hole"
        ? { x: g.holePerchX, y: g.holePerchY }
        : { x: g.climbBaseX, y: floorY };

    cat.climbStartX = cat.x;
    cat.climbStartY = cat.y;
    cat.climbMidX = g.climbBaseX;
    cat.climbMidY = Math.min(floorY - 12, g.climbBaseY);
    cat.climbEndX = endPt.x;
    cat.climbEndY = endPt.y;
    cat.facing = g.climbFacing;

    const totalDist =
      Math.hypot(cat.climbMidX - cat.climbStartX, cat.climbMidY - cat.climbStartY) +
      Math.hypot(cat.climbEndX - cat.climbMidX, cat.climbEndY - cat.climbMidY);
    cat.climbDuration = Math.max(0.8, Math.min(1.45, totalDist / 98));
  }

  return true;
}

interface BallisticJumpOptions {
  withPoseTransition: boolean;
  poseTransitionFastDuration: number;
  poseTransitionSlowDuration: number;
  crouchFastDuration: number;
  crouchSlowDuration: number;
  clearanceMin: number;
  clearanceMax: number;
  clearanceDxWeight: number;
  clearanceDyWeight: number;
  clearanceBias: number;
  gravityFast: number;
  gravitySlow: number;
  minRiseH: number;
  minDuration: number;
  maxDuration: number;
}

function configureBallisticJump(
  cat: CatNPCState,
  destX: number,
  destY: number,
  destPerch: PerchKind,
  destGlyphIdx: number,
  fast: boolean,
  opts: BallisticJumpOptions,
): void {
  if (opts.withPoseTransition) {
    triggerPoseTransition(
      cat,
      fast ? opts.poseTransitionFastDuration : opts.poseTransitionSlowDuration,
    );
  }
  cat.mode = "crouch";
  cat.vx = 0;
  cat.vy = 0;
  cat.pendingClimbGlyphIdx = -1;
  cat.pendingClimbDestPerch = null;
  cat.modeTimer = fast ? opts.crouchFastDuration : opts.crouchSlowDuration;
  cat.jumpStartX = cat.x;
  cat.jumpStartY = cat.y;
  cat.jumpEndX = destX;
  cat.jumpEndY = destY;
  cat.nextPerch = destPerch;
  cat.nextGlyphIndex = destGlyphIdx;

  const dx = destX - cat.x;
  const dy = destY - cat.y;
  if (Math.abs(dx) > 3) {
    cat.facing = dx >= 0 ? 1 : -1;
  }

  const highestPointY = Math.min(cat.y, destY);
  const desiredClearance = Math.max(
    opts.clearanceMin,
    Math.min(
      opts.clearanceMax,
      Math.abs(dx) * opts.clearanceDxWeight +
        Math.abs(dy) * opts.clearanceDyWeight +
        opts.clearanceBias,
    ),
  );
  const apexY = Math.max(16, highestPointY - desiredClearance);

  const g = fast ? opts.gravityFast : opts.gravitySlow;
  const riseH = Math.max(opts.minRiseH, cat.y - apexY);
  const fallH = Math.max(14, destY - apexY);
  const totalT = Math.max(
    opts.minDuration,
    Math.min(opts.maxDuration, Math.sqrt((2 * riseH) / g) + Math.sqrt((2 * fallH) / g)),
  );

  cat.jumpGravity = g;
  cat.jumpDuration = totalT;
  cat.jumpVx = dx / totalT;
  cat.jumpVy0 = (dy - 0.5 * g * totalT * totalT) / totalT;
  cat.jumpElapsed = 0;
}

export function startCatJump(
  cat: CatNPCState,
  destX: number,
  destY: number,
  destPerch: PerchKind,
  destGlyphIdx: number,
  fast = false,
): void {
  configureBallisticJump(cat, destX, destY, destPerch, destGlyphIdx, fast, {
    withPoseTransition: true,
    poseTransitionFastDuration: 0.16,
    poseTransitionSlowDuration: 0.24,
    crouchFastDuration: 0.13,
    crouchSlowDuration: 0.25,
    clearanceMin: 26,
    clearanceMax: 72,
    clearanceDxWeight: 0.22,
    clearanceDyWeight: 0.25,
    clearanceBias: 22,
    gravityFast: 1580,
    gravitySlow: 1220,
    minRiseH: 18,
    minDuration: 0.28,
    maxDuration: 0.75,
  });
}

export function launchBallisticJumpDirect(
  cat: CatNPCState,
  destX: number,
  destY: number,
  destPerch: PerchKind,
  destGlyphIdx: number,
  fast: boolean,
): void {
  configureBallisticJump(cat, destX, destY, destPerch, destGlyphIdx, fast, {
    withPoseTransition: false,
    poseTransitionFastDuration: 0.16,
    poseTransitionSlowDuration: 0.24,
    crouchFastDuration: 0.09,
    crouchSlowDuration: 0.18,
    clearanceMin: 24,
    clearanceMax: 68,
    clearanceDxWeight: 0.2,
    clearanceDyWeight: 0.24,
    clearanceBias: 20,
    gravityFast: 1620,
    gravitySlow: 1260,
    minRiseH: 16,
    minDuration: 0.26,
    maxDuration: 0.68,
  });
}

export function startCatStretch(cat: CatNPCState): void {
  triggerPoseTransition(cat, 0.26);
  cat.mode = "stretch";
  cat.vx = 0;
  cat.vy = 0;
  cat.stretchElapsed = 0;
  cat.stretchDuration = 2.15 + Math.random() * 0.45;
  cat.modeTimer = cat.stretchDuration;
}

export function startCatGroom(cat: CatNPCState): void {
  triggerPoseTransition(cat, 0.28);
  cat.mode = "groom";
  cat.vx = 0;
  cat.vy = 0;
  cat.groomElapsed = 0;
  cat.groomDuration = 2.5 + Math.random() * 0.85;
  cat.groomStyle = Math.random() < 0.62 ? "paw" : "shoulder";
  cat.modeTimer = cat.groomDuration;
}

export function startCatSitFront(cat: CatNPCState): void {
  triggerPoseTransition(cat, 0.34);
  cat.mode = "sit_front";
  cat.vx = 0;
  cat.vy = 0;
  cat.modeTimer = 2.6 + Math.random() * 2.4;
  cat.targetHeadLookAngle = (Math.random() - 0.5) * 14;
}

export function startCatSleep(cat: CatNPCState): void {
  triggerPoseTransition(cat, 0.36);
  cat.mode = "sleep";
  cat.vx = 0;
  cat.vy = 0;
  cat.modeTimer = 3.2 + Math.random() * 3.0;
  cat.targetHeadLookAngle = 14;
}

/** Walks the cat to the foot of a letter stem (if not already there) and climbs up. */
function initiateWalkAndClimbUp(
  cat: CatNPCState,
  layout: LayoutCache,
  glyphIdx: number,
  destPerch: "top" | "hole",
): boolean {
  const g = layout.glyphs[glyphIdx];
  if (!g) return false;
  if (Math.abs(cat.x - g.climbBaseX) <= 20) {
    return startCatClimb(cat, layout, glyphIdx, destPerch, 1);
  }
  triggerPoseTransition(cat, 0.24);
  cat.mode = "walk";
  cat.targetX = g.climbBaseX;
  cat.facing = g.climbBaseX >= cat.x ? 1 : -1;
  cat.speed = 74 + Math.random() * 24;
  cat.pendingClimbGlyphIdx = glyphIdx;
  cat.pendingClimbDestPerch = destPerch;
  return true;
}

/** Picks an autonomous feline behavior based on whether the cat is on the floor, top cap, or inside a letter hole. */
export function chooseAutonomousNextAction(
  cat: CatNPCState,
  layout: LayoutCache,
): void {
  const floorY = getFloorY(layout.stageHeight);
  const margin = 38;
  const minX = margin;
  const maxX = Math.max(margin + 40, layout.stageWidth - margin);
  const roll = Math.random();

  if (cat.perch === "floor") {
    if (roll < 0.11) {
      startCatStretch(cat);
      return;
    }
    if (roll < 0.24) {
      startCatGroom(cat);
      return;
    }
    if (roll < 0.4) {
      startCatSitFront(cat);
      return;
    }
    if (roll < 0.55) {
      startCatSleep(cat);
      return;
    }
    if (roll < 0.72) {
      const chosenIdx = Math.floor(Math.random() * WORDMARK_LETTERS.length);
      const climbTo: "top" | "hole" = Math.random() < 0.58 ? "top" : "hole";
      if (initiateWalkAndClimbUp(cat, layout, chosenIdx, climbTo)) return;
    } else if (roll < 0.81) {
      const chosenIdx = Math.floor(Math.random() * WORDMARK_LETTERS.length);
      const pt = getCachedPerchPoint(layout, chosenIdx, "top");
      if (pt) {
        startCatJump(cat, pt.x, pt.y, "top", chosenIdx);
        return;
      }
    } else if (roll < 0.88) {
      const holeCandidates = [1, 2, 3, 4, 5, 6, 7, 0];
      const chosenIdx =
        holeCandidates[Math.floor(Math.random() * holeCandidates.length)];
      const pt = getCachedPerchPoint(layout, chosenIdx, "hole");
      if (pt) {
        startCatJump(cat, pt.x, pt.y, "hole", chosenIdx);
        return;
      }
    }

    triggerPoseTransition(cat, 0.26);
    cat.mode = "walk";
    cat.pendingClimbGlyphIdx = -1;
    cat.pendingClimbDestPerch = null;
    const span = maxX - minX;
    let nextX = minX + Math.random() * span;
    if (Math.abs(nextX - cat.x) < 70) {
      nextX = cat.x < layout.stageWidth * 0.5 ? maxX - 30 : minX + 30;
    }
    cat.targetX = Math.max(minX, Math.min(maxX, nextX));
    cat.facing = cat.targetX >= cat.x ? 1 : -1;
    cat.speed = 64 + Math.random() * 28;
    cat.y = floorY;
    return;
  }

  if (cat.perch === "top") {
    if (roll < 0.11) {
      startCatStretch(cat);
      return;
    }
    if (roll < 0.24) {
      startCatGroom(cat);
      return;
    }
    if (roll < 0.42) {
      startCatSitFront(cat);
      return;
    }
    if (roll < 0.58) {
      startCatSleep(cat);
      return;
    }
    if (roll < 0.72) {
      const downTarget: PerchKind = Math.random() < 0.65 ? "floor" : "hole";
      if (startCatClimb(cat, layout, cat.glyphIndex, downTarget, -1)) return;
    }
    if (roll < 0.86) {
      const delta = Math.random() < 0.5 ? 1 : -1;
      const nextIdx = Math.max(
        0,
        Math.min(
          WORDMARK_LETTERS.length - 1,
          cat.glyphIndex + delta * (1 + Math.floor(Math.random() * 2)),
        ),
      );
      if (nextIdx !== cat.glyphIndex) {
        const pt = getCachedPerchPoint(layout, nextIdx, "top");
        if (pt) {
          startCatJump(cat, pt.x, pt.y, "top", nextIdx);
          return;
        }
      }
    }
    if (roll < 0.96) {
      const landX = Math.max(
        minX,
        Math.min(maxX, cat.x + (Math.random() - 0.5) * 200),
      );
      startCatJump(cat, landX, floorY, "floor", -1);
      return;
    }
    startCatSitFront(cat);
    return;
  }

  if (cat.perch === "hole") {
    if (roll < 0.18) {
      startCatGroom(cat);
      return;
    }
    if (roll < 0.36) {
      startCatSitFront(cat);
      return;
    }
    if (roll < 0.52) {
      startCatSleep(cat);
      return;
    }
    if (roll < 0.7) {
      if (startCatClimb(cat, layout, cat.glyphIndex, "top", 1)) return;
    } else if (roll < 0.86) {
      if (startCatClimb(cat, layout, cat.glyphIndex, "floor", -1)) return;
    }
    const landX = Math.max(
      minX,
      Math.min(maxX, cat.x + (Math.random() - 0.5) * 180),
    );
    startCatJump(cat, landX, floorY, "floor", -1);
  }
}
