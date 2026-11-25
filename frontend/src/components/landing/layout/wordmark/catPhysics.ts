import {
  chooseAutonomousNextAction,
  getCachedPerchPoint,
  getFloorY,
  startCatClimb,
  startCatJump,
  startCatSitFront,
  startCatSleep,
  triggerPoseTransition,
} from "./catActions";
import {
  WORDMARK_LETTERS,
  type CatNPCState,
  type LayoutCache,
} from "./wordmarkTypes";

function settleAfterArrival(cat: CatNPCState, sitProb: number, sleepThreshold: number, idleMin: number, idleSpan: number): void {
  const roll = Math.random();
  if (roll < sitProb) {
    startCatSitFront(cat);
  } else if (roll < sleepThreshold) {
    startCatSleep(cat);
  } else {
    cat.mode = "idle";
    cat.modeTimer = idleMin + Math.random() * idleSpan;
  }
}

/** Advances NPC cat kinematics, continuous pose blends, timers, and autonomous AI by `dt` seconds. */
export function updateCatPhysicsAndAI(
  cat: CatNPCState,
  layout: LayoutCache,
  pointerPxX: number,
  pointerPxY: number,
  reducedMotion: boolean,
  dt: number,
): void {
  const { stageWidth, stageHeight } = layout;
  const floorY = getFloorY(stageHeight);
  const minX = 36;
  const maxX = Math.max(minX + 40, stageWidth - 36);

  if (
    (cat.perch === "top" || cat.perch === "hole") &&
    cat.glyphIndex >= 0 &&
    cat.mode !== "jump" &&
    cat.mode !== "crouch" &&
    cat.mode !== "climb"
  ) {
    const anchorPt = getCachedPerchPoint(layout, cat.glyphIndex, cat.perch);
    if (anchorPt) {
      cat.x = anchorPt.x;
      cat.y = anchorPt.y;
    }
  } else if (
    cat.perch === "floor" &&
    cat.mode !== "jump" &&
    cat.mode !== "crouch" &&
    cat.mode !== "climb"
  ) {
    cat.y = floorY;
    cat.x = Math.max(minX, Math.min(maxX, cat.x));
  }

  cat.headLookAngle +=
    (cat.targetHeadLookAngle - cat.headLookAngle) * Math.min(1, dt * 8);
  cat.breathePhase += dt * 2.6;
  cat.tailPhase += dt * (cat.mode === "run" ? 13 : 3.4);

  // Continuous Pose-to-Pose Transition Interpolation
  const targetSleepBlend =
    cat.mode === "sleep" || (cat.perch === "hole" && cat.mode === "idle") ? 1 : 0;
  const sleepRate =
    cat.mode === "run" || cat.mode === "jump" || cat.mode === "crouch" ? 14 : 6.2;
  cat.sleepBlend +=
    (targetSleepBlend - cat.sleepBlend) * Math.min(1, dt * sleepRate);
  if (Math.abs(targetSleepBlend - cat.sleepBlend) < 0.003) {
    cat.sleepBlend = targetSleepBlend;
  }

  const targetFrontBlend = cat.mode === "sit_front" ? 1 : 0;
  const frontRate =
    cat.mode === "run" || cat.mode === "jump" || cat.mode === "crouch" ? 15 : 6.8;
  cat.frontSitBlend +=
    (targetFrontBlend - cat.frontSitBlend) * Math.min(1, dt * frontRate);
  if (Math.abs(targetFrontBlend - cat.frontSitBlend) < 0.003) {
    cat.frontSitBlend = targetFrontBlend;
  }

  const turnRate = cat.mode === "run" ? 20 : 12.5;
  cat.facingScale += (cat.facing - cat.facingScale) * Math.min(1, dt * turnRate);
  if (Math.abs(cat.facing - cat.facingScale) < 0.01) {
    cat.facingScale = cat.facing;
  }

  if (cat.poseTransitionTimer > 0) {
    cat.poseTransitionTimer = Math.max(0, cat.poseTransitionTimer - dt);
  }
  if (cat.alertTimer > 0) {
    cat.alertTimer = Math.max(0, cat.alertTimer - dt);
  }
  if (cat.landSquashTimer > 0) {
    cat.landSquashTimer = Math.max(0, cat.landSquashTimer - dt);
  }

  cat.blinkTimer -= dt;
  if (cat.blinkTimer <= 0) {
    if (cat.isBlinking) {
      cat.isBlinking = false;
      cat.blinkTimer = 2.4 + Math.random() * 3.2;
    } else {
      cat.isBlinking = true;
      cat.blinkTimer = 0.13;
    }
  }

  if (reducedMotion) return;

  if (cat.mode === "idle" || cat.mode === "sit_front" || cat.mode === "sleep") {
    cat.vx = 0;
    cat.modeTimer -= dt;
    if (cat.mode === "sit_front" && Math.random() < dt * 0.75) {
      cat.targetHeadLookAngle = (Math.random() - 0.5) * 18;
    }
    if (cat.modeTimer <= 0) {
      chooseAutonomousNextAction(cat, layout);
    }
    return;
  }

  if (cat.mode === "stretch") {
    cat.stretchElapsed += dt;
    if (cat.stretchElapsed >= cat.stretchDuration) {
      triggerPoseTransition(cat, 0.22);
      cat.mode = "idle";
      cat.modeTimer = 0.25;
    }
    return;
  }

  if (cat.mode === "groom") {
    cat.groomElapsed += dt;
    if (cat.groomElapsed >= cat.groomDuration) {
      triggerPoseTransition(cat, 0.24);
      cat.mode = "idle";
      cat.targetHeadLookAngle = 0;
      cat.modeTimer = 0.6 + Math.random() * 0.9;
    }
    return;
  }

  if (cat.mode === "climb") {
    cat.climbElapsed += dt;
    cat.climbCycle += dt * 15.5;

    const p = Math.min(1, cat.climbElapsed / Math.max(0.25, cat.climbDuration));
    if (p >= 1) {
      cat.x = cat.climbEndX;
      cat.y = cat.climbEndY;
      cat.perch = cat.nextPerch;
      cat.glyphIndex = cat.nextGlyphIndex;
      cat.landSquashTimer = 0.14;
      cat.targetHeadLookAngle = 0;
      settleAfterArrival(cat, 0.42, 0.74, 1.2, 1.6);
      return;
    }

    const inv = 1 - p;
    const bx =
      inv * inv * cat.climbStartX +
      2 * inv * p * cat.climbMidX +
      p * p * cat.climbEndX;
    const by =
      inv * inv * cat.climbStartY +
      2 * inv * p * cat.climbMidY +
      p * p * cat.climbEndY;
    const climbPulse = Math.sin(cat.climbCycle * 2) * 0.9;
    cat.x = bx;
    cat.y = by - climbPulse * cat.climbDir;
    return;
  }

  if (cat.mode === "walk" || cat.mode === "run") {
    const dx = cat.targetX - cat.x;
    const dir = dx >= 0 ? 1 : -1;
    cat.facing = dir;
    const distRem = Math.abs(dx);

    const slowDownRadius = cat.mode === "run" ? 58 : 34;
    const arrivalFactor = Math.min(1, Math.max(0.22, distRem / slowDownRadius));
    const desiredVx = dir * cat.speed * arrivalFactor;
    const accelRate = cat.mode === "run" ? 14 : 9;
    cat.vx += (desiredVx - cat.vx) * Math.min(1, dt * accelRate);

    const step = cat.vx * dt;
    const actualSpeed = Math.abs(cat.vx);
    cat.walkCycle +=
      dt *
      (cat.mode === "run"
        ? 18 * Math.max(0.55, actualSpeed / Math.max(1, cat.speed))
        : 11.5 * Math.max(0.45, actualSpeed / Math.max(1, cat.speed)));

    if (distRem <= Math.max(2.5, Math.abs(step))) {
      cat.x = cat.targetX;
      cat.vx = 0;

      if (
        cat.pendingClimbGlyphIdx >= 0 &&
        cat.pendingClimbDestPerch &&
        startCatClimb(cat, layout, cat.pendingClimbGlyphIdx, cat.pendingClimbDestPerch, 1)
      ) {
        return;
      }

      if (cat.mode === "run" && Math.random() < 0.68) {
        const kind: "hole" | "top" = Math.random() < 0.5 ? "hole" : "top";
        let bestIdx = Math.floor(Math.random() * WORDMARK_LETTERS.length);
        let bestDist = -1;
        for (let i = 0; i < WORDMARK_LETTERS.length; i++) {
          const pt = getCachedPerchPoint(layout, i, kind);
          if (!pt) continue;
          const dMouse = Math.hypot(pt.x - pointerPxX, pt.y - pointerPxY);
          if (dMouse > bestDist) {
            bestDist = dMouse;
            bestIdx = i;
          }
        }
        const g = layout.glyphs[bestIdx];
        if (g && Math.abs(cat.x - g.climbBaseX) < 65) {
          startCatClimb(cat, layout, bestIdx, kind, 1);
        } else {
          const pt = getCachedPerchPoint(layout, bestIdx, kind);
          if (pt) {
            startCatJump(cat, pt.x, pt.y, kind, bestIdx, true);
          } else {
            cat.mode = "idle";
            cat.modeTimer = 0.9 + Math.random() * 1.4;
          }
        }
      } else {
        settleAfterArrival(cat, 0.38, 0.68, 0.8, 1.5);
      }
    } else {
      cat.x += step;
    }
    return;
  }

  if (cat.mode === "crouch") {
    cat.modeTimer -= dt;
    if (cat.modeTimer <= 0) {
      cat.mode = "jump";
      cat.jumpElapsed = 0;
    }
    return;
  }

  if (cat.mode === "jump") {
    cat.jumpElapsed += dt;
    if (cat.jumpElapsed >= cat.jumpDuration) {
      cat.x = cat.jumpEndX;
      cat.y = cat.jumpEndY;
      cat.vx = 0;
      cat.vy = 0;
      cat.perch = cat.nextPerch;
      cat.glyphIndex = cat.nextGlyphIndex;
      cat.landSquashTimer = 0.18;
      cat.targetHeadLookAngle = 0;
      settleAfterArrival(cat, 0.42, 0.75, 1.1, 1.7);
    } else {
      const t = cat.jumpElapsed;
      cat.x = cat.jumpStartX + cat.jumpVx * t;
      cat.y = cat.jumpStartY + cat.jumpVy0 * t + 0.5 * cat.jumpGravity * t * t;
      cat.vx = cat.jumpVx;
      cat.vy = cat.jumpVy0 + cat.jumpGravity * t;
    }
  }
}

