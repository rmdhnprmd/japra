import type { CatNPCState } from "./wordmarkTypes";

export interface SidePoseParams {
  frontShoulderDrop: number;
  rearHipDrop: number;
  spineArch: number;
  bodyStretchX: number;
  pitchDeg: number;
  comBobY: number;
  flPawDx: number;
  flPawLift: number;
  frPawDx: number;
  frPawLift: number;
  blPawDx: number;
  blPawLift: number;
  brPawDx: number;
  brPawLift: number;
  headOffsetX: number;
  headOffsetY: number;
  headTiltDeg: number;
  earFlatten: number;
  forceHappySquint: boolean;
  tongueExtend: number;
  tongueDir: "paw" | "shoulder";
}

/** Computes articulated side-profile posture, paw offsets, and transition blends for the current cat state. */
export function computeSidePoseParams(
  cat: CatNPCState,
  transImpulse: number,
  pivotDipY: number,
): SidePoseParams {
  const pose: SidePoseParams = {
    frontShoulderDrop: 0,
    rearHipDrop: 0,
    spineArch: 0,
    bodyStretchX: 0,
    pitchDeg: 0,
    comBobY: 0,
    flPawDx: 0,
    flPawLift: 0,
    frPawDx: 0,
    frPawLift: 0,
    blPawDx: 0,
    blPawLift: 0,
    brPawDx: 0,
    brPawLift: 0,
    headOffsetX: 0,
    headOffsetY: 0,
    headTiltDeg: cat.headLookAngle,
    earFlatten: 0,
    forceHappySquint: false,
    tongueExtend: 0,
    tongueDir: "paw",
  };

  if (cat.mode === "climb") {
    const p = Math.min(1, Math.max(0, cat.climbElapsed / Math.max(0.25, cat.climbDuration)));
    const c = cat.climbCycle;
    let mountFactor = 1;
    if (p < 0.16) {
      mountFactor = Math.sin((p / 0.16) * (Math.PI * 0.5));
    } else if (p > 0.78) {
      mountFactor = Math.cos(((p - 0.78) / 0.22) * (Math.PI * 0.5));
    }

    pose.pitchDeg = (cat.climbDir === 1 ? -72 : -56) * mountFactor;
    const heave = Math.sin(c * 2);
    pose.spineArch = (2.6 + heave * 2.2) * mountFactor;
    pose.bodyStretchX = (1.8 - heave * 1.6) * mountFactor;
    pose.frontShoulderDrop = 1.6 * mountFactor;
    pose.rearHipDrop = 1.8 * mountFactor;

    const sFL = Math.sin(c);
    const sFR = Math.sin(c + Math.PI);
    const sBR = Math.sin(c + Math.PI * 0.5);
    const sBL = Math.sin(c + Math.PI * 1.5);

    pose.flPawDx = (4.5 + sFL * 5.2) * mountFactor;
    pose.flPawLift = (2.8 + Math.max(0, Math.cos(c)) * 3.8) * mountFactor;
    pose.frPawDx = (4.5 + sFR * 5.2) * mountFactor;
    pose.frPawLift = (2.8 + Math.max(0, Math.cos(c + Math.PI)) * 3.8) * mountFactor;
    pose.brPawDx = (-2.2 + sBR * 4.4) * mountFactor;
    pose.brPawLift = (1.6 + Math.max(0, Math.cos(c + Math.PI * 0.5)) * 3.2) * mountFactor;
    pose.blPawDx = (-2.2 + sBL * 4.4) * mountFactor;
    pose.blPawLift = (1.6 + Math.max(0, Math.cos(c + Math.PI * 1.5)) * 3.2) * mountFactor;

    pose.headOffsetX = 1.6 * mountFactor;
    pose.headOffsetY = -1.2 * mountFactor;
    pose.headTiltDeg = (cat.climbDir === 1 ? -18 : 14) * mountFactor;
    pose.earFlatten = 0.35 * mountFactor;
  } else if (cat.mode === "stretch") {
    const p = Math.min(1, Math.max(0, cat.stretchElapsed / cat.stretchDuration));
    if (p < 0.54) {
      const bow = Math.pow(Math.sin((p / 0.54) * Math.PI), 0.65);
      pose.frontShoulderDrop = 5.4 * bow;
      pose.rearHipDrop = -2.4 * bow;
      pose.spineArch = -4.2 * bow;
      pose.bodyStretchX = 3.8 * bow;
      pose.flPawDx = 8.5 * bow;
      pose.frPawDx = 6.8 * bow;
      pose.blPawDx = -1.5 * bow;
      pose.brPawDx = -1.0 * bow;
      pose.headOffsetX = 2.8 * bow;
      pose.headOffsetY = 5.2 * bow;
      pose.headTiltDeg = -10 * bow;
      pose.earFlatten = 0.5 * bow;
      pose.forceHappySquint = bow > 0.35;
    } else if (p < 0.9) {
      const arch = Math.pow(Math.sin(((p - 0.54) / 0.36) * Math.PI), 0.7);
      pose.frontShoulderDrop = -1.8 * arch;
      pose.rearHipDrop = -2.0 * arch;
      pose.spineArch = 6.8 * arch;
      pose.bodyStretchX = -2.4 * arch;
      pose.flPawDx = -1.8 * arch;
      pose.frPawDx = -1.2 * arch;
      pose.blPawDx = 2.0 * arch;
      pose.brPawDx = 1.4 * arch;
      pose.headOffsetX = -1.2 * arch;
      pose.headOffsetY = 1.6 * arch;
      pose.headTiltDeg = 14 * arch;
      pose.forceHappySquint = arch > 0.45;
    }
  } else if (cat.mode === "groom") {
    const p = Math.min(1, Math.max(0, cat.groomElapsed / Math.max(0.4, cat.groomDuration)));
    let sitEnv = 1;
    if (p < 0.14) {
      sitEnv = Math.sin((p / 0.14) * (Math.PI * 0.5));
    } else if (p > 0.86) {
      sitEnv = Math.cos(((p - 0.86) / 0.14) * (Math.PI * 0.5));
    }

    pose.frontShoulderDrop = -1.2 * sitEnv;
    pose.rearHipDrop = 4.6 * sitEnv;
    pose.spineArch = 2.8 * sitEnv;
    pose.bodyStretchX = -2.6 * sitEnv;
    pose.blPawDx = 2.4 * sitEnv;
    pose.brPawDx = 2.0 * sitEnv;
    pose.frPawDx = -0.6 * sitEnv;

    const lickWave = Math.sin(cat.groomElapsed * 25.5);
    const lickUp = Math.max(0, lickWave);
    pose.tongueExtend = lickUp * sitEnv;
    pose.tongueDir = cat.groomStyle;
    pose.forceHappySquint = sitEnv > 0.35;

    if (cat.groomStyle === "paw") {
      if (p < 0.52) {
        pose.flPawDx = (6.4 + lickWave * 0.8) * sitEnv;
        pose.flPawLift = (13.2 + lickWave * 1.6) * sitEnv;
        pose.headOffsetX = (0.8 + lickUp * 0.7) * sitEnv;
        pose.headOffsetY = (2.4 - lickWave * 1.4) * sitEnv;
        pose.headTiltDeg = (18 - lickWave * 11) * sitEnv;
        pose.earFlatten = 0.25 * sitEnv;
      } else {
        const rubPhase = cat.groomElapsed * 17.5;
        const rubSin = Math.sin(rubPhase);
        const rubCos = Math.cos(rubPhase);
        pose.flPawDx = (6.8 + rubCos * 1.8) * sitEnv;
        pose.flPawLift = (16.2 + rubSin * 3.2) * sitEnv;
        pose.tongueExtend = Math.max(0, rubSin) * 0.35 * sitEnv;
        pose.headOffsetX = (0.4 + rubCos * 0.7) * sitEnv;
        pose.headOffsetY = (1.6 - rubSin * 1.3) * sitEnv;
        pose.headTiltDeg = (12 + rubSin * 10) * sitEnv;
        pose.earFlatten = (0.35 + Math.max(0, rubSin) * 0.45) * sitEnv;
      }
    } else {
      pose.flPawDx = -0.4 * sitEnv;
      pose.flPawLift = 0;
      pose.headOffsetX = (-3.4 - lickWave * 0.9) * sitEnv;
      pose.headOffsetY = (3.4 - lickWave * 1.9) * sitEnv;
      pose.headTiltDeg = (26 - lickWave * 15) * sitEnv;
      pose.earFlatten = (0.3 + lickUp * 0.25) * sitEnv;
      pose.spineArch = (3.4 + lickWave * 0.7) * sitEnv;
    }
  } else if (cat.mode === "crouch") {
    const crouchProgress = 1 - Math.max(0, cat.modeTimer) / 0.25;
    const coil = Math.min(1, crouchProgress * 1.3);
    const wiggle = Math.sin(crouchProgress * Math.PI * 5) * 0.7;

    pose.frontShoulderDrop = 4.6 * coil;
    pose.rearHipDrop = 3.4 * coil + wiggle;
    pose.spineArch = -1.8 * coil;
    pose.bodyStretchX = -1.4 * coil;
    pose.flPawDx = 2.2 * coil;
    pose.frPawDx = 1.4 * coil;
    pose.blPawDx = -3.2 * coil;
    pose.brPawDx = -2.4 * coil;

    const targetDy = cat.jumpEndY - cat.y;
    const targetDx = Math.abs(cat.jumpEndX - cat.x);
    pose.headOffsetY = 3.2 * coil;
    pose.headTiltDeg = Math.max(
      -32,
      Math.min(25, Math.atan2(targetDy, Math.max(25, targetDx)) * (180 / Math.PI) * 0.55),
    );
    pose.earFlatten = 0.65 * coil;
  } else if (cat.mode === "jump") {
    const progress = Math.min(1, cat.jumpElapsed / Math.max(0.2, cat.jumpDuration));
    const speedHoriz = Math.max(65, Math.abs(cat.jumpVx));
    const rawAngle = Math.atan2(cat.vy, speedHoriz) * (180 / Math.PI);
    pose.pitchDeg = Math.max(-44, Math.min(42, rawAngle * 0.72));

    const apexWave = Math.sin(progress * Math.PI);
    pose.spineArch = 4.2 * apexWave;
    pose.bodyStretchX = (1 - apexWave * 0.6) * 3.2;

    const frontReach = progress < 0.5 ? 6.5 : 7.5;
    pose.flPawDx = frontReach;
    pose.frPawDx = frontReach - 1.4;
    pose.flPawLift = (1 - progress * 0.6) * 3.5;
    pose.frPawLift = (1 - progress * 0.6) * 2.5;

    const hindTrail = progress < 0.6 ? -7.5 * (1 - progress * 0.5) : -3.5;
    pose.blPawDx = hindTrail;
    pose.brPawDx = hindTrail + 1.4;
    pose.blPawLift = apexWave * 4.2;
    pose.brPawLift = apexWave * 3.4;

    pose.headOffsetX = 1.8;
    pose.headTiltDeg = -pose.pitchDeg * 0.35;
    pose.earFlatten = 0.4;
  } else if (cat.mode === "run") {
    const c = cat.walkCycle;
    const strideSin = Math.sin(c);
    const strideCos = Math.cos(c);

    pose.spineArch = -strideSin * 3.8;
    pose.bodyStretchX = strideSin * 2.8;
    pose.comBobY = -Math.abs(strideCos) * 2.8;
    pose.frontShoulderDrop = strideCos * 1.4;
    pose.rearHipDrop = -strideCos * 1.4;

    const fPhaseL = c;
    const fPhaseR = c - 0.42;
    pose.flPawDx = Math.sin(fPhaseL) * 7.8;
    pose.flPawLift = Math.max(0, Math.cos(fPhaseL)) * 5.2;
    pose.frPawDx = Math.sin(fPhaseR) * 7.8;
    pose.frPawLift = Math.max(0, Math.cos(fPhaseR)) * 5.2;

    const bPhaseR = c + Math.PI;
    const bPhaseL = c + Math.PI - 0.42;
    pose.brPawDx = Math.sin(bPhaseR) * 7.8;
    pose.brPawLift = Math.max(0, Math.cos(bPhaseR)) * 5.2;
    pose.blPawDx = Math.sin(bPhaseL) * 7.8;
    pose.blPawLift = Math.max(0, Math.cos(bPhaseL)) * 5.2;

    pose.headOffsetX = 2.2 + strideSin * 0.9;
    pose.headOffsetY = 0.8 + strideCos * 1.0;
    pose.earFlatten = 0.75;
  } else if (cat.mode === "walk") {
    const c = cat.walkCycle;
    const speedRatio = Math.min(1, Math.abs(cat.vx) / Math.max(40, cat.speed));
    const stride = 4.8 * speedRatio;
    const lift = 3.2 * speedRatio;

    const pFL = c;
    const pBR = c + Math.PI * 0.5;
    const pFR = c + Math.PI;
    const pBL = c + Math.PI * 1.5;

    pose.flPawDx = Math.sin(pFL) * stride;
    pose.flPawLift = Math.max(0, Math.cos(pFL)) * lift;
    pose.frPawDx = Math.sin(pFR) * stride;
    pose.frPawLift = Math.max(0, Math.cos(pFR)) * lift;
    pose.brPawDx = Math.sin(pBR) * stride;
    pose.brPawLift = Math.max(0, Math.cos(pBR)) * lift;
    pose.blPawDx = Math.sin(pBL) * stride;
    pose.blPawLift = Math.max(0, Math.cos(pBL)) * lift;

    pose.frontShoulderDrop = Math.sin(c * 2) * 0.7 * speedRatio;
    pose.rearHipDrop = Math.cos(c * 2) * 0.6 * speedRatio;
    pose.spineArch = Math.sin(c * 2) * 0.8 * speedRatio;
    pose.headOffsetY = Math.sin(c * 2 - 0.5) * 0.75 * speedRatio;
    pose.headOffsetX = 0.6 * speedRatio;
  } else {
    pose.spineArch = Math.sin(cat.breathePhase) * 0.55;
  }

  // Smoothly blend in sleeping / loafing posture
  const sleepMix = cat.sleepBlend;
  if (sleepMix > 0.005) {
    const breathe = Math.sin(cat.breathePhase) * 0.55;
    pose.frontShoulderDrop += (4.6 - pose.frontShoulderDrop) * sleepMix;
    pose.rearHipDrop += (4.4 - pose.rearHipDrop) * sleepMix;
    pose.bodyStretchX += (-2.4 - pose.bodyStretchX) * sleepMix;
    pose.spineArch += (2.6 + breathe * 1.15 - pose.spineArch) * sleepMix;
    const targetHeadY = cat.mode === "sleep" ? 4.4 : 3.2;
    const targetHeadX = cat.mode === "sleep" ? -1.4 : -0.8;
    pose.headOffsetY += (targetHeadY - pose.headOffsetY) * sleepMix;
    pose.headOffsetX += (targetHeadX - pose.headOffsetX) * sleepMix;
    if (cat.mode === "sleep" || sleepMix > 0.35) {
      pose.headTiltDeg += (16 + breathe * 2.5 - pose.headTiltDeg) * sleepMix;
      pose.earFlatten += (0.38 - pose.earFlatten) * sleepMix;
      if (sleepMix > 0.65 && cat.mode === "sleep") {
        pose.forceHappySquint = true;
      }
    }
  }

  // Pose-to-pose transition weight-shift anticipation
  if (transImpulse > 0.01 && cat.mode !== "jump" && cat.mode !== "climb") {
    pose.frontShoulderDrop += 2.2 * transImpulse;
    pose.rearHipDrop += 1.9 * transImpulse;
    pose.spineArch -= 1.2 * transImpulse;
    pose.headOffsetY += 1.5 * transImpulse;
    pose.earFlatten = Math.min(0.85, pose.earFlatten + 0.25 * transImpulse);
  }

  // Pivot dip when turning into or out of front-facing seated pose
  if (pivotDipY > 0.01) {
    pose.frontShoulderDrop += pivotDipY * 0.85;
    pose.rearHipDrop += pivotDipY * 1.15;
    pose.headOffsetY += pivotDipY * 0.65;
  }

  if (cat.landSquashTimer > 0) {
    const s = Math.sin((cat.landSquashTimer / 0.18) * Math.PI);
    pose.frontShoulderDrop += 4.2 * s;
    pose.rearHipDrop += 3.2 * s;
    pose.spineArch -= 1.8 * s;
    pose.headOffsetY += 2.6 * s;
  }

  return pose;
}

