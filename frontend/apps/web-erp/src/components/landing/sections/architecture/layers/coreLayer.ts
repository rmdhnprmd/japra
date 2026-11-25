import {
  BoxGeometry,
  CylinderGeometry,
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
  SCRATCH_COLOR,
  SCRATCH_OBJ,
  type LayerHandle,
  type SharedDeckAssets,
} from "./deckBase";

/**
 * STEP 2 — Database & Ledger Core (Kinetic Cyber-Mechanical Monolith):
 * "Tri-Core Quantum Ledger Reactor"
 * - Central Glass-Cage Multi-Tenant PostgreSQL Quantum Reactor Tower with 6 Exoskeleton Ribs,
 *   4 Levitating RLS Magnetic Isolation Rings, and a rotating Mint-Emerald Apex Crystal
 * - Ascending Double-Helix of 16 Immutable Double-Entry Journal Blocks (8 Debit + 8 Credit)
 *   linked by 8 Atomic Cross-Reactor Lock Beams (`SELECT ... FOR UPDATE`)
 * - 3 Radial 120°-Symmetric Redis Super-Cache Heatsink Booster Banks
 */
export function buildCoreLayer(tracker: ResourceTracker, shared: SharedDeckAssets): LayerHandle {
  const { group, payloadGroup, hitTarget, updateDeck } = createBaseDeck(
    tracker,
    "core",
    2,
    shared,
  );
  const y0 = DECK_TOP_Y;

  const vaultBodyMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianElevated,
    roughness: 0.26,
    metalness: 0.82,
  });
  const darkRibMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianBody,
    roughness: 0.3,
    metalness: 0.86,
  });
  const lavenderMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavender,
    roughness: 0.18,
    metalness: 0.78,
    emissive: STACK_PALETTE.lavenderMid,
    emissiveIntensity: 0.72,
  });
  const emeraldCoreMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.emerald,
    emissive: STACK_PALETTE.emerald,
    emissiveIntensity: 0.92,
    roughness: 0.15,
  });
  const beamLockMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavenderSoft,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.75,
  });
  const wireMat = tracker.trackMat(
    new LineBasicMaterial({ color: STACK_PALETTE.alabaster, transparent: true, opacity: 0.72 }),
  );

  // 1. Central Quantum PostgreSQL Reactor Tower
  const basePlinthGeo = tracker.trackGeo(new CylinderGeometry(0.68, 0.84, 0.16, 6));
  const basePlinth = new Mesh(basePlinthGeo, darkRibMat);
  basePlinth.position.set(0, y0 + 0.08, 0);
  const basePlinthEdges = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(basePlinthGeo)),
    wireMat,
  );
  basePlinthEdges.position.copy(basePlinth.position);

  // Inner luminous plasma core column
  const plasmaCore = new Mesh(
    tracker.trackGeo(new CylinderGeometry(0.24, 0.24, 1.18, 20)),
    emeraldCoreMat,
  );
  plasmaCore.position.set(0, y0 + 0.72, 0);

  // Outer wireframe glass containment cylinder
  const cageCylGeo = tracker.trackGeo(new CylinderGeometry(0.44, 0.44, 1.18, 12));
  const cageCylWire = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(cageCylGeo)),
    wireMat,
  );
  cageCylWire.position.set(0, y0 + 0.72, 0);

  // 6 Vertical Exoskeleton Structural Ribs around the central reactor
  const ribGeo = tracker.trackGeo(new BoxGeometry(0.075, 1.22, 0.12));
  const ribs = createInstanced(ribGeo, vaultBodyMat, 6);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    SCRATCH_OBJ.position.set(Math.cos(a) * 0.46, y0 + 0.72, Math.sin(a) * 0.46);
    SCRATCH_OBJ.rotation.set(0, -a, 0);
    SCRATCH_OBJ.updateMatrix();
    ribs.setMatrixAt(i, SCRATCH_OBJ.matrix);
  }
  ribs.instanceMatrix.needsUpdate = true;

  // Reactor Crown Cap & Floating Mint-Emerald Apex Diamond
  const crownCap = new Mesh(
    tracker.trackGeo(new CylinderGeometry(0.52, 0.44, 0.1, 6)),
    darkRibMat,
  );
  crownCap.position.set(0, y0 + 1.34, 0);

  const apexGroup = new Group();
  apexGroup.position.set(0, y0 + 1.54, 0);
  const apexGeo = tracker.trackGeo(new OctahedronGeometry(0.18, 0));
  const apexCrystal = new Mesh(apexGeo, emeraldCoreMat);
  const apexCage = new LineSegments(tracker.trackGeo(new EdgesGeometry(apexGeo)), wireMat);
  apexCage.scale.setScalar(1.3);
  apexGroup.add(freezeStatic(apexCrystal), freezeStatic(apexCage));

  // 4 Levitating RLS Magnetic Isolation Rings pulsing vertically along the reactor
  const rlsRingCount = 4;
  const rlsRingGeo = tracker.trackGeo(new TorusGeometry(0.52, 0.028, 10, 32));
  const rlsRings = createInstanced(rlsRingGeo, lavenderMat, rlsRingCount, true);

  payloadGroup.add(
    freezeStatic(basePlinth),
    freezeStatic(basePlinthEdges),
    freezeStatic(plasmaCore),
    freezeStatic(cageCylWire),
    freezeStatic(ribs),
    freezeStatic(crownCap),
    apexGroup,
    freezeStatic(rlsRings),
  );

  // 2. Ascending Double-Helix of 16 Immutable Double-Entry Journal Blocks (8 Debit + 8 Credit Pairs)
  const pairCount = 8;
  const blockCount = pairCount * 2;
  const helixRadius = 1.04;
  const blockGeo = tracker.trackGeo(new BoxGeometry(0.25, 0.13, 0.25));
  const lockBeamGeo = tracker.trackGeo(new BoxGeometry(helixRadius * 1.88, 0.024, 0.024));

  const {
    mesh: helixBlocks,
    emissiveArr: blockEmissiveArr,
    emissiveAttr: blockEmissiveAttr,
  } = createEmissiveInstanced(
    tracker,
    blockGeo,
    {
      roughness: 0.18,
      metalness: 0.68,
      emissive: STACK_PALETTE.lavender,
    },
    blockCount,
  );
  const lockBeams = createInstanced(lockBeamGeo, beamLockMat, pairCount, true);
  payloadGroup.add(freezeStatic(helixBlocks), freezeStatic(lockBeams));

  const updateReactorAndHelix = (activeMix: number, time: number) => {
    // Update 4 RLS isolation rings along central reactor tower
    SCRATCH_OBJ.rotation.set(Math.PI / 2, 0, 0);
    SCRATCH_OBJ.scale.set(1, 1, 1);
    for (let r = 0; r < rlsRingCount; r++) {
      const ry =
        y0 +
        0.3 +
        r * 0.28 +
        activeMix * Math.sin(time * 2.8 - r * 0.9) * 0.055;
      SCRATCH_OBJ.position.set(0, ry, 0);
      SCRATCH_OBJ.updateMatrix();
      rlsRings.setMatrixAt(r, SCRATCH_OBJ.matrix);
    }
    rlsRings.instanceMatrix.needsUpdate = true;

    // Update Double-Helix Debit & Credit Journal Blocks + Cross-Reactor Atomic Lock Beams
    const commitHead = (time * 2.1) % pairCount;
    const baseRotation = time * 0.48;

    for (let p = 0; p < pairCount; p++) {
      const t = p / (pairCount - 1);
      const angleA = baseRotation + t * Math.PI * 1.65;
      const angleB = angleA + Math.PI;
      const dist = Math.min(
        Math.abs(commitHead - p),
        pairCount - Math.abs(commitHead - p),
      );
      const pulse = Math.max(0, 1 - dist * 0.65);
      const hy = y0 + 0.24 + t * 1.04 + activeMix * pulse * 0.04;

      // Strand A: Debit Block (Nebula Lavender -> Alabaster flash on commit)
      const idxA = p * 2;
      SCRATCH_OBJ.position.set(
        Math.cos(angleA) * helixRadius,
        hy,
        Math.sin(angleA) * helixRadius,
      );
      SCRATCH_OBJ.rotation.set(0, -angleA, 0);
      const scaleA = 0.92 + activeMix * pulse * 0.22;
      SCRATCH_OBJ.scale.set(scaleA, scaleA, scaleA);
      SCRATCH_OBJ.updateMatrix();
      helixBlocks.setMatrixAt(idxA, SCRATCH_OBJ.matrix);

      SCRATCH_COLOR.copy(COLOR_CACHE.lavender).lerp(
        COLOR_CACHE.alabaster,
        pulse * 0.55,
      );
      helixBlocks.setColorAt(idxA, SCRATCH_COLOR);
      blockEmissiveArr[idxA] = 0.38 + activeMix * (0.35 + 1.1 * pulse);

      // Strand B: Credit Block (Mint-Emerald -> Alabaster flash on commit)
      const idxB = p * 2 + 1;
      SCRATCH_OBJ.position.set(
        Math.cos(angleB) * helixRadius,
        hy,
        Math.sin(angleB) * helixRadius,
      );
      SCRATCH_OBJ.rotation.set(0, -angleB, 0);
      SCRATCH_OBJ.scale.set(scaleA, scaleA, scaleA);
      SCRATCH_OBJ.updateMatrix();
      helixBlocks.setMatrixAt(idxB, SCRATCH_OBJ.matrix);

      SCRATCH_COLOR.copy(COLOR_CACHE.emerald).lerp(
        COLOR_CACHE.alabaster,
        pulse * 0.55,
      );
      helixBlocks.setColorAt(idxB, SCRATCH_COLOR);
      blockEmissiveArr[idxB] = 0.38 + activeMix * (0.35 + 1.1 * pulse);

      // Horizontal Atomic Lock Beam linking Debit <-> Credit through the reactor
      SCRATCH_OBJ.position.set(0, hy, 0);
      SCRATCH_OBJ.rotation.set(0, -angleA, 0);
      SCRATCH_OBJ.scale.set(1, 1, 1);
      SCRATCH_OBJ.updateMatrix();
      lockBeams.setMatrixAt(p, SCRATCH_OBJ.matrix);
    }

    helixBlocks.instanceMatrix.needsUpdate = true;
    if (helixBlocks.instanceColor) helixBlocks.instanceColor.needsUpdate = true;
    blockEmissiveAttr.needsUpdate = true;
    lockBeams.instanceMatrix.needsUpdate = true;
  };
  updateReactorAndHelix(1, 0);

  // 3. 3 Radial 120°-Symmetric Redis Super-Cache Booster Banks at Outer Perimeter
  const bankBladeGeo = tracker.trackGeo(new BoxGeometry(0.12, 0.38, 0.42));
  const bankCapGeo = tracker.trackGeo(new BoxGeometry(0.14, 0.05, 0.44));
  const bankBlades = createInstanced(bankBladeGeo, vaultBodyMat, 9);
  const bankCaps = createInstanced(bankCapGeo, lavenderMat, 9);

  let bladeIdx = 0;
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let b = 0; b < 3; b++) {
    const bankAngle = (b / 3) * Math.PI * 2 + Math.PI / 6;
    const dirX = Math.cos(bankAngle);
    const dirZ = Math.sin(bankAngle);
    const tangentX = -dirZ;
    const tangentZ = dirX;

    for (let f = -1; f <= 1; f++) {
      const bx = dirX * 1.42 + tangentX * (f * 0.18);
      const bz = dirZ * 1.42 + tangentZ * (f * 0.18);

      SCRATCH_OBJ.position.set(bx, y0 + 0.19, bz);
      SCRATCH_OBJ.rotation.set(0, -bankAngle, 0);
      SCRATCH_OBJ.updateMatrix();
      bankBlades.setMatrixAt(bladeIdx, SCRATCH_OBJ.matrix);

      SCRATCH_OBJ.position.set(bx, y0 + 0.4, bz);
      SCRATCH_OBJ.updateMatrix();
      bankCaps.setMatrixAt(bladeIdx, SCRATCH_OBJ.matrix);
      bladeIdx++;
    }
  }
  bankBlades.instanceMatrix.needsUpdate = true;
  bankCaps.instanceMatrix.needsUpdate = true;
  payloadGroup.add(freezeStatic(bankBlades), freezeStatic(bankCaps));

  return {
    kind: "core",
    stepIndex: 2,
    group,
    payloadGroup,
    hitTarget,
    update(activeMix, hoverMix, time) {
      updateDeck(activeMix, hoverMix, time);
      const a = Math.max(0.25, activeMix);
      const h = hoverMix;

      apexGroup.rotation.y = time * 1.5;
      apexGroup.position.y = y0 + 1.54 + Math.sin(time * 2.8) * 0.045;

      lavenderMat.emissiveIntensity = (0.65 + 0.25 * Math.sin(time * 3.2)) * a + h * 0.25;
      emeraldCoreMat.emissiveIntensity = (0.88 + 0.28 * Math.cos(time * 3.8)) * a + h * 0.25;
      beamLockMat.emissiveIntensity = (0.5 + 0.22 * Math.sin(time * 2.6)) * a + h * 0.2;

      updateReactorAndHelix(a, time);
    },
  };
}
