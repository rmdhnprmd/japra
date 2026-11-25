import {
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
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
 * STEP 3 — Executive BI & Reporting (Kinetic Cyber-Mechanical Monolith):
 * "Holographic Boardroom Command Globe & Skyline"
 * - Central Holoprojector Command Table with Counter-Rotating Margin Chronometer Rings
 * - Levitating Geodesic Wireframe Multi-Branch Network Globe with Luminous Profit Nucleus
 *   and 2 Tilted Orbital Telemetry Tracks with 6 Orbiting Branch Satellites
 * - 12-Tower Radial Executive Skyline Amphitheater Crown rising in a 240° arc
 * - 3D Sweeping Cash-Flow Horizon Ribbon wrapping through the skyline
 */
export function buildBiLayer(tracker: ResourceTracker, shared: SharedDeckAssets): LayerHandle {
  const { group, payloadGroup, hitTarget, updateDeck } = createBaseDeck(
    tracker,
    "bi",
    3,
    shared,
  );
  const y0 = DECK_TOP_Y;

  const stemMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianElevated,
    roughness: 0.26,
    metalness: 0.8,
    emissive: STACK_PALETTE.lavenderDeep,
    emissiveIntensity: 0.2,
  });
  const tableMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianBody,
    roughness: 0.28,
    metalness: 0.84,
  });
  const emeraldMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.emerald,
    emissive: STACK_PALETTE.emerald,
    emissiveIntensity: 0.9,
    roughness: 0.16,
  });
  const lavenderMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavender,
    emissive: STACK_PALETTE.lavenderMid,
    emissiveIntensity: 0.82,
    roughness: 0.18,
  });
  const orbitRingMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavenderSoft,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.78,
  });
  const globeWireMat = tracker.trackMat(
    new LineBasicMaterial({
      color: STACK_PALETTE.alabaster,
      transparent: true,
      opacity: 0.86,
    }),
  );

  // 1. Central Holoprojector Command Table & Dual Counter-Rotating Margin Chronometer Rings
  const tableCenterZ = 0.18;
  const holoTableGeo = tracker.trackGeo(new CylinderGeometry(0.56, 0.72, 0.16, 12));
  const holoTable = new Mesh(holoTableGeo, tableMat);
  holoTable.position.set(0, y0 + 0.08, tableCenterZ);
  const holoTableWire = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(holoTableGeo)),
    globeWireMat,
  );
  holoTableWire.position.copy(holoTable.position);

  const outerChronoArc = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.84, 0.036, 12, 40, Math.PI * 1.55)),
    emeraldMat,
  );
  outerChronoArc.rotation.x = Math.PI / 2;
  outerChronoArc.position.set(0, y0 + 0.04, tableCenterZ);

  const innerChronoArc = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.68, 0.028, 10, 36, Math.PI * 1.35)),
    lavenderMat,
  );
  innerChronoArc.rotation.x = Math.PI / 2;
  innerChronoArc.position.set(0, y0 + 0.17, tableCenterZ);

  payloadGroup.add(
    freezeStatic(holoTable),
    freezeStatic(holoTableWire),
    outerChronoArc,
    innerChronoArc,
  );

  // 2. Levitating Geodesic Multi-Branch Command Globe & Tilted Orbital Telemetry Tracks
  const globeCenterY = y0 + 0.84;
  const globeGroup = new Group();
  globeGroup.position.set(0, globeCenterY, tableCenterZ);

  const geodesicGeo = tracker.trackGeo(new IcosahedronGeometry(0.46, 1));
  const geodesicWire = new LineSegments(
    tracker.trackGeo(new EdgesGeometry(geodesicGeo)),
    globeWireMat,
  );

  const nucleusGeo = tracker.trackGeo(new IcosahedronGeometry(0.24, 0));
  const nucleus = new Mesh(nucleusGeo, lavenderMat);

  const orbitRingA = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.64, 0.018, 10, 40)),
    orbitRingMat,
  );
  orbitRingA.rotation.x = Math.PI * 0.35;
  orbitRingA.rotation.y = Math.PI * 0.2;

  const orbitRingB = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.58, 0.016, 10, 36)),
    emeraldMat,
  );
  orbitRingB.rotation.x = -Math.PI * 0.32;
  orbitRingB.rotation.z = Math.PI * 0.25;

  globeGroup.add(
    freezeStatic(geodesicWire),
    freezeStatic(nucleus),
    freezeStatic(orbitRingA),
    freezeStatic(orbitRingB),
  );
  payloadGroup.add(globeGroup);

  // 6 Orbiting Branch Profit Satellite Nodes circling the Command Globe
  const satCount = 6;
  const satGeo = tracker.trackGeo(new SphereGeometry(0.058, 12, 12));
  const satellites = createInstanced(satGeo, emeraldMat, satCount, true);
  payloadGroup.add(freezeStatic(satellites));

  // 3. 12-Tower Radial Executive Skyline Amphitheater Crown (240° sweeping arc around the globe)
  const towerCount = 12;
  const skylineRadius = 1.34;
  const baseHeights = [
    0.34, 0.44, 0.52, 0.64, 0.58, 0.76, 0.88, 0.82, 1.02, 1.16, 1.28, 1.44,
  ] as const;

  const towerStemGeo = tracker.trackGeo(new CylinderGeometry(0.135, 0.145, 1, 6));
  const towerCapGeo = tracker.trackGeo(new CylinderGeometry(0.15, 0.15, 0.065, 6));

  const towerStems = createInstanced(towerStemGeo, stemMat, towerCount, true);
  const {
    mesh: towerCaps,
    emissiveArr: capEmissiveArr,
    emissiveAttr: capEmissiveAttr,
  } = createEmissiveInstanced(
    tracker,
    towerCapGeo,
    {
      roughness: 0.16,
      metalness: 0.54,
      emissive: STACK_PALETTE.lavender,
    },
    towerCount,
  );
  payloadGroup.add(freezeStatic(towerStems), freezeStatic(towerCaps));

  const towerX = new Float32Array(towerCount);
  const towerZ = new Float32Array(towerCount);
  const towerRotY = new Float32Array(towerCount);

  // Arc from -210° to +30° (back-left -> back-center -> right-front) so the front-left view is completely open
  const startAngle = -Math.PI * 1.18;
  const endAngle = Math.PI * 0.18;

  for (let i = 0; i < towerCount; i++) {
    const t = i / (towerCount - 1);
    const angle = startAngle + t * (endAngle - startAngle);
    towerX[i] = Math.cos(angle) * skylineRadius;
    towerZ[i] = Math.sin(angle) * skylineRadius;
    towerRotY[i] = -angle;

    // Color progression: Deep Violet -> Nebula Lavender -> Soft Lavender -> Mint-Emerald Peak
    SCRATCH_COLOR.copy(COLOR_CACHE.lavenderDeep).lerp(COLOR_CACHE.lavender, t);
    if (i >= 10) {
      SCRATCH_COLOR.lerp(COLOR_CACHE.emerald, (i - 9) * 0.5);
    } else if (i >= 7) {
      SCRATCH_COLOR.lerp(COLOR_CACHE.lavenderSoft, 0.45);
    }
    towerCaps.setColorAt(i, SCRATCH_COLOR);
  }
  if (towerCaps.instanceColor) towerCaps.instanceColor.needsUpdate = true;

  const updateSkylineAndSatellites = (activeMix: number, time: number) => {
    // Update 12 radial skyline monolith towers
    for (let i = 0; i < towerCount; i++) {
      const wave = 1 + activeMix * (0.1 + 0.12 * Math.sin(time * 2.8 - i * 0.45));
      const h = baseHeights[i] * wave;

      SCRATCH_OBJ.position.set(towerX[i], y0 + h * 0.5, towerZ[i]);
      SCRATCH_OBJ.rotation.set(0, towerRotY[i], 0);
      SCRATCH_OBJ.scale.set(1, h, 1);
      SCRATCH_OBJ.updateMatrix();
      towerStems.setMatrixAt(i, SCRATCH_OBJ.matrix);

      SCRATCH_OBJ.position.set(towerX[i], y0 + h + 0.036, towerZ[i]);
      SCRATCH_OBJ.scale.set(1, 1, 1);
      SCRATCH_OBJ.updateMatrix();
      towerCaps.setMatrixAt(i, SCRATCH_OBJ.matrix);

      capEmissiveArr[i] = 0.42 + activeMix * (0.55 + 0.38 * Math.sin(time * 3.4 - i * 0.4));
    }
    towerStems.instanceMatrix.needsUpdate = true;
    towerCaps.instanceMatrix.needsUpdate = true;
    capEmissiveAttr.needsUpdate = true;

    // Update 6 orbiting branch profit satellites around the geodesic globe
    SCRATCH_OBJ.rotation.set(0, 0, 0);
    SCRATCH_OBJ.scale.set(1, 1, 1);
    for (let s = 0; s < satCount; s++) {
      const a = (s / satCount) * Math.PI * 2 + time * 1.15;
      const tilt = (s % 2 === 0 ? 1 : -1) * 0.42;
      const r = 0.68;
      const sx = Math.cos(a) * r;
      const sy = globeCenterY + Math.sin(a) * Math.sin(tilt) * r;
      const sz = tableCenterZ + Math.sin(a) * Math.cos(tilt) * r;
      SCRATCH_OBJ.position.set(sx, sy, sz);
      SCRATCH_OBJ.updateMatrix();
      satellites.setMatrixAt(s, SCRATCH_OBJ.matrix);
    }
    satellites.instanceMatrix.needsUpdate = true;
  };
  updateSkylineAndSatellites(1, 0);

  // 4. 3D Sweeping Cash-Flow Horizon Ribbon & Vertical Telemetry Drop-Lines
  const curvePts: Vector3[] = [];
  const sampleIndices = [0, 2, 5, 8, 11] as const;
  for (let k = 0; k < sampleIndices.length; k++) {
    const idx = sampleIndices[k];
    curvePts.push(
      new Vector3(
        towerX[idx] * 0.84,
        y0 + baseHeights[idx] * 0.92 + 0.14,
        towerZ[idx] * 0.84,
      ),
    );
  }
  const curve = new CatmullRomCurve3(curvePts);
  const splineGeo = tracker.trackGeo(new TubeGeometry(curve, 48, 0.042, 12, false));
  const splineMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavenderSoft,
    roughness: 0.16,
    metalness: 0.5,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0.78,
  });
  payloadGroup.add(freezeStatic(new Mesh(splineGeo, splineMat)));

  const nodeGeo = tracker.trackGeo(new SphereGeometry(0.078, 14, 14));
  const nodes = createInstanced(nodeGeo, emeraldMat, curvePts.length);
  const dropPositions: number[] = [];
  SCRATCH_OBJ.rotation.set(0, 0, 0);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let i = 0; i < curvePts.length; i++) {
    const pt = curvePts[i];
    SCRATCH_OBJ.position.copy(pt);
    SCRATCH_OBJ.updateMatrix();
    nodes.setMatrixAt(i, SCRATCH_OBJ.matrix);
    dropPositions.push(pt.x, y0 + 0.01, pt.z, pt.x, pt.y, pt.z);
  }
  nodes.instanceMatrix.needsUpdate = true;
  payloadGroup.add(freezeStatic(nodes));

  const dropGeo = tracker.trackGeo(new BufferGeometry());
  dropGeo.setAttribute("position", new Float32BufferAttribute(dropPositions, 3));
  const dropMat = tracker.trackMat(
    new LineBasicMaterial({ color: STACK_PALETTE.emerald, transparent: true, opacity: 0.65 }),
  );
  payloadGroup.add(freezeStatic(new LineSegments(dropGeo, dropMat)));

  return {
    kind: "bi",
    stepIndex: 3,
    group,
    payloadGroup,
    hitTarget,
    update(activeMix, hoverMix, time) {
      updateDeck(activeMix, hoverMix, time);
      const a = Math.max(0.25, activeMix);
      const h = hoverMix;

      // Geodesic command globe rotation & gentle levitation
      globeGroup.rotation.y = time * 0.68;
      globeGroup.rotation.z = Math.sin(time * 1.2) * 0.14;
      globeGroup.position.y = globeCenterY + Math.sin(time * 2.2) * 0.05;

      // Counter-rotating holoprojector chronometer arcs
      outerChronoArc.rotation.z = time * 0.62;
      innerChronoArc.rotation.z = -time * 0.96;

      splineMat.emissiveIntensity = (0.72 + 0.24 * Math.sin(time * 2.8)) * a + h * 0.25;
      emeraldMat.emissiveIntensity = (0.9 + 0.28 * Math.cos(time * 3.6)) * a + h * 0.25;
      lavenderMat.emissiveIntensity = (0.8 + 0.24 * Math.sin(time * 3.2)) * a + h * 0.25;
      dropMat.opacity = 0.58 + h * 0.25;
      globeWireMat.opacity = 0.8 + h * 0.18;

      updateSkylineAndSatellites(a, time);
    },
  };
}
