import { computeSidePoseParams } from "./catPoseKinematics";
import type {
  CatDomDirtyCache,
  CatDomElements,
  CatNPCState,
  GlyphOffset,
} from "./wordmarkTypes";

/** Resolves all animated SVG/DOM elements inside the cat sprite root once on mount. */
export function resolveCatDomElements(root: HTMLDivElement): CatDomElements {
  const q = <T extends Element>(part: string): T | null =>
    root.querySelector<T>(`[data-cat-part="${part}"]`);

  return {
    root,
    bodyGroup: q<SVGGElement>("bodyGroup"),
    shadow: q<SVGEllipseElement>("shadow"),
    tail: q<SVGPathElement>("tail"),
    torso: q<SVGPathElement>("torso"),
    collar: q<SVGPathElement>("collar"),
    bell: q<SVGCircleElement>("bell"),
    legFL: q<SVGPathElement>("legFL"),
    legFR: q<SVGPathElement>("legFR"),
    legBL: q<SVGPathElement>("legBL"),
    legBR: q<SVGPathElement>("legBR"),
    headGroup: q<SVGGElement>("headGroup"),
    earL: q<SVGPolygonElement>("earL"),
    earR: q<SVGPolygonElement>("earR"),
    eyes: q<SVGGElement>("eyes"),
    tongue: q<SVGPathElement>("tongue"),
    loafPaws: q<SVGGElement>("loafPaws"),
    sideProfileGroup: q<SVGGElement>("sideProfileGroup"),
    frontSitGroup: q<SVGGElement>("frontSitGroup"),
    frontBody: q<SVGPathElement>("frontBody"),
    frontTail: q<SVGPathElement>("frontTail"),
    frontHeadGroup: q<SVGGElement>("frontHeadGroup"),
    frontEyes: q<SVGGElement>("frontEyes"),
    badge: q<HTMLSpanElement>("badge"),
  };
}

function updateLimbPath(
  el: SVGPathElement | null,
  dirty: CatDomDirtyCache,
  cacheKey: "legFLD" | "legFRD" | "legBRD" | "legBLD",
  jointX: number,
  jointY: number,
  pawX: number,
  pawY: number,
  bendAmount: number,
): void {
  if (!el) return;
  const midX = (jointX + pawX) * 0.5 + bendAmount;
  const midY = (jointY + pawY) * 0.5;
  const nextD = `M ${jointX.toFixed(1)} ${jointY.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${pawX.toFixed(1)} ${pawY.toFixed(1)}`;
  if (dirty[cacheKey] !== nextD) {
    dirty[cacheKey] = nextD;
    el.setAttribute("d", nextD);
  }
}

