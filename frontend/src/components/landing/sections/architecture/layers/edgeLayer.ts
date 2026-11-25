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
  OctahedronGeometry,
  PlaneGeometry,
  TorusGeometry,
} from "three";
import { COLOR_CACHE, makeStandardMat, STACK_PALETTE, type ResourceTracker } from "../stackMaterials";
import { createPosScreenTexture } from "../stackTextures";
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
 * STEP 0 — Branch Devices & Terminals (Kinetic Cyber-Mechanical Monolith):
 * "Holographic Checkout Command Hub"
 * - Stepped Hexagonal Command Dais with glowing Mint-Emerald base ring
 * - Panoramic 3-Screen Curved Cockpit POS Console with floating Holographic HUD glass plane
 * - 360° Laser Portal Dome projecting concentric scan rings through a levitating 3D Smart-Cart cube
 * - 6 Orbiting Hexagonal 72h Offline IndexedDB Memory Capsules circling the command hub
 */
export function buildEdgeLayer(tracker: ResourceTracker, shared: SharedDeckAssets): LayerHandle {
  const { group, payloadGroup, hitTarget, updateDeck } = createBaseDeck(tracker, "edge", 0, shared);
  const y0 = DECK_TOP_Y;

  const chassisMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianElevated,
    roughness: 0.28,
    metalness: 0.78,
  });
  const darkArmorMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianBody,
    roughness: 0.32,
    metalness: 0.82,
  });
  const accentMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavenderSoft,
    roughness: 0.2,
    metalness: 0.84,
    emissive: STACK_PALETTE.lavenderMid,
    emissiveIntensity: 0.42,
  });
  const emeraldMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.emerald,
    emissive: STACK_PALETTE.emerald,
    emissiveIntensity: 0.85,
    roughness: 0.16,
  });
  const lavenderCoreMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavender,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0.88,
    roughness: 0.18,
  });
  const wireEdgeMat = tracker.trackMat(
    new LineBasicMaterial({
      color: STACK_PALETTE.alabaster,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const lavenderWireMat = tracker.trackMat(
    new LineBasicMaterial({
      color: STACK_PALETTE.lavender,
      transparent: true,
      opacity: 0.85,
    }),
  );

  // 1. Central Stepped Hexagonal Command Dais
  const daisLowerGeo = tracker.trackGeo(new CylinderGeometry(1.06, 1.22, 0.12, 6));
  const daisLower = new Mesh(daisLowerGeo, darkArmorMat);
  daisLower.position.set(0, y0 + 0.06, -0.06);
  const daisLowerEdges = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(daisLowerGeo)),
    wireEdgeMat,
  );
  daisLowerEdges.position.copy(daisLower.position);

  const daisUpperGeo = tracker.trackGeo(new CylinderGeometry(0.78, 0.92, 0.14, 6));
  const daisUpper = new Mesh(daisUpperGeo, chassisMat);
  daisUpper.position.set(0, y0 + 0.19, -0.06);
  const daisUpperEdges = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(daisUpperGeo)),
    lavenderWireMat,
  );
  daisUpperEdges.position.copy(daisUpper.position);

  const daisRing = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.96, 0.024, 10, 36)),
    emeraldMat,
  );
  daisRing.rotation.x = Math.PI / 2;
  daisRing.position.set(0, y0 + 0.13, -0.06);

  payloadGroup.add(
    freezeStatic(daisLower),
    freezeStatic(daisLowerEdges),
    freezeStatic(daisUpper),
    freezeStatic(daisUpperEdges),
    freezeStatic(daisRing),
  );

  // 2. Central Panoramic 3-Screen Holographic POS Command Console
  const consoleGroup = new Group();
  consoleGroup.position.set(0, y0 + 0.26, -0.14);

  // Articulated cyber-mechanical spine & dual power conduits
  const spine = new Mesh(tracker.trackGeo(new BoxGeometry(0.38, 0.64, 0.32)), darkArmorMat);
  spine.position.set(0, 0.32, -0.14);
  spine.rotation.x = -0.18;

  const spineCore = new Mesh(
    tracker.trackGeo(new CylinderGeometry(0.08, 0.08, 0.68, 12)),
    lavenderCoreMat,
  );
  spineCore.position.set(0, 0.34, -0.02);
  spineCore.rotation.x = -0.18;

  // Main Center Tilted Flagship Display + Floating Holographic Glass HUD Layer
  const screenHolder = new Group();
  screenHolder.position.set(0, 0.72, 0.06);
  screenHolder.rotation.x = -0.34;

  const bezelGeo = tracker.trackGeo(new BoxGeometry(1.38, 0.9, 0.075));
  const bezel = new Mesh(bezelGeo, chassisMat);
  const bezelEdge = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(bezelGeo)),
    wireEdgeMat,
  );

  const screenTex = tracker.trackTex(createPosScreenTexture(shared.maxAnisotropy));
  const screenMat = makeStandardMat(tracker, {
    map: screenTex,
    roughness: 0.14,
    metalness: 0.12,
    emissive: 0xffffff,
    emissiveMap: screenTex,
    emissiveIntensity: 0.74,
  });
  const screen = new Mesh(tracker.trackGeo(new PlaneGeometry(1.26, 0.78)), screenMat);
  screen.position.z = 0.041;

  // Floating translucent holographic HUD glass plane hovering in front of main display
  const holoHudMat = tracker.trackMat(
    new MeshBasicMaterial({
      color: STACK_PALETTE.lavender,
      transparent: true,
      opacity: 0.16,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  const holoHudGeo = tracker.trackGeo(new PlaneGeometry(1.16, 0.68));
  const holoHud = new Mesh(holoHudGeo, holoHudMat);
  holoHud.position.z = 0.12;
  const holoHudFrame = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(holoHudGeo)),
    lavenderWireMat,
  );
  holoHudFrame.position.z = 0.122;

  // Left & Right Canted Panoramic Telemetry Wing Screens
  const wingGeo = tracker.trackGeo(new BoxGeometry(0.46, 0.68, 0.05));
  const wingEdgeGeo = tracker.trackGeo(new EdgesGeometry(wingGeo));
  const wingScreenGeo = tracker.trackGeo(new PlaneGeometry(0.38, 0.56));

  const leftWingGroup = new Group();
  leftWingGroup.position.set(-0.92, 0, 0.16);
  leftWingGroup.rotation.y = 0.48;
  const leftWing = new Mesh(wingGeo, chassisMat);
  const leftWingEdge = new LineSegments(wingEdgeGeo, lavenderWireMat);
  const leftWingFace = new Mesh(wingScreenGeo, emeraldMat);
  leftWingFace.position.z = 0.028;
  leftWingGroup.add(freezeStatic(leftWing), freezeStatic(leftWingEdge), freezeStatic(leftWingFace));

  const rightWingGroup = new Group();
  rightWingGroup.position.set(0.92, 0, 0.16);
  rightWingGroup.rotation.y = -0.48;
  const rightWing = new Mesh(wingGeo, chassisMat);
  const rightWingEdge = new LineSegments(wingEdgeGeo, lavenderWireMat);
  const rightWingFace = new Mesh(wingScreenGeo, lavenderCoreMat);
  rightWingFace.position.z = 0.028;
  rightWingGroup.add(
    freezeStatic(rightWing),
    freezeStatic(rightWingEdge),
    freezeStatic(rightWingFace),
  );

  // Overhead Rear Customer Telemetry Crown Halo
  const crownArch = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.54, 0.026, 10, 32, Math.PI)),
    accentMat,
  );
  crownArch.position.set(0, 0.36, -0.06);

  screenHolder.add(
    freezeStatic(bezel),
    freezeStatic(bezelEdge),
    freezeStatic(screen),
    holoHud,
    holoHudFrame,
    freezeStatic(leftWingGroup),
    freezeStatic(rightWingGroup),
    freezeStatic(crownArch),
  );
  consoleGroup.add(freezeStatic(spine), freezeStatic(spineCore), screenHolder);
  payloadGroup.add(consoleGroup);

  // 3. Front 360° Laser Scanner Portal Dome & Levitating Smart-Cart Polyhedron
  const portalPos = { x: 0, y: y0 + 0.12, z: 0.88 };
  const emitterBase = new Mesh(
    tracker.trackGeo(new CylinderGeometry(0.38, 0.48, 0.12, 8)),
    chassisMat,
  );
  emitterBase.position.set(portalPos.x, portalPos.y - 0.06, portalPos.z);

  const emitterRing = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.36, 0.026, 10, 32)),
    emeraldMat,
  );
  emitterRing.rotation.x = Math.PI / 2;
  emitterRing.position.set(portalPos.x, portalPos.y + 0.01, portalPos.z);

  // Levitating isometric transaction cube + wireframe tesseract cage being scanned
  const targetCubeGroup = new Group();
  targetCubeGroup.position.set(portalPos.x, portalPos.y + 0.36, portalPos.z);
  const targetCubeGeo = tracker.trackGeo(new OctahedronGeometry(0.19, 0));
  const targetCube = new Mesh(targetCubeGeo, lavenderCoreMat);
  const targetCubeCage = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(targetCubeGeo)),
    wireEdgeMat,
  );
  targetCubeCage.scale.setScalar(1.32);
  targetCubeGroup.add(freezeStatic(targetCube), freezeStatic(targetCubeCage));

  // Sweeping laser scan ring that travels up and down over the levitating target cube
  const laserSweepRing = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.28, 0.016, 10, 32)),
    emeraldMat,
  );
  laserSweepRing.rotation.x = Math.PI / 2;
  laserSweepRing.position.set(portalPos.x, portalPos.y + 0.36, portalPos.z);

  // Translucent vertical laser projection cone
  const coneMat = tracker.trackMat(
    new MeshBasicMaterial({
      color: STACK_PALETTE.emerald,
      transparent: true,
      opacity: 0.2,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  const laserCone = new Mesh(
    tracker.trackGeo(new CylinderGeometry(0.26, 0.36, 0.52, 16, 1, true)),
    coneMat,
  );
  laserCone.position.set(portalPos.x, portalPos.y + 0.26, portalPos.z);

  payloadGroup.add(
    freezeStatic(emitterBase),
    freezeStatic(emitterRing),
    targetCubeGroup,
    laserSweepRing,
    laserCone,
  );

  // 4. 6 Orbiting Hexagonal 72h Offline IndexedDB Memory Capsules (InstancedMesh)
  const capsuleCount = 6;
  const orbitRadius = 1.32;
  const capsuleBodyGeo = tracker.trackGeo(new CylinderGeometry(0.13, 0.13, 0.34, 6));
  const capsuleBandGeo = tracker.trackGeo(new CylinderGeometry(0.146, 0.146, 0.08, 6));

  const capsuleBodies = createInstanced(capsuleBodyGeo, darkArmorMat, capsuleCount, true);
  const {
    mesh: capsuleBands,
    emissiveArr: bandEmissiveArr,
    emissiveAttr: bandEmissiveAttr,
  } = createEmissiveInstanced(
    tracker,
    capsuleBandGeo,
    {
      roughness: 0.18,
      metalness: 0.65,
      emissive: STACK_PALETTE.lavender,
    },
    capsuleCount,
  );

  for (let i = 0; i < capsuleCount; i++) {
    capsuleBands.setColorAt(
      i,
      i % 2 === 0 ? COLOR_CACHE.lavender : COLOR_CACHE.emerald,
    );
  }
  if (capsuleBands.instanceColor) capsuleBands.instanceColor.needsUpdate = true;

  payloadGroup.add(freezeStatic(capsuleBodies), freezeStatic(capsuleBands));

  const updateCapsules = (activeMix: number, time: number) => {
    for (let i = 0; i < capsuleCount; i++) {
      const baseAngle = (i / capsuleCount) * Math.PI * 2 + time * 0.45;
      const cx = Math.cos(baseAngle) * orbitRadius;
      const cz = Math.sin(baseAngle) * orbitRadius - 0.05;
      const wave = Math.sin(time * 2.6 + i * 1.05);
      const cy = y0 + 0.42 + Math.sin(baseAngle) * 0.12 + activeMix * wave * 0.08;

      SCRATCH_OBJ.position.set(cx, cy, cz);
      SCRATCH_OBJ.rotation.set(Math.sin(baseAngle) * 0.18, -baseAngle, Math.cos(baseAngle) * 0.18);
      SCRATCH_OBJ.scale.set(1, 1, 1);
      SCRATCH_OBJ.updateMatrix();
      capsuleBodies.setMatrixAt(i, SCRATCH_OBJ.matrix);
      capsuleBands.setMatrixAt(i, SCRATCH_OBJ.matrix);

      const colorMix = 0.5 + 0.5 * wave;
      SCRATCH_COLOR.copy(COLOR_CACHE.lavender).lerp(COLOR_CACHE.emerald, colorMix);
      capsuleBands.setColorAt(i, SCRATCH_COLOR);
      bandEmissiveArr[i] = 0.45 + activeMix * (0.55 + 0.35 * wave);
    }
    capsuleBodies.instanceMatrix.needsUpdate = true;
    capsuleBands.instanceMatrix.needsUpdate = true;
    if (capsuleBands.instanceColor) capsuleBands.instanceColor.needsUpdate = true;
    bandEmissiveAttr.needsUpdate = true;
  };
  updateCapsules(1, 0);

  return {
    kind: "edge",
    stepIndex: 0,
    group,
    payloadGroup,
    hitTarget,
    update(activeMix, hoverMix, time) {
      updateDeck(activeMix, hoverMix, time);

      const a = Math.max(0.25, activeMix);
      const h = hoverMix;

      accentMat.color.copy(COLOR_CACHE.activeMetal).lerp(COLOR_CACHE.alabaster, h * 0.4);
      accentMat.emissiveIntensity = 0.42 * a + h * 0.25;
      screenMat.emissiveIntensity = 0.65 + a * 0.4 + h * 0.22;
      emeraldMat.emissiveIntensity = 0.72 + a * (0.48 + 0.24 * Math.sin(time * 4.0));
      lavenderCoreMat.emissiveIntensity = 0.75 + a * (0.45 + 0.25 * Math.cos(time * 3.6));

      // Floating holographic HUD plane gentle parallax pulse
      const hudOffset = 0.11 + Math.sin(time * 2.8) * 0.025 * a + h * 0.02;
      holoHud.position.z = hudOffset;
      holoHudFrame.position.z = hudOffset + 0.002;
      holoHudMat.opacity = 0.14 + a * 0.1 + h * 0.08;

      // Levitating smart-cart polyhedron rotation & laser scan ring sweep
      targetCubeGroup.rotation.y = time * 1.4;
      targetCubeGroup.rotation.x = Math.sin(time * 1.8) * 0.35;
      targetCubeGroup.position.y = portalPos.y + 0.36 + Math.sin(time * 2.4) * 0.04;

      const scanWave = Math.sin(time * 3.8);
      laserSweepRing.position.y = portalPos.y + 0.36 + scanWave * 0.18;
      const ringScale = 0.88 + (1 - Math.abs(scanWave)) * 0.28;
      laserSweepRing.scale.set(ringScale, ringScale, 1);
      coneMat.opacity = 0.15 + a * (0.14 + 0.08 * Math.sin(time * 4.5));

      updateCapsules(a, time);
    },
  };
}
