import {
  AdditiveBlending,
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { COLOR_CACHE, makeStandardMat, STACK_PALETTE, type ResourceTracker } from "../stackMaterials";
import { createPosScreenTexture } from "../stackTextures";
import {
  createBaseDeck,
  createInstanced,
  DECK_TOP_Y,
  freezeStatic,
  REST_EPSILON,
  SCRATCH_OBJ,
  type LayerHandle,
  type SharedDeckAssets,
} from "./deckBase";

/** LAYER 0 — Branch Devices & Terminals: Sculpted POS Tablet, Barcode Scanner & Offline Queue Cache */
export function buildEdgeLayer(tracker: ResourceTracker, shared: SharedDeckAssets): LayerHandle {
  const { group, hitTarget, updateDeck } = createBaseDeck(tracker, "edge", 0, shared);
  const y0 = DECK_TOP_Y;

  const chassisMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianElevated,
    roughness: 0.36,
    metalness: 0.65,
  });
  const accentMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.titanium,
    roughness: 0.3,
    metalness: 0.72,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0,
  });
  const ledMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.emerald,
    emissive: STACK_PALETTE.emerald,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  // 1. Sculpted POS Cashier Terminal (front-left hero object)
  const posGroup = new Group();
  posGroup.position.set(-0.56, y0, 0.34);
  posGroup.rotation.y = Math.PI * 0.22;

  const basePad = new Mesh(tracker.trackGeo(new BoxGeometry(0.62, 0.06, 0.46)), chassisMat);
  basePad.position.y = 0.03;
  const neck = new Mesh(tracker.trackGeo(new BoxGeometry(0.16, 0.34, 0.12)), accentMat);
  neck.position.set(0, 0.2, -0.06);
  neck.rotation.x = -0.22;

  const screenHolder = new Group();
  screenHolder.position.set(0, 0.42, 0.02);
  screenHolder.rotation.x = -0.44;

  const bezel = new Mesh(tracker.trackGeo(new BoxGeometry(0.92, 0.62, 0.06)), chassisMat);
  const screenTex = tracker.trackTex(createPosScreenTexture());
  const screenMat = makeStandardMat(tracker, {
    map: screenTex,
    roughness: 0.18,
    metalness: 0.1,
    emissive: STACK_PALETTE.lavender,
    emissiveMap: screenTex,
    emissiveIntensity: 0.22,
  });
  const screen = new Mesh(tracker.trackGeo(new PlaneGeometry(0.82, 0.52)), screenMat);
  screen.position.z = 0.033;

  const bezelEdge = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(bezel.geometry)),
    tracker.trackMat(
      new LineBasicMaterial({ color: STACK_PALETTE.lavenderSoft, transparent: true, opacity: 0.45 }),
    ),
  );
  screenHolder.add(freezeStatic(bezel), freezeStatic(screen), freezeStatic(bezelEdge));
  posGroup.add(freezeStatic(basePad), freezeStatic(neck), freezeStatic(screenHolder));
  group.add(freezeStatic(posGroup));

  // 2. Contactless NFC / Card Tap Module + Barcode Scanner Dock (front-right)
  const scannerGroup = new Group();
  scannerGroup.position.set(0.66, y0, 0.56);

  const dock = new Mesh(tracker.trackGeo(new BoxGeometry(0.56, 0.09, 0.56)), chassisMat);
  dock.position.y = 0.045;
  const scannerArch = new Mesh(tracker.trackGeo(new BoxGeometry(0.16, 0.46, 0.16)), accentMat);
  scannerArch.position.set(-0.14, 0.25, -0.14);
  const scannerHead = new Mesh(tracker.trackGeo(new BoxGeometry(0.32, 0.12, 0.22)), chassisMat);
  scannerHead.position.set(-0.02, 0.46, -0.04);
  scannerHead.rotation.z = -0.28;

  // Translucent laser scan beam
  const beamMat = tracker.trackMat(
    new MeshBasicMaterial({
      color: STACK_PALETTE.lavender,
      transparent: true,
      opacity: 0.08,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  const scanBeam = new Mesh(tracker.trackGeo(new PlaneGeometry(0.34, 0.36)), beamMat);
  scanBeam.position.set(0.06, 0.24, 0.06);
  scanBeam.rotation.y = Math.PI * 0.25;

  const statusLed = new Mesh(tracker.trackGeo(new SphereGeometry(0.036, 10, 10)), ledMat);
  statusLed.position.set(0.16, 0.11, 0.18);

  scannerGroup.add(
    freezeStatic(dock),
    freezeStatic(scannerArch),
    freezeStatic(scannerHead),
    scanBeam,
    freezeStatic(statusLed),
  );
  group.add(freezeStatic(scannerGroup));

  // 3. 72h Offline IndexedDB Buffer Stack (3 precision stacked cache wafers -> 2 InstancedMeshes)
  const waferGeo = tracker.trackGeo(new BoxGeometry(0.76, 0.08, 0.56));
  const waferMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianElevated,
    roughness: 0.32,
    metalness: 0.62,
    emissive: STACK_PALETTE.lavenderDeep,
    emissiveIntensity: 0,
  });
  const waferStripGeo = tracker.trackGeo(new BoxGeometry(0.68, 0.024, 0.03));
  const waferStripMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavender,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0.15,
    roughness: 0.2,
  });

  const waferMesh = createInstanced(waferGeo, waferMat, 3, true);
  const stripMesh = createInstanced(waferStripGeo, waferStripMat, 3, true);
  group.add(freezeStatic(waferMesh), freezeStatic(stripMesh));

  const updateWafers = (activeMix: number, time: number) => {
    SCRATCH_OBJ.rotation.set(0, 0, 0);
    SCRATCH_OBJ.scale.set(1, 1, 1);
    for (let i = 0; i < 3; i++) {
      const floatY =
        activeMix > 0 ? activeMix * (0.04 * i + Math.sin(time * 2.4 + i * 0.9) * 0.015) : 0;
      const wy = y0 + 0.05 + i * 0.13 + floatY;
      SCRATCH_OBJ.position.set(0.54, wy, -0.58);
      SCRATCH_OBJ.updateMatrix();
      waferMesh.setMatrixAt(i, SCRATCH_OBJ.matrix);

      SCRATCH_OBJ.position.set(0.54, wy, -0.58 + 0.285);
      SCRATCH_OBJ.updateMatrix();
      stripMesh.setMatrixAt(i, SCRATCH_OBJ.matrix);
    }
    waferMesh.instanceMatrix.needsUpdate = true;
    stripMesh.instanceMatrix.needsUpdate = true;
  };
  updateWafers(0, 0);

  // 4. Compact Branch Router / Telemetry Beacon (back-left)
  const beaconBase = new Mesh(tracker.trackGeo(new CylinderGeometry(0.24, 0.28, 0.12, 8)), chassisMat);
  beaconBase.position.set(-0.74, y0 + 0.06, -0.68);
  const beaconRing = new Mesh(tracker.trackGeo(new TorusGeometry(0.2, 0.025, 10, 24)), accentMat);
  beaconRing.rotation.x = Math.PI / 2;
  beaconRing.position.set(-0.74, y0 + 0.15, -0.68);
  group.add(freezeStatic(beaconBase), freezeStatic(beaconRing));

  let settledRest = false;

  return {
    kind: "edge",
    stepIndex: 0,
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

      accentMat.color.copy(COLOR_CACHE.inactiveMetal).lerp(COLOR_CACHE.activeMetal, lift);
      accentMat.emissiveIntensity = a * 0.42;

      screenMat.emissiveIntensity = 0.2 + a * 0.85 + h * 0.2;
      waferMat.emissiveIntensity = a * 0.25;
      waferStripMat.emissiveIntensity = 0.12 + a * (0.9 + 0.3 * Math.sin(time * 3.4));
      ledMat.emissiveIntensity = 0.35 + a * (0.95 + 0.25 * Math.sin(time * 4.2));

      // Scan beam pulses and sweeps gently when active
      beamMat.opacity = 0.04 + a * (0.34 + 0.14 * Math.sin(time * 5.0));
      scanBeam.position.z = 0.04 + Math.sin(time * 2.8) * 0.06 * a;

      // Offline buffer wafers float apart subtly when active
      updateWafers(a, time);
    },
  };
}

