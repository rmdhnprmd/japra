import {
  BoxGeometry,
  CylinderGeometry,
  EdgesGeometry,
  Group,
  IcosahedronGeometry,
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
  SCRATCH_COLOR,
  SCRATCH_OBJ,
  type LayerHandle,
  type SharedDeckAssets,
} from "./deckBase";

/**
 * STEP 1 — Verification & Security Gateway (Kinetic Cyber-Mechanical Monolith):
 * "The 24-SoD Astrolabe Vault"
 * - Octagonal Vault Reactor Foundation with 4 Canted Containment Claws
 * - 4-Axis Counter-Rotating Armillary Astrolabe Gyroscope (Meridian, Equatorial, Ecliptic, Verification Halo)
 * - Dual Counter-Rotating Diamond + Icosahedral Cryptographic Core pierced by a vertical Laser Axis Beam
 * - 24 Articulated Radial Iris Hex-Shields that tilt open/shut in a cryptographic wave
 */
export function buildGatewayLayer(tracker: ResourceTracker, shared: SharedDeckAssets): LayerHandle {
  const { group, payloadGroup, hitTarget, updateDeck } = createBaseDeck(
    tracker,
    "kernel",
    1,
    shared,
  );
  const y0 = DECK_TOP_Y;

  const armorMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianElevated,
    roughness: 0.28,
    metalness: 0.8,
  });
  const darkVaultMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianBody,
    roughness: 0.3,
    metalness: 0.84,
  });
  const meridianRingMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavenderSoft,
    roughness: 0.18,
    metalness: 0.88,
    emissive: STACK_PALETTE.lavenderMid,
    emissiveIntensity: 0.48,
  });
  const equatorialRingMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavender,
    roughness: 0.16,
    metalness: 0.76,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0.68,
  });
  const eclipticRingMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavenderMid,
    roughness: 0.18,
    metalness: 0.74,
    emissive: STACK_PALETTE.lavenderDeep,
    emissiveIntensity: 0.62,
  });
  const emeraldHaloMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.emerald,
    roughness: 0.16,
    metalness: 0.68,
    emissive: STACK_PALETTE.emerald,
    emissiveIntensity: 0.88,
  });
  const wireMat = tracker.trackMat(
    new LineBasicMaterial({ color: STACK_PALETTE.alabaster, transparent: true, opacity: 0.85 }),
  );

  // 1. Octagonal Vault Reactor Foundation & 4 Inward-Canted Containment Pylon Claws
  const baseRingGeo = tracker.trackGeo(new CylinderGeometry(1.04, 1.2, 0.14, 8));
  const baseRing = new Mesh(baseRingGeo, darkVaultMat);
  baseRing.position.set(0, y0 + 0.07, 0);
  const baseRingEdges = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(baseRingGeo)),
    wireMat,
  );
  baseRingEdges.position.copy(baseRing.position);

  const floorRuneTorus = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.84, 0.026, 10, 40)),
    equatorialRingMat,
  );
  floorRuneTorus.rotation.x = Math.PI / 2;
  floorRuneTorus.position.set(0, y0 + 0.15, 0);

  // 4 Canted Containment Claws framing the floating astrolabe sphere
  const clawGeo = tracker.trackGeo(new BoxGeometry(0.16, 0.82, 0.24));
  const claws = createInstanced(clawGeo, armorMat, 4);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    SCRATCH_OBJ.position.set(Math.cos(a) * 1.04, y0 + 0.42, Math.sin(a) * 1.04);
    SCRATCH_OBJ.rotation.set(0, -a, 0.32);
    SCRATCH_OBJ.updateMatrix();
    claws.setMatrixAt(i, SCRATCH_OBJ.matrix);
  }
  claws.instanceMatrix.needsUpdate = true;

  // Vertical Laser Verification Axis Beam piercing from reactor floor through astrolabe apex
  const axisLaser = new Mesh(
    tracker.trackGeo(new CylinderGeometry(0.022, 0.022, 1.38, 12)),
    emeraldHaloMat,
  );
  axisLaser.position.set(0, y0 + 0.72, 0);

  payloadGroup.add(
    freezeStatic(baseRing),
    freezeStatic(baseRingEdges),
    freezeStatic(floorRuneTorus),
    freezeStatic(claws),
    freezeStatic(axisLaser),
  );

  // 2. Dual Counter-Rotating Diamond & Icosahedral Cryptographic Core (center Y = y0 + 0.76)
  const coreCenterY = y0 + 0.76;
  const outerCoreGroup = new Group();
  outerCoreGroup.position.set(0, coreCenterY, 0);

  const crystalGeo = tracker.trackGeo(new OctahedronGeometry(0.38, 0));
  const crystalMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavender,
    roughness: 0.12,
    metalness: 0.56,
    emissive: STACK_PALETTE.lavenderMid,
    emissiveIntensity: 0.84,
    flatShading: true,
  });
  const crystal = new Mesh(crystalGeo, crystalMat);

  const crystalCage = new LineSegments(tracker.trackGeo(new EdgesGeometry(crystalGeo)), wireMat);
  crystalCage.scale.setScalar(1.28);
  outerCoreGroup.add(freezeStatic(crystal), freezeStatic(crystalCage));

  const innerNucleus = new Mesh(
    tracker.trackGeo(new IcosahedronGeometry(0.21, 0)),
    emeraldHaloMat,
  );
  innerNucleus.position.set(0, coreCenterY, 0);

  payloadGroup.add(outerCoreGroup, innerNucleus);

  // 3. 4-Axis Counter-Rotating Armillary Astrolabe Gimbals
  // Gimbal 1: Outer Vertical Meridian Ring + 8 Degree Notches
  const gimbal1 = new Group();
  gimbal1.position.set(0, coreCenterY, 0);
  const ring1 = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.94, 0.044, 14, 48)),
    meridianRingMat,
  );
  gimbal1.add(freezeStatic(ring1));

  const notchGeo = tracker.trackGeo(new BoxGeometry(0.12, 0.12, 0.16));
  const notches = createInstanced(notchGeo, armorMat, 8);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    SCRATCH_OBJ.position.set(Math.cos(a) * 0.94, Math.sin(a) * 0.94, 0);
    SCRATCH_OBJ.rotation.set(0, 0, a);
    SCRATCH_OBJ.updateMatrix();
    notches.setMatrixAt(i, SCRATCH_OBJ.matrix);
  }
  notches.instanceMatrix.needsUpdate = true;
  gimbal1.add(freezeStatic(notches));

  // Gimbal 2: Equatorial Gyroscope Ring
  const gimbal2 = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.78, 0.036, 14, 44)),
    equatorialRingMat,
  );
  gimbal2.position.set(0, coreCenterY, 0);

  // Gimbal 3: Diagonal Ecliptic Idempotency Track
  const gimbal3 = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.63, 0.03, 12, 40)),
    eclipticRingMat,
  );
  gimbal3.position.set(0, coreCenterY, 0);

  // Gimbal 4: High-Speed Inner Mint-Emerald Verification Halo
  const gimbal4 = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.48, 0.024, 12, 36)),
    emeraldHaloMat,
  );
  gimbal4.position.set(0, coreCenterY, 0);

  payloadGroup.add(gimbal1, gimbal2, gimbal3, gimbal4);

  // 4. 24 Articulated Radial SoD Iris Vault Shields (InstancedMesh armor + glowing crests)
  const shieldCount = 24;
  const baseRadius = 1.38;
  const shieldBodyGeo = tracker.trackGeo(new BoxGeometry(0.08, 0.48, 0.22));
  const shieldCrestGeo = tracker.trackGeo(new BoxGeometry(0.095, 0.11, 0.24));

  const shieldBodies = createInstanced(shieldBodyGeo, armorMat, shieldCount, true);
  const {
    mesh: shieldCrests,
    emissiveArr: crestEmissiveArr,
    emissiveAttr: crestEmissiveAttr,
  } = createEmissiveInstanced(
    tracker,
    shieldCrestGeo,
    {
      roughness: 0.2,
      metalness: 0.72,
      emissive: STACK_PALETTE.lavender,
    },
    shieldCount,
  );
  payloadGroup.add(freezeStatic(shieldBodies), freezeStatic(shieldCrests));

  const shieldAngles = new Float32Array(shieldCount);
  const shieldCos = new Float32Array(shieldCount);
  const shieldSin = new Float32Array(shieldCount);
  for (let i = 0; i < shieldCount; i++) {
    const angle = (i / shieldCount) * Math.PI * 2;
    shieldAngles[i] = angle;
    shieldCos[i] = Math.cos(angle);
    shieldSin[i] = Math.sin(angle);
  }

  const updateIrisShields = (activeMix: number, time: number) => {
    for (let i = 0; i < shieldCount; i++) {
      const angle = shieldAngles[i];
      // Two counter-propagating harmonic waves creating an iris vault opening/closing ripple
      const wave = 0.5 + 0.5 * Math.sin(angle * 3 - time * 3.6);
      const r = baseRadius + activeMix * (wave - 0.5) * 0.12;
      const tilt = activeMix * (0.28 - wave * 0.46);
      const liftY = y0 + 0.26 + activeMix * wave * 0.16;

      SCRATCH_OBJ.position.set(shieldCos[i] * r, liftY, shieldSin[i] * r);
      SCRATCH_OBJ.rotation.set(0, -angle, tilt);
      SCRATCH_OBJ.scale.set(1, 0.85 + activeMix * wave * 0.35, 1);
      SCRATCH_OBJ.updateMatrix();
      shieldBodies.setMatrixAt(i, SCRATCH_OBJ.matrix);

      SCRATCH_OBJ.position.set(
        shieldCos[i] * (r - Math.sin(tilt) * 0.24),
        liftY + 0.26,
        shieldSin[i] * (r - Math.sin(tilt) * 0.24),
      );
      SCRATCH_OBJ.scale.set(1, 1, 1);
      SCRATCH_OBJ.updateMatrix();
      shieldCrests.setMatrixAt(i, SCRATCH_OBJ.matrix);

      // Deep Lavender -> Nebula Lavender -> Mint-Emerald verification lock
      SCRATCH_COLOR.copy(COLOR_CACHE.lavenderDeep)
        .lerp(COLOR_CACHE.lavender, wave)
        .lerp(COLOR_CACHE.emerald, wave > 0.82 ? (wave - 0.82) * 5.2 : 0);
      shieldCrests.setColorAt(i, SCRATCH_COLOR);
      crestEmissiveArr[i] = 0.32 + activeMix * (0.38 + 0.92 * wave);
    }
    shieldBodies.instanceMatrix.needsUpdate = true;
    shieldCrests.instanceMatrix.needsUpdate = true;
    if (shieldCrests.instanceColor) shieldCrests.instanceColor.needsUpdate = true;
    crestEmissiveAttr.needsUpdate = true;
  };
  updateIrisShields(1, 0);

  return {
    kind: "kernel",
    stepIndex: 1,
    group,
    payloadGroup,
    hitTarget,
    update(activeMix, hoverMix, time) {
      updateDeck(activeMix, hoverMix, time);
      const a = Math.max(0.25, activeMix);
      const h = hoverMix;

      // Counter-rotating cryptographic core & inner icosahedron
      outerCoreGroup.rotation.y = time * 1.25;
      outerCoreGroup.rotation.z = Math.sin(time * 1.7) * 0.22;
      innerNucleus.rotation.y = -time * 1.95;
      innerNucleus.rotation.x = time * 1.1;

      // 4-Axis Armillary Astrolabe rotation
      gimbal1.rotation.y = -time * 0.55;
      gimbal1.rotation.x = Math.sin(time * 0.9) * 0.18;

      gimbal2.rotation.x = Math.PI / 2 + Math.sin(time * 1.4) * 0.38;
      gimbal2.rotation.y = time * 0.82;

      gimbal3.rotation.x = Math.PI / 4 + time * 0.95;
      gimbal3.rotation.z = -time * 0.68;

      gimbal4.rotation.y = time * 1.65;
      gimbal4.rotation.x = -time * 1.25;

      meridianRingMat.emissiveIntensity = 0.48 * a + h * 0.3;
      equatorialRingMat.emissiveIntensity = 0.68 * a + h * 0.3;
      eclipticRingMat.emissiveIntensity = 0.62 * a + h * 0.25;
      emeraldHaloMat.emissiveIntensity = 0.85 * a + 0.28 * Math.sin(time * 4.2);
      crystalMat.emissiveIntensity = 0.8 + 0.35 * Math.sin(time * 3.8) + h * 0.25;
      wireMat.opacity = 0.76 + h * 0.22;

      updateIrisShields(a, time);
    },
  };
}
