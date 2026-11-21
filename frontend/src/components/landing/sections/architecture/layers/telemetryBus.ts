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
  type Group,
} from "three";
import {
  COLOR_CACHE,
  makeInstancedAlphaBasicMat,
  STACK_PALETTE,
  type ResourceTracker,
} from "../stackMaterials";
import { createPlinthReticleTexture } from "../stackTextures";
import { createInstanced, DECK_HALF, freezeStatic, SCRATCH_OBJ } from "./deckBase";

/**
 * Builds the ground Swiss blueprint reticle plinth, 4 vertical alignment guide rails,
 * and 3 vertical fiber-optic conduits with 9 instanced telemetry packets.
 */
export function buildGroundAndBus(
  root: Group,
  tracker: ResourceTracker,
  maxAnisotropy: number,
): (activeStep: number, time: number, layerYs: ArrayLike<number>) => void {
  // Ground Swiss blueprint reticle + soft ambient shadow plinth
  const plinthTex = tracker.trackTex(createPlinthReticleTexture(maxAnisotropy));
  const plinthMat = tracker.trackMat(
    new MeshBasicMaterial({
      map: plinthTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  const plinth = new Mesh(tracker.trackGeo(new PlaneGeometry(4.9, 4.9)), plinthMat);
  plinth.rotation.x = -Math.PI / 2;
  plinth.position.y = -2.42;
  root.add(freezeStatic(plinth));

  // 4 ultra-crisp corner vertical architectural alignment guide rails
  const railOffset = DECK_HALF - 0.24;
  const railTop = 2.02;
  const railBottom = -2.4;
  const railVerts: number[] = [];
  const railCoords: ReadonlyArray<readonly [number, number]> = [
    [-railOffset, -railOffset],
    [railOffset, -railOffset],
    [-railOffset, railOffset],
    [railOffset, railOffset],
  ];
  for (const [rx, rz] of railCoords) {
    const segments = 22;
    for (let s = 0; s < segments; s++) {
      const t0 = s / segments;
      const t1 = (s + 0.45) / segments;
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
      color: 0x1e222a,
      transparent: true,
      opacity: 0.26,
    }),
  );
  root.add(freezeStatic(new LineSegments(railGeo, railMat)));

  // Vertical fiber-optic data conduits (3 conduits -> 1 static InstancedMesh)
  const busPositions: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [-1.12, 1.12],
    [1.12, -1.12],
  ];
  const conduitGeo = tracker.trackGeo(new CylinderGeometry(0.012, 0.012, 3.65, 6));
  const conduitMat = tracker.trackMat(
    new MeshBasicMaterial({
      color: STACK_PALETTE.lavender,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  const conduits = createInstanced(conduitGeo, conduitMat, busPositions.length);
  SCRATCH_OBJ.rotation.set(0, 0, 0);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let b = 0; b < busPositions.length; b++) {
    SCRATCH_OBJ.position.set(busPositions[b][0], 0, busPositions[b][1]);
    SCRATCH_OBJ.updateMatrix();
    conduits.setMatrixAt(b, SCRATCH_OBJ.matrix);
  }
  conduits.instanceMatrix.needsUpdate = true;
  root.add(freezeStatic(conduits));

  // 9 glowing telemetry data packets streaming down the 3 conduits (9 draw calls -> 1 InstancedMesh!)
  const packetCount = busPositions.length * 3;
  const packetGeo = tracker.trackGeo(new BoxGeometry(0.085, 0.16, 0.085));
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
  for (let b = 0; b < busPositions.length; b++) {
    for (let p = 0; p < 3; p++) {
      packetX[pIdx] = busPositions[b][0];
      packetZ[pIdx] = busPositions[b][1];
      packetPhase[pIdx] = p / 3 + b * 0.21;
      packetSpeed[pIdx] = 0.26 + b * 0.04;
      packetInstanced.setColorAt(
        pIdx,
        p === 0 ? COLOR_CACHE.alabaster : COLOR_CACHE.activeAccent,
      );
      pIdx++;
    }
  }
  if (packetInstanced.instanceColor) packetInstanced.instanceColor.needsUpdate = true;

  return (activeStep: number, time: number, layerYs: ArrayLike<number>) => {
    const topY = layerYs[0] + 0.18;
    const bottomY = layerYs[3] - 0.12;
    const span = topY - bottomY;
    const activeY = layerYs[activeStep] ?? 0;

    SCRATCH_OBJ.rotation.set(0, 0, 0);
    for (let i = 0; i < packetCount; i++) {
      const progress = (time * packetSpeed[i] + packetPhase[i]) % 1;
      const py = topY - progress * span;

      // Fade smoothly at top/bottom entry/exit and flare as it passes the active layer
      const edgeFade = Math.min(progress * 6, (1 - progress) * 6, 1);
      const nearActive = Math.max(0, 1 - Math.abs(py - activeY) * 1.45);
      const s = 0.85 + nearActive * 0.55;

      SCRATCH_OBJ.position.set(packetX[i], py, packetZ[i]);
      SCRATCH_OBJ.scale.set(s, 0.9 + nearActive * 0.4, s);
      SCRATCH_OBJ.updateMatrix();
      packetInstanced.setMatrixAt(i, SCRATCH_OBJ.matrix);
      packetAlphaArr[i] = edgeFade * (0.45 + nearActive * 0.55);
    }
    packetInstanced.instanceMatrix.needsUpdate = true;
    packetAlphaAttr.needsUpdate = true;
  };
}