function renderFrontSitCatDOM(
  cat: CatNPCState,
  els: CatDomElements,
  dirty: CatDomDirtyCache,
  root: HTMLDivElement,
  transImpulse: number,
  pivotSqueezeX: number,
  pivotDipY: number,
): void {
  const breathe = Math.sin(cat.breathePhase) * 0.55;
  const wag = Math.sin(cat.tailPhase * 0.85);
  const settleDip = pivotDipY + transImpulse * 1.8;

  const nextRootTransform = `translate3d(${(cat.renderX - 28).toFixed(1)}px, ${(cat.renderY - 38 + settleDip * 0.45).toFixed(1)}px, 0)`;
  if (dirty.rootTransform !== nextRootTransform) {
    dirty.rootTransform = nextRootTransform;
    root.style.transform = nextRootTransform;
  }

  const nextBodyTransform =
    pivotSqueezeX < 0.995 || settleDip > 0.05
      ? `translate(28 36) scale(${pivotSqueezeX.toFixed(2)} ${(1 - settleDip * 0.015).toFixed(2)}) translate(-28 -36)`
      : "";
  if (dirty.bodyTransform !== nextBodyTransform) {
    dirty.bodyTransform = nextBodyTransform;
    els.bodyGroup?.setAttribute("transform", nextBodyTransform);
  }

  if (els.shadow) {
    const nextRx = (
      (10.8 + breathe * 0.4) *
      (0.75 + 0.25 * pivotSqueezeX)
    ).toFixed(1);
    if (dirty.shadowRx !== nextRx) {
      dirty.shadowRx = nextRx;
      els.shadow.setAttribute("rx", nextRx);
    }
    if (dirty.shadowOpacity !== "0.26") {
      dirty.shadowOpacity = "0.26";
      els.shadow.setAttribute("opacity", "0.26");
    }
  }

  if (els.frontBody) {
    const topY = (19.6 - breathe * 0.55 + settleDip * 0.4).toFixed(1);
    const sideW = 9.6 + breathe * 0.35 + settleDip * 0.18;
    const leftX = (28 - sideW).toFixed(1);
    const rightX = (28 + sideW).toFixed(1);
    const nextFrontBodyD =
      `M 22.2 ${topY} Q 28 ${(18.2 - breathe * 0.6 + settleDip * 0.4).toFixed(1)} 33.8 ${topY} ` +
      `C 37.5 23.5, ${rightX} 29.8, 36.2 35.8 ` +
      `Q 28 37.2 19.8 35.8 ` +
      `C ${leftX} 29.8, 18.5 23.5, 22.2 ${topY} Z`;
    if (dirty.frontBodyD !== nextFrontBodyD) {
      dirty.frontBodyD = nextFrontBodyD;
      els.frontBody.setAttribute("d", nextFrontBodyD);
    }
  }

  if (els.frontTail) {
    const tipX = 42.5 + wag * 2.4;
    const tipY = 33.2 - Math.abs(wag) * 1.6;
    const nextFrontTailD = `M 34.5 34.8 C 39.2 36.4, 42.8 35.8, ${tipX.toFixed(1)} ${tipY.toFixed(1)}`;
    if (dirty.frontTailD !== nextFrontTailD) {
      dirty.frontTailD = nextFrontTailD;
      els.frontTail.setAttribute("d", nextFrontTailD);
    }
  }

  if (els.frontHeadGroup) {
    const tilt = (cat.headLookAngle * 0.55).toFixed(1);
    const hy = (-breathe * 0.45 + settleDip * 0.55).toFixed(1);
    const nextFrontHeadT = `translate(0 ${hy}) translate(28 14.5) rotate(${tilt}) translate(-28 -14.5)`;
    if (dirty.frontHeadTransform !== nextFrontHeadT) {
      dirty.frontHeadTransform = nextFrontHeadT;
      els.frontHeadGroup.setAttribute("transform", nextFrontHeadT);
    }
  }

  const fClosed = cat.isBlinking || transImpulse > 0.55;
  if (dirty.frontEyesClosed !== fClosed) {
    dirty.frontEyesClosed = fClosed;
    els.frontEyes?.setAttribute(
      "transform",
      fClosed ? "translate(0 14.6) scale(1 0.14) translate(0 -14.6)" : "",
    );
  }

  const showAlert = cat.alertTimer > 0;
  if (dirty.badgeVisible !== showAlert) {
    dirty.badgeVisible = showAlert;
    if (els.badge) {
      els.badge.style.opacity = showAlert ? "1" : "0";
    }
  }
}

