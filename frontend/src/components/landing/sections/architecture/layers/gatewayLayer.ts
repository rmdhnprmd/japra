import {
  BoxGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  OctahedronGeometry,
  TorusGeometry,
} from "three";
import { COLOR_CACHE, makeStandardMat, STACK_PALETTE, type ResourceTracker } from "../stackMaterials";
import {
  createBaseDeck,
  createEmissiveInstanced,
  createInstanced,
  DECK_TOP_Y,
  freezeStatic,
  REST_EPSILON,
  SCRATCH_COLOR,
  SCRATCH_OBJ,
  type LayerHandle,
  type SharedDeckAssets,
} from "./deckBase";

/** LAYER 1 — Verification & Security Gateway: Rotating Gyroscopic Shield + 24 SoD Gate Array */
export function buildGatewayLayer(tracker: ResourceTracker, shared: SharedDeckAssets): LayerHandle {
  const { group, hitTarget, updateDeck } = createBaseDeck(tracker, "kernel", 1, shared);
  const y0 = DECK_TOP_Y;

  const armorMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianElevated,
    roughness: 0.35,
    metalness: 0.7,
  });
  const ringMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.titanium,
    roughness: 0.24,
    metalness: 0.82,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0,
  });
  const innerRingMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavenderSoft,
    roughness: 0.2,
    metalness: 0.65,
    emissive: STACK_PALETTE.lavenderMid,
    emissiveIntensity: 0.12,
  });

  // 1. Central Cryptographic Idempotency Core (faceted floating crystal + wireframe cage)
  const coreGroup = new Group();
  coreGroup.position.set(0, y0 + 0.34, 0);

  const crystalGeo = tracker.trackGeo(new OctahedronGeometry(0.32, 0));
  const crystalMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavenderDeep,
    roughness: 0.16,
    metalness: 0.45,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0.25,
    flatShading: true,
  });
  const crystal = new Mesh(crystalGeo, crystalMat);

  const cageMat = tracker.trackMat(
    new LineBasicMaterial({ color: STACK_PALETTE.alabaster, transparent: true, opacity: 0.45 }),
  );
  const crystalCage = new LineSegments(tracker.trackGeo(new EdgesGeometry(crystalGeo)), cageMat);
  crystalCage.scale.setScalar(1.18);

  coreGroup.add(freezeStatic(crystal), freezeStatic(crystalCage));
  group.add(coreGroup);

  // 2. Dual Concentric Gyroscopic Security Rings
  const outerRingGroup = new Group();
  outerRingGroup.position.set(0, y0 + 0.16, 0);
  const outerTorus = new Mesh(tracker.trackGeo(new TorusGeometry(0.84, 0.048, 12, 32)), ringMat);
  outerTorus.rotation.x = Math.PI / 2;
  outerRingGroup.add(freezeStatic(outerTorus));

  // 4 cardinal lock clamps on outer ring (1 static InstancedMesh)
  const clampGeo = tracker.trackGeo(new BoxGeometry(0.16, 0.12, 0.22));
  const clamps = createInstanced(clampGeo, armorMat, 4);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    SCRATCH_OBJ.position.set(Math.cos(a) * 0.84, 0.02, Math.sin(a) * 0.84);
    SCRATCH_OBJ.rotation.set(0, -a, 0);
    SCRATCH_OBJ.updateMatrix();
    clamps.setMatrixAt(i, SCRATCH_OBJ.matrix);
  }
  clamps.instanceMatrix.needsUpdate = true;
  outerRingGroup.add(freezeStatic(clamps));
  group.add(outerRingGroup);

  const innerRing = new Mesh(tracker.trackGeo(new TorusGeometry(0.56, 0.026, 10, 28)), innerRingMat);
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.set(0, y0 + 0.28, 0);
  group.add(innerRing);

  // 3. Exactly 24 Separation-of-Duties (SoD) Control Gate Fins in 1 InstancedMesh (24 draw calls -> 1!)
  const finCount = 24;
  const radius = 1.24;
  const finGeo = tracker.trackGeo(new BoxGeometry(0.055, 0.22, 0.14));
  const {
    mesh: finInstanced,
    emissiveArr: finEmissiveArr,
    emissiveAttr: finEmissiveAttr,
  } = createEmissiveInstanced(
    tracker,
    finGeo,
    {
      roughness: 0.3,
      metalness: 0.72,
      emissive: STACK_PALETTE.lavender,
    },
    finCount,
  );
  group.add(freezeStatic(finInstanced));

  // Precompute trig values for the 24 radial gates so zero Math.cos/sin run per fin per frame
  const finAngles = new Float32Array(finCount);
  const finCos = new Float32Array(finCount);
  const finSin = new Float32Array(finCount);
  for (let i = 0; i < finCount; i++) {
    const angle = (i / finCount) * Math.PI * 2;
    finAngles[i] = angle;
    finCos[i] = Math.cos(angle) * radius;
    finSin[i] = Math.sin(angle) * radius;
  }

  const updateFins = (activeMix: number, time: number) => {
    for (let i = 0; i < finCount; i++) {
      const angle = finAngles[i];
      const wave = activeMix > 0 ? 0.5 + 0.5 * Math.sin(angle * 2 - time * 3.6) : 0;
      const hScale = 1 + activeMix * (0.35 * wave + 0.12);

      SCRATCH_OBJ.position.set(finCos[i], y0 + 0.11 * hScale, finSin[i]);
      SCRATCH_OBJ.rotation.set(0, -angle, 0);
      SCRATCH_OBJ.scale.set(1, hScale, 1);
      SCRATCH_OBJ.updateMatrix();
      finInstanced.setMatrixAt(i, SCRATCH_OBJ.matrix);

      SCRATCH_COLOR.copy(COLOR_CACHE.inactiveAccent).lerp(
        COLOR_CACHE.activeAccent,
        activeMix * (0.45 + 0.55 * wave),
      );
      finInstanced.setColorAt(i, SCRATCH_COLOR);
      finEmissiveArr[i] = activeMix * (0.18 + 0.72 * wave);
    }
    finInstanced.instanceMatrix.needsUpdate = true;
    if (finInstanced.instanceColor) finInstanced.instanceColor.needsUpdate = true;
    finEmissiveAttr.needsUpdate = true;
  };
  updateFins(0, 0);

  // 4. 4 Diagonal Checkpoint Bridges anchoring the ring to the corners (1 static InstancedMesh)
  const bridgeGeo = tracker.trackGeo(new BoxGeometry(0.46, 0.07, 0.14));
  const bridges = createInstanced(bridgeGeo, armorMat, 4);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    SCRATCH_OBJ.position.set(Math.cos(a) * 1.48, y0 + 0.035, Math.sin(a) * 1.48);
    SCRATCH_OBJ.rotation.set(0, -a, 0);
    SCRATCH_OBJ.updateMatrix();
    bridges.setMatrixAt(i, SCRATCH_OBJ.matrix);
  }
  bridges.instanceMatrix.needsUpdate = true;
  group.add(freezeStatic(bridges));

  let finsSettledRest = false;

  return {
    kind: "kernel",
    stepIndex: 1,
    group,
    hitTarget,
    update(activeMix, hoverMix, time) {
      updateDeck(activeMix, hoverMix, time);
      const isResting = activeMix < REST_EPSILON && hoverMix < REST_EPSILON;
      const a = isResting ? 0 : activeMix;
      const h = isResting ? 0 : hoverMix;
      const lift = Math.max(a, h * 0.5);

      // Kinetic motion: crystal bobs & spins; gyro rings counter-rotate continuously even when resting
      const speed = 0.28 + a * 0.95;
      coreGroup.rotation.y = time * speed;
      coreGroup.position.y = y0 + 0.34 + Math.sin(time * 2.2) * (0.025 + a * 0.045);

      outerRingGroup.rotation.y = -time * (0.14 + a * 0.42);
      innerRing.rotation.z = time * (0.25 + a * 0.72);
      innerRing.rotation.x = Math.PI / 2 + Math.sin(time * 1.5) * 0.18 * a;

      if (isResting && finsSettledRest) return;
      finsSettledRest = isResting;

      ringMat.color.copy(COLOR_CACHE.inactiveMetal).lerp(COLOR_CACHE.activeMetal, lift);
      ringMat.emissiveIntensity = a * 0.52;
      innerRingMat.emissiveIntensity = 0.12 + a * 0.95;

      crystalMat.emissiveIntensity = 0.22 + a * (0.95 + 0.22 * Math.sin(time * 3.8));
      cageMat.opacity = 0.3 + a * 0.65;

      updateFins(a, time);
    },
  };
}

