import { BoxGeometry, CylinderGeometry, Mesh, TorusGeometry } from "three";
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

/** LAYER 2 — Database & Ledger Core: PostgreSQL RLS Vault Drums + Append-Only Ledger + Redis Cache */
export function buildCoreLayer(tracker: ResourceTracker, shared: SharedDeckAssets): LayerHandle {
  const { group, hitTarget, updateDeck } = createBaseDeck(tracker, "core", 2, shared);
  const y0 = DECK_TOP_Y;

  const vaultBodyMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianElevated,
    roughness: 0.32,
    metalness: 0.76,
  });
  const collarMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.titanium,
    roughness: 0.22,
    metalness: 0.8,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0,
  });
  const statusMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.emerald,
    emissive: STACK_PALETTE.emerald,
    emissiveIntensity: 0.35,
    roughness: 0.18,
  });

  // 1. 3 Multi-Tenant PostgreSQL Vault Cylinders + 9 RLS Collars + 3 Crown LEDs (15 draw calls -> 3!)
  const vaultSpecs: ReadonlyArray<readonly [number, number, number]> = [
    [-0.78, -0.68, 0.56],
    [-0.14, -0.82, 0.44],
    [-0.86, 0.02, 0.48],
  ];
  const unitDrumGeo = tracker.trackGeo(new CylinderGeometry(0.26, 0.27, 1, 24));
  const collarGeo = tracker.trackGeo(new TorusGeometry(0.275, 0.024, 10, 24));
  const crownDotGeo = tracker.trackGeo(new CylinderGeometry(0.055, 0.055, 0.02, 12));

  const drums = createInstanced(unitDrumGeo, vaultBodyMat, 3);
  const collars = createInstanced(collarGeo, collarMat, 9);
  const crownDots = createInstanced(crownDotGeo, statusMat, 3);

  let collarIdx = 0;
  for (let v = 0; v < 3; v++) {
    const [vx, vz, vh] = vaultSpecs[v];

    SCRATCH_OBJ.position.set(vx, y0 + vh * 0.5, vz);
    SCRATCH_OBJ.rotation.set(0, 0, 0);
    SCRATCH_OBJ.scale.set(1, vh, 1);
    SCRATCH_OBJ.updateMatrix();
    drums.setMatrixAt(v, SCRATCH_OBJ.matrix);

    SCRATCH_OBJ.position.set(vx, y0 + vh + 0.012, vz);
    SCRATCH_OBJ.scale.set(1, 1, 1);
    SCRATCH_OBJ.updateMatrix();
    crownDots.setMatrixAt(v, SCRATCH_OBJ.matrix);

    SCRATCH_OBJ.rotation.set(Math.PI / 2, 0, 0);
    for (let c = 0; c < 3; c++) {
      SCRATCH_OBJ.position.set(vx, y0 + vh * (0.24 + c * 0.28), vz);
      SCRATCH_OBJ.updateMatrix();
      collars.setMatrixAt(collarIdx++, SCRATCH_OBJ.matrix);
    }
  }
  drums.instanceMatrix.needsUpdate = true;
  collars.instanceMatrix.needsUpdate = true;
  crownDots.instanceMatrix.needsUpdate = true;
  group.add(freezeStatic(drums), freezeStatic(collars), freezeStatic(crownDots));

  // 2. Append-Only Double-Entry Ledger Chain (5 blocks + 5 emissive caps + 4 links -> 3 InstancedMeshes)
  const ledgerRail = new Mesh(tracker.trackGeo(new BoxGeometry(2.1, 0.05, 0.56)), vaultBodyMat);
  ledgerRail.position.set(0.18, y0 + 0.025, 0.72);
  group.add(freezeStatic(ledgerRail));

  const blockGeo = tracker.trackGeo(new BoxGeometry(0.3, 0.24, 0.36));
  const capGeo = tracker.trackGeo(new BoxGeometry(0.24, 0.036, 0.3));
  const blockInstanced = createInstanced(blockGeo, vaultBodyMat, 5, true);
  const {
    mesh: capInstanced,
    emissiveArr: capEmissiveArr,
    emissiveAttr: capEmissiveAttr,
  } = createEmissiveInstanced(
    tracker,
    capGeo,
    {
      roughness: 0.24,
      metalness: 0.6,
      emissive: STACK_PALETTE.lavender,
    },
    5,
  );
  group.add(freezeStatic(blockInstanced), freezeStatic(capInstanced));

  const linkGeo = tracker.trackGeo(new BoxGeometry(0.12, 0.04, 0.08));
  const links = createInstanced(linkGeo, collarMat, 4);
  SCRATCH_OBJ.rotation.set(0, 0, 0);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let i = 0; i < 4; i++) {
    SCRATCH_OBJ.position.set(-0.68 + i * 0.43 + 0.215, y0 + 0.14, 0.72);
    SCRATCH_OBJ.updateMatrix();
    links.setMatrixAt(i, SCRATCH_OBJ.matrix);
  }
  links.instanceMatrix.needsUpdate = true;
  group.add(freezeStatic(links));

  const updateLedger = (activeMix: number, time: number) => {
    const commitHead = (time * 1.45) % 5;
    SCRATCH_OBJ.rotation.set(0, 0, 0);
    SCRATCH_OBJ.scale.set(1, 1, 1);
    for (let idx = 0; idx < 5; idx++) {
      const bx = -0.68 + idx * 0.43;
      const dist = Math.min(Math.abs(commitHead - idx), 5 - Math.abs(commitHead - idx));
      const glow = activeMix > 0 ? Math.max(0, 1 - dist * 0.85) : 0;
      const by = y0 + 0.16 + activeMix * glow * 0.055;

      SCRATCH_OBJ.position.set(bx, by, 0.72);
      SCRATCH_OBJ.updateMatrix();
      blockInstanced.setMatrixAt(idx, SCRATCH_OBJ.matrix);

      SCRATCH_OBJ.position.set(bx, by + 0.138, 0.72);
      SCRATCH_OBJ.updateMatrix();
      capInstanced.setMatrixAt(idx, SCRATCH_OBJ.matrix);

      SCRATCH_COLOR.copy(COLOR_CACHE.inactiveMetal).lerp(
        COLOR_CACHE.activeAccent,
        activeMix * (0.45 + 0.55 * glow),
      );
      capInstanced.setColorAt(idx, SCRATCH_COLOR);
      capEmissiveArr[idx] = activeMix * (0.25 + 1.05 * glow);
    }
    blockInstanced.instanceMatrix.needsUpdate = true;
    capInstanced.instanceMatrix.needsUpdate = true;
    if (capInstanced.instanceColor) capInstanced.instanceColor.needsUpdate = true;
    capEmissiveAttr.needsUpdate = true;
  };
  updateLedger(0, 0);

  // 3. Redis High-Speed Cache Heatsink Array (back-right — 6 cooling fins -> 2 static InstancedMeshes)
  const cacheBase = new Mesh(tracker.trackGeo(new BoxGeometry(0.84, 0.08, 0.76)), vaultBodyMat);
  cacheBase.position.set(0.76, y0 + 0.04, -0.52);
  group.add(freezeStatic(cacheBase));

  const finGeo = tracker.trackGeo(new BoxGeometry(0.055, 0.32, 0.64));
  const evenFins = createInstanced(finGeo, collarMat, 3);
  const oddFins = createInstanced(finGeo, vaultBodyMat, 3);
  SCRATCH_OBJ.rotation.set(0, 0, 0);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let i = 0; i < 6; i++) {
    SCRATCH_OBJ.position.set(0.46 + i * 0.12, y0 + 0.22, -0.52);
    SCRATCH_OBJ.updateMatrix();
    if (i % 2 === 0) {
      evenFins.setMatrixAt(i >> 1, SCRATCH_OBJ.matrix);
    } else {
      oddFins.setMatrixAt(i >> 1, SCRATCH_OBJ.matrix);
    }
  }
  evenFins.instanceMatrix.needsUpdate = true;
  oddFins.instanceMatrix.needsUpdate = true;
  group.add(freezeStatic(evenFins), freezeStatic(oddFins));

  let settledRest = false;

  return {
    kind: "core",
    stepIndex: 2,
    group,
    hitTarget,
    update(activeMix, hoverMix, time) {
      updateDeck(activeMix, hoverMix, time);
      const isResting = activeMix < REST_EPSILON && hoverMix < REST_EPSILON;
      if (isResting && settledRest) return;
      settledRest = isResting;

      const a = isResting ? 0 : activeMix;
      const h = isResting ? 0 : hoverMix;
      const lift = Math.max(a, h * 0.5);

      collarMat.color.copy(COLOR_CACHE.inactiveMetal).lerp(COLOR_CACHE.activeMetal, lift);
      collarMat.emissiveIntensity = a * (0.48 + 0.14 * Math.sin(time * 2.8));
      statusMat.emissiveIntensity = 0.35 + a * 0.95;

      updateLedger(a, time);
    },
  };
}

