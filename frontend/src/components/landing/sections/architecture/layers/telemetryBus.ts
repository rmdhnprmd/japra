import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  TorusGeometry,
  type Group,
} from "three";
import {
  COLOR_CACHE,
  makeInstancedAlphaBasicMat,
  makeStandardMat,
  STACK_PALETTE,
  STEP_ACCENT_COLORS,
  type ResourceTracker,
} from "../stackMaterials";
import { createPlinthReticleTexture } from "../stackTextures";
import { createInstanced, DECK_HALF, freezeStatic, SCRATCH_OBJ } from "./deckBase";

/**
 * Builds the single-stage ground 1024px blueprint turntable plinth,
 * outer neon calibration ring, 4 corner alignment pillars, and orbital telemetry packets.
 */
export function buildGroundAndBus(
  root: Group,
  tracker: ResourceTracker,
  maxAnisotropy: number,
): (activeStep: number, time: number, transitionMix: number) => void {
  const plinthY = -0.68;

  // Ground 1024px Swiss blueprint reticle + soft ambient shadow plinth
  const plinthTex = tracker.trackTex(createPlinthReticleTexture(maxAnisotropy));
  const plinthMat = tracker.trackMat(
    new MeshBasicMaterial({
      map: plinthTex,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
    }),
  );
  const plinth = new Mesh(tracker.trackGeo(new PlaneGeometry(4.75, 4.75)), plinthMat);
  plinth.rotation.x = -Math.PI / 2;
  plinth.position.y = plinthY;
  root.add(freezeStatic(plinth));

  // Sub-pedestal mechanical turntable ring linking the plinth to the floating pedestal
  const turntableRingMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.gunmetal,
    roughness: 0.25,
    metalness: 0.82,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0.35,
  });
  const turntableRing = new Mesh(
    tracker.trackGeo(new TorusGeometry(1.42, 0.022, 10, 48)),
    turntableRingMat,
  );
  turntableRing.rotation.x = Math.PI / 2;
  turntableRing.position.y = plinthY + 0.04;
  root.add(freezeStatic(turntableRing));

  // 4 corner vertical architectural calibration guide rails framing the single-stage diorama
  const railOffset = DECK_HALF - 0.24;
  const railTop = 1.48;
  const railBottom = plinthY;
  const railVerts: number[] = [];
  const railCoords: ReadonlyArray<readonly [number, number]> = [
    [-railOffset, -railOffset],
    [railOffset, -railOffset],
    [-railOffset, railOffset],
    [railOffset, railOffset],
  ];
  for (const [rx, rz] of railCoords) {
    const segments = 16;
    for (let s = 0; s < segments; s++) {
      const t0 = s / segments;
      const t1 = (s + 0.5) / segments;
      railVerts.push(
        rx,
        railBottom + (railTop - railBottom) * t0,
        rz,
        rx,
        railBottom + (railTop - railBottom) * t1,
        rz,
      );
    }
  }
  const railGeo = tracker.trackGeo(new BufferGeometry());
  railGeo.setAttribute("position", new Float32BufferAttribute(railVerts, 3));
  const railMat = tracker.trackMat(
    new LineBasicMaterial({
      color: 0x181b22,
      transparent: true,
      opacity: 0.34,
    }),
  );
  root.add(freezeStatic(new LineSegments(railGeo, railMat)));

  // 4 Vertical fiber-optic data conduits at the corners
  const conduitGeo = tracker.trackGeo(new CylinderGeometry(0.012, 0.012, railTop - railBottom, 8));
  const conduitMat = tracker.trackMat(
    new MeshBasicMaterial({
      color: STACK_PALETTE.lavender,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }),
  );
  const conduits = createInstanced(conduitGeo, conduitMat, railCoords.length);
  SCRATCH_OBJ.rotation.set(0, 0, 0);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  const midY = (railTop + railBottom) * 0.5;
  for (let b = 0; b < railCoords.length; b++) {
    SCRATCH_OBJ.position.set(railCoords[b][0], midY, railCoords[b][1]);
    SCRATCH_OBJ.updateMatrix();
    conduits.setMatrixAt(b, SCRATCH_OBJ.matrix);
  }
  conduits.instanceMatrix.needsUpdate = true;
  root.add(freezeStatic(conduits));

  // 8 glowing telemetry data packets streaming along the corner conduits (1 InstancedMesh)
  const packetCount = railCoords.length * 2;
  const packetGeo = tracker.trackGeo(new BoxGeometry(0.075, 0.15, 0.075));
  const packetAlphaArr = new Float32Array(packetCount);
  const packetAlphaAttr = new InstancedBufferAttribute(packetAlphaArr, 1);
  packetAlphaAttr.setUsage(DynamicDrawUsage);
  packetGeo.setAttribute("aAlpha", packetAlphaAttr);

  const packetMat = makeInstancedAlphaBasicMat(tracker);
  const packetInstanced = createInstanced(packetGeo, packetMat, packetCount, true);
  root.add(freezeStatic(packetInstanced));

  const packetX = new Float32Array(packetCount);
  const packetZ = new Float32Array(packetCount);
  const packetPhase = new Float32Array(packetCount);
  const packetSpeed = new Float32Array(packetCount);

  let pIdx = 0;
  for (let b = 0; b < railCoords.length; b++) {
    for (let p = 0; p < 2; p++) {
      packetX[pIdx] = railCoords[b][0];
      packetZ[pIdx] = railCoords[b][1];
      packetPhase[pIdx] = p * 0.5 + b * 0.23;
      packetSpeed[pIdx] = 0.36 + b * 0.05;
      packetInstanced.setColorAt(
        pIdx,
        p === 0 ? COLOR_CACHE.emerald : COLOR_CACHE.lavender,
      );
      pIdx++;
    }
  }
  if (packetInstanced.instanceColor) packetInstanced.instanceColor.needsUpdate = true;

  return (activeStep: number, time: number, transitionMix: number) => {
    const accent = STEP_ACCENT_COLORS[activeStep] ?? STEP_ACCENT_COLORS[0];
    turntableRingMat.emissive.copy(accent);
    turntableRingMat.emissiveIntensity = 0.35 + (1 - transitionMix) * 0.65;
    conduitMat.color.copy(accent);

    const span = railTop - railBottom;
    SCRATCH_OBJ.rotation.set(0, 0, 0);
    for (let i = 0; i < packetCount; i++) {
      const progress = (time * packetSpeed[i] + packetPhase[i]) % 1;
      const py = railBottom + progress * span;
      const edgeFade = Math.min(progress * 5, (1 - progress) * 5, 1);
      const nearPedestal = Math.max(0, 1 - Math.abs(py - 0.15) * 1.1);
      const s = 0.85 + nearPedestal * 0.45;

      SCRATCH_OBJ.position.set(packetX[i], py, packetZ[i]);
      SCRATCH_OBJ.scale.set(s, 0.9 + nearPedestal * 0.35, s);
      SCRATCH_OBJ.updateMatrix();
      packetInstanced.setMatrixAt(i, SCRATCH_OBJ.matrix);
      packetAlphaArr[i] = edgeFade * (0.42 + nearPedestal * 0.58);
    }
    packetInstanced.instanceMatrix.needsUpdate = true;
    packetAlphaAttr.needsUpdate = true;
  };
}