/** Updates cat SVG attributes and DOM transforms directly with dirty-checking for 60fps zero-rerender output. */
export function renderCatDOM(
  cat: CatNPCState,
  els: CatDomElements | null,
  dirty: CatDomDirtyCache,
  glyphOffsets: GlyphOffset[],
): void {
  const root = els?.root;
  if (!els || !root) return;

  let offsetX = 0;
  let offsetY = 0;
  if (
    ((cat.perch === "top" || cat.perch === "hole") &&
      cat.glyphIndex >= 0 &&
      cat.mode !== "jump") ||
    (cat.mode === "climb" && cat.glyphIndex >= 0)
  ) {
    const gOff = glyphOffsets[cat.glyphIndex];
    if (gOff) {
      offsetX = gOff.shiftX;
      offsetY = gOff.liftY;
    }
  }

  cat.renderX = cat.x + offsetX;
  cat.renderY = cat.y + offsetY;

  const isSleepingOrLoafing =
    cat.mode === "sleep" || (cat.perch === "hole" && cat.mode === "idle");
  const sleepMix = cat.sleepBlend;
  const frontBlend = cat.frontSitBlend;
  const isFrontSitting = frontBlend > 0.5;
  const pivotSqueezeX = 1 - Math.sin(frontBlend * Math.PI) * 0.56;
  const pivotDipY = Math.sin(frontBlend * Math.PI) * 2.4;
  const transProgress =
    cat.poseTransitionTimer > 0 && cat.poseTransitionDuration > 0
      ? 1 - cat.poseTransitionTimer / cat.poseTransitionDuration
      : 1;
  const transImpulse = transProgress < 1 ? Math.sin(transProgress * Math.PI) : 0;

  if (dirty.frontSitActive !== isFrontSitting) {
    dirty.frontSitActive = isFrontSitting;
    if (els.sideProfileGroup) {
      els.sideProfileGroup.style.display = isFrontSitting ? "none" : "";
    }
    if (els.frontSitGroup) {
      els.frontSitGroup.style.display = isFrontSitting ? "" : "none";
    }
  }

  if (isFrontSitting) {
    renderFrontSitCatDOM(
      cat,
      els,
      dirty,
      root,
      transImpulse,
      pivotSqueezeX,
      pivotDipY,
    );
    return;
  }

  const pose = computeSidePoseParams(cat, transImpulse, pivotDipY);

  const nextRootTransform = `translate3d(${(cat.renderX - 28).toFixed(1)}px, ${(cat.renderY - 38 + pose.comBobY).toFixed(1)}px, 0)`;
  if (dirty.rootTransform !== nextRootTransform) {
    dirty.rootTransform = nextRootTransform;
    root.style.transform = nextRootTransform;
  }

  if (els.bodyGroup) {
    const effScaleX = (cat.facingScale * pivotSqueezeX).toFixed(2);
    const nextBodyTransform = `translate(28 24) scale(${effScaleX} 1) rotate(${pose.pitchDeg.toFixed(1)}) translate(-28 -24)`;
    if (dirty.bodyTransform !== nextBodyTransform) {
      dirty.bodyTransform = nextBodyTransform;
      els.bodyGroup.setAttribute("transform", nextBodyTransform);
    }
  }

  if (els.shadow) {
    let nextRx: string;
    let nextOp: string;
    if (cat.mode === "jump" || cat.mode === "climb") {
      const progress =
        cat.mode === "jump"
          ? Math.min(1, cat.jumpElapsed / Math.max(0.2, cat.jumpDuration))
          : Math.min(1, cat.climbElapsed / Math.max(0.25, cat.climbDuration));
      const heightFactor = 1 - Math.sin(progress * Math.PI) * 0.72;
      nextRx = (13 * heightFactor).toFixed(1);
      nextOp = (0.22 * heightFactor).toFixed(2);
    } else {
      nextRx = (13 + pose.bodyStretchX * 0.8).toFixed(1);
      nextOp = "0.24";
    }
    if (dirty.shadowRx !== nextRx) {
      dirty.shadowRx = nextRx;
      els.shadow.setAttribute("rx", nextRx);
    }
    if (dirty.shadowOpacity !== nextOp) {
      dirty.shadowOpacity = nextOp;
      els.shadow.setAttribute("opacity", nextOp);
    }
  }

  const hipX = 18 - pose.bodyStretchX * 0.55;
  const hipY = 24.5 + pose.rearHipDrop;
  const shoulderX = 35.5 + pose.bodyStretchX * 0.65;
  const shoulderY = 24.5 + pose.frontShoulderDrop;

  if (els.torso) {
    const backTopX = hipX - 3.2;
    const backTopY = hipY - 4.4;
    const frontTopX = shoulderX + 3.2;
    const frontTopY = shoulderY - 4.4;
    const midX = (hipX + shoulderX) * 0.5;
    const spineCtrlY = (backTopY + frontTopY) * 0.5 - pose.spineArch * 1.75;
    const frontChestX = shoulderX + 4.4;
    const frontChestY = shoulderY + 0.5;
    const frontBottomX = shoulderX + 1.8;
    const frontBottomY = shoulderY + 4.8;
    const backBottomX = hipX - 1.8;
    const backBottomY = hipY + 4.8;
    const bellyCtrlY = (frontBottomY + backBottomY) * 0.5 - pose.spineArch * 0.72;
    const rumpCtrlX = hipX - 5.2;
    const rumpCtrlY = hipY + 0.4;

    const nextTorsoD =
      `M ${backTopX.toFixed(1)} ${backTopY.toFixed(1)} ` +
      `Q ${midX.toFixed(1)} ${spineCtrlY.toFixed(1)} ${frontTopX.toFixed(1)} ${frontTopY.toFixed(1)} ` +
      `Q ${frontChestX.toFixed(1)} ${frontChestY.toFixed(1)} ${frontBottomX.toFixed(1)} ${frontBottomY.toFixed(1)} ` +
      `Q ${midX.toFixed(1)} ${bellyCtrlY.toFixed(1)} ${backBottomX.toFixed(1)} ${backBottomY.toFixed(1)} ` +
      `Q ${rumpCtrlX.toFixed(1)} ${rumpCtrlY.toFixed(1)} ${backTopX.toFixed(1)} ${backTopY.toFixed(1)} Z`;
    if (dirty.torsoD !== nextTorsoD) {
      dirty.torsoD = nextTorsoD;
      els.torso.setAttribute("d", nextTorsoD);
    }
  }

  if (els.collar) {
    const nextCollarD = `M ${(shoulderX - 0.5).toFixed(1)} ${(shoulderY - 3.6).toFixed(1)} L ${(shoulderX + 2.8).toFixed(1)} ${(shoulderY + 2.8).toFixed(1)}`;
    if (dirty.collarD !== nextCollarD) {
      dirty.collarD = nextCollarD;
      els.collar.setAttribute("d", nextCollarD);
    }
  }
  if (els.bell) {
    const nextCx = (shoulderX + 2.8).toFixed(1);
    const nextCy = (shoulderY + 3.8).toFixed(1);
    if (dirty.bellCx !== nextCx) {
      dirty.bellCx = nextCx;
      els.bell.setAttribute("cx", nextCx);
    }
    if (dirty.bellCy !== nextCy) {
      dirty.bellCy = nextCy;
      els.bell.setAttribute("cy", nextCy);
    }
  }

  const fullyTuckedLoaf = sleepMix > 0.92;
  if (dirty.legsHidden !== fullyTuckedLoaf) {
    dirty.legsHidden = fullyTuckedLoaf;
    const op = fullyTuckedLoaf ? "0" : "1";
    els.legFL?.setAttribute("opacity", op);
    els.legFR?.setAttribute("opacity", op);
    els.legBR?.setAttribute("opacity", op);
    els.legBL?.setAttribute("opacity", op);
  }

  if (!fullyTuckedLoaf) {
    const groundY = 37.2;
    const tuckLift = sleepMix * 4.8;
    const frontBend =
      cat.mode === "stretch" && cat.stretchElapsed / cat.stretchDuration < 0.54
        ? 0.4
        : cat.mode === "climb"
          ? 3.2
          : cat.mode === "groom" && cat.groomStyle === "paw"
            ? 4.0
            : 2.2 + sleepMix * 1.8;
    const hindBend =
      cat.mode === "climb"
        ? -3.4
        : cat.mode === "groom"
          ? -4.2
          : -2.6 - sleepMix * 1.8;

    updateLimbPath(
      els.legFL,
      dirty,
      "legFLD",
      shoulderX + 0.8,
      shoulderY + 2.2,
      shoulderX + 1.5 + pose.flPawDx * (1 - sleepMix) - sleepMix * 1.8,
      groundY - pose.flPawLift * (1 - sleepMix) - tuckLift,
      frontBend + pose.flPawLift * 0.35,
    );
    updateLimbPath(
      els.legFR,
      dirty,
      "legFRD",
      shoulderX - 1.4,
      shoulderY + 2.2,
      shoulderX - 0.8 + pose.frPawDx * (1 - sleepMix) - sleepMix * 1.4,
      groundY - pose.frPawLift * (1 - sleepMix) - tuckLift,
      frontBend + pose.frPawLift * 0.35,
    );
    updateLimbPath(
      els.legBR,
      dirty,
      "legBRD",
      hipX + 1.0,
      hipY + 2.2,
      hipX + 0.4 + pose.brPawDx * (1 - sleepMix) + sleepMix * 1.8,
      groundY - pose.brPawLift * (1 - sleepMix) - tuckLift,
      hindBend - pose.brPawLift * 0.3,
    );
    updateLimbPath(
      els.legBL,
      dirty,
      "legBLD",
      hipX - 1.2,
      hipY + 2.2,
      hipX - 1.8 + pose.blPawDx * (1 - sleepMix) + sleepMix * 1.4,
      groundY - pose.blPawLift * (1 - sleepMix) - tuckLift,
      hindBend - pose.blPawLift * 0.3,
    );
  }

  const showLoafPaws = sleepMix > 0.65;
  if (dirty.loafVisible !== showLoafPaws) {
    dirty.loafVisible = showLoafPaws;
    els.loafPaws?.setAttribute("opacity", showLoafPaws ? "1" : "0");
  }

  if (els.tail) {
    const tailRootX = hipX - 2.6;
    const tailRootY = hipY - 2.2;
    const wag = Math.sin(cat.tailPhase);
    const wag2 = Math.cos(cat.tailPhase * 0.75);
    let nextTailD: string;

    if (cat.mode === "climb") {
      const rudder = Math.sin(cat.climbCycle) * 4.2;
      nextTailD = `M ${tailRootX.toFixed(1)} ${tailRootY.toFixed(1)} C ${(tailRootX - 7).toFixed(1)} ${(tailRootY + 2 + rudder * 0.4).toFixed(1)}, ${(tailRootX - 12).toFixed(1)} ${(tailRootY + 4 - rudder * 0.5).toFixed(1)}, ${(tailRootX - 16).toFixed(1)} ${(tailRootY + 3 + rudder).toFixed(1)}`;
    } else if (cat.mode === "stretch") {
      const p = cat.stretchElapsed / cat.stretchDuration;
      if (p < 0.54) {
        nextTailD = `M ${tailRootX.toFixed(1)} ${tailRootY.toFixed(1)} C ${(tailRootX - 5).toFixed(1)} ${(tailRootY - 8).toFixed(1)}, ${(tailRootX - 2).toFixed(1)} ${(tailRootY - 15).toFixed(1)}, ${(tailRootX + 3 + wag * 1.5).toFixed(1)} ${(tailRootY - 16).toFixed(1)}`;
      } else {
        nextTailD = `M ${tailRootX.toFixed(1)} ${tailRootY.toFixed(1)} C ${(tailRootX - 3).toFixed(1)} ${(tailRootY - 7).toFixed(1)}, ${(tailRootX - 4 + wag * 2).toFixed(1)} ${(tailRootY - 13).toFixed(1)}, ${(tailRootX - 2 + wag * 3).toFixed(1)} ${(tailRootY - 17).toFixed(1)}`;
      }
    } else if (cat.mode === "run" || cat.mode === "jump") {
      const waveY = wag * 3.5;
      nextTailD = `M ${tailRootX.toFixed(1)} ${tailRootY.toFixed(1)} C ${(tailRootX - 7).toFixed(1)} ${(tailRootY - 1 + waveY * 0.4).toFixed(1)}, ${(tailRootX - 12).toFixed(1)} ${(tailRootY + 1 - waveY * 0.5).toFixed(1)}, ${(tailRootX - 16).toFixed(1)} ${(tailRootY - 1 + waveY).toFixed(1)}`;
    } else if (cat.mode === "groom" || isSleepingOrLoafing) {
      const sleepWag = cat.mode === "sleep" ? wag * 0.45 : wag * 1.4;
      nextTailD = `M ${tailRootX.toFixed(1)} ${(tailRootY + 2.5).toFixed(1)} C ${(tailRootX - 6).toFixed(1)} ${(tailRootY + 6.5).toFixed(1)}, ${(tailRootX - 11).toFixed(1)} ${(tailRootY + 6.0 + sleepWag).toFixed(1)}, ${(tailRootX - 14.5).toFixed(1)} ${(tailRootY + 3.5 + sleepWag * 1.5).toFixed(1)}`;
    } else {
      nextTailD = `M ${tailRootX.toFixed(1)} ${tailRootY.toFixed(1)} C ${(tailRootX - 6).toFixed(1)} ${(tailRootY - 4).toFixed(1)}, ${(tailRootX - 7 + wag * 2.4).toFixed(1)} ${(tailRootY - 11).toFixed(1)}, ${(tailRootX - 3 + wag * 4.2).toFixed(1)} ${(tailRootY - 14 + wag2 * 1.5).toFixed(1)}`;
    }
    if (dirty.tailD !== nextTailD) {
      dirty.tailD = nextTailD;
      els.tail.setAttribute("d", nextTailD);
    }
  }

  if (els.headGroup) {
    const hx = shoulderX - 35.5 + pose.headOffsetX;
    const hy = shoulderY - 24.5 + pose.headOffsetY;
    const nextHeadTransform = `translate(${hx.toFixed(1)} ${hy.toFixed(1)}) translate(38 16) rotate(${pose.headTiltDeg.toFixed(1)}) translate(-38 -16)`;
    if (dirty.headTransform !== nextHeadTransform) {
      dirty.headTransform = nextHeadTransform;
      els.headGroup.setAttribute("transform", nextHeadTransform);
    }
  }

  const earFlattenQ = Math.round(pose.earFlatten * 20);
  if (dirty.earFlattenQ !== earFlattenQ) {
    dirty.earFlattenQ = earFlattenQ;
    const earTipOffset = pose.earFlatten * 2.6;
    els.earL?.setAttribute(
      "points",
      `32,12.5 ${(33.2 - earTipOffset).toFixed(1)},${(5.2 + pose.earFlatten * 1.8).toFixed(1)} 37.8,11`,
    );
    els.earR?.setAttribute(
      "points",
      `38.2,11 ${(42.5 - earTipOffset * 0.7).toFixed(1)},${(5.2 + pose.earFlatten * 1.8).toFixed(1)} 43.8,13`,
    );
  }

  const closed = cat.isBlinking || pose.forceHappySquint;
  if (dirty.eyesClosed !== closed) {
    dirty.eyesClosed = closed;
    els.eyes?.setAttribute(
      "transform",
      closed ? "translate(0 15.2) scale(1 0.14) translate(0 -15.2)" : "",
    );
  }

  const showTongue = pose.tongueExtend > 0.08;
  if (dirty.tongueVisible !== showTongue) {
    dirty.tongueVisible = showTongue;
    els.tongue?.setAttribute("opacity", showTongue ? "1" : "0");
  }
  if (showTongue && els.tongue) {
    const tx =
      pose.tongueDir === "paw"
        ? 41.2 + pose.tongueExtend * 3.1
        : 39.8 - pose.tongueExtend * 2.4;
    const ty = 19.3 + pose.tongueExtend * 2.6;
    const ctrlX =
      pose.tongueDir === "paw"
        ? 42.4 + pose.tongueExtend * 2.2
        : 39.2 - pose.tongueExtend * 1.8;
    els.tongue.setAttribute(
      "d",
      `M 40.3 19.1 Q ${ctrlX.toFixed(1)} ${(ty + 0.9).toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)} Q ${(ctrlX - 0.6).toFixed(1)} ${(ty - 1.1).toFixed(1)} 41.3 18.8 Z`,
    );
  }

  const showAlert = cat.alertTimer > 0 || cat.mode === "run";
  if (dirty.badgeVisible !== showAlert) {
    dirty.badgeVisible = showAlert;
    if (els.badge) {
      els.badge.style.opacity = showAlert ? "1" : "0";
    }
  }
}
