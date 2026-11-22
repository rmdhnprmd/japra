import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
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
  REST_EPSILON,
  SCRATCH_COLOR,
  SCRATCH_OBJ,
  type LayerHandle,
  type SharedDeckAssets,
} from "./deckBase";

/** LAYER 3 — Executive BI & Reporting: 3D Telemetry Histogram, Sweeping Cash-Flow Spline & Margin Dial */
export function buildBiLayer(tracker: ResourceTracker, shared: SharedDeckAssets): LayerHandle {
  const { group, hitTarget, updateDeck } = createBaseDeck(tracker, "bi", 3, shared);
  const y0 = DECK_TOP_Y;

  const stemMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianElevated,
    roughness: 0.34,
    metalness: 0.68,
  });

  // 1. 6-Bar Sculpted 3D Revenue & Gross Margin Histogram (12 draw calls -> 2 InstancedMeshes!)
  const barHeights = [0.24, 0.38, 0.32, 0.52, 0.64, 0.82] as const;
  const barUnitGeo = tracker.trackGeo(new BoxGeometry(0.24, 1, 0.24));
  const capGeo = tracker.trackGeo(new BoxGeometry(0.25, 0.045, 0.25));

  const stems = createInstanced(barUnitGeo, stemMat, 6, true);
  const {
    mesh: caps,
    emissiveArr: capEmissiveArr,
    emissiveAttr: capEmissiveAttr,
  } = createEmissiveInstanced(
    tracker,
    capGeo,
    {
      roughness: 0.2,
      metalness: 0.45,
      emissive: STACK_PALETTE.lavender,
    },
    6,
  );
  group.add(freezeStatic(stems), freezeStatic(caps));

  let lastBarLift = -1;

  const updateBars = (activeMix: number, lift: number, time: number) => {
    SCRATCH_OBJ.rotation.set(0, 0, 0);
    const colorChanged = Math.abs(lift - lastBarLift) > 0.0005;
    if (colorChanged) {
      lastBarLift = lift;
      SCRATCH_COLOR.copy(COLOR_CACHE.inactiveMetal).lerp(COLOR_CACHE.activeAccent, lift);
    }

    for (let i = 0; i < 6; i++) {
      const bx = -1.0 + i * 0.4;
      const bz = -0.64;
      const wave =
        activeMix > 0 ? 1 + activeMix * (0.14 + 0.09 * Math.sin(time * 2.4 - i * 0.65)) : 1;
      const h = barHeights[i] * wave;

      SCRATCH_OBJ.position.set(bx, y0 + h * 0.5, bz);
      SCRATCH_OBJ.scale.set(1, h, 1);
      SCRATCH_OBJ.updateMatrix();
      stems.setMatrixAt(i, SCRATCH_OBJ.matrix);

      SCRATCH_OBJ.position.set(bx, y0 + h + 0.022, bz);
      SCRATCH_OBJ.scale.set(1, 1, 1);
      SCRATCH_OBJ.updateMatrix();
      caps.setMatrixAt(i, SCRATCH_OBJ.matrix);

      if (colorChanged) {
        caps.setColorAt(i, SCRATCH_COLOR);
      }
      capEmissiveArr[i] =
        0.08 + activeMix * (0.65 + 0.3 * Math.sin(time * 3.0 - i * 0.5));
    }
    stems.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    if (colorChanged && caps.instanceColor) caps.instanceColor.needsUpdate = true;
    capEmissiveAttr.needsUpdate = true;
  };
  updateBars(0, 0, 0);

  // 2. Sweeping 3D Cash-Flow Trend Ribbon (hovering cleanly across center-front)
  const curvePts = [
    new Vector3(-1.05, y0 + 0.16, 0.18),
    new Vector3(-0.42, y0 + 0.34, 0.06),
    new Vector3(0.18, y0 + 0.28, 0.16),
    new Vector3(0.74, y0 + 0.56, 0.02),
    new Vector3(1.18, y0 + 0.74, -0.06),
  ];
  const curve = new CatmullRomCurve3(curvePts);
  const splineGeo = tracker.trackGeo(new TubeGeometry(curve, 36, 0.036, 10, false));
  const splineMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavenderSoft,
    roughness: 0.2,
    metalness: 0.4,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0.2,
  });
  group.add(freezeStatic(new Mesh(splineGeo, splineMat)));

  // Glowing peak vertex spheres (1 static InstancedMesh) + vertical drop-hairlines to the deck
  const nodeGeo = tracker.trackGeo(new SphereGeometry(0.064, 12, 12));
  const nodeMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.alabaster,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0.25,
    roughness: 0.15,
  });
  const nodes = createInstanced(nodeGeo, nodeMat, curvePts.length);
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
  group.add(freezeStatic(nodes));

  const dropGeo = tracker.trackGeo(new BufferGeometry());
  dropGeo.setAttribute("position", new Float32BufferAttribute(dropPositions, 3));
  const dropMat = tracker.trackMat(
    new LineBasicMaterial({ color: STACK_PALETTE.lavenderSoft, transparent: true, opacity: 0.28 }),
  );
  group.add(freezeStatic(new LineSegments(dropGeo, dropMat)));

  // 3. Executive Margin Ring Gauge (front-left) + KPI Indicator Pips (front-right)
  const gaugeGroup = new Group();
  gaugeGroup.position.set(-0.66, y0 + 0.06, 0.84);

  const gaugeTrack = new Mesh(tracker.trackGeo(new TorusGeometry(0.34, 0.034, 10, 28)), stemMat);
  gaugeTrack.rotation.x = Math.PI / 2;

  const gaugeArcMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.emerald,
    emissive: STACK_PALETTE.emerald,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const gaugeArc = new Mesh(
    tracker.trackGeo(new TorusGeometry(0.34, 0.044, 10, 24, Math.PI * 1.45)),
    gaugeArcMat,
  );
  gaugeArc.rotation.x = Math.PI / 2;
  gaugeArc.position.y = 0.018;

  gaugeGroup.add(freezeStatic(gaugeTrack), gaugeArc);
  group.add(freezeStatic(gaugeGroup));

  // KPI status block cluster (3 cards sharing 1 geometry in 1 static InstancedMesh)
  const kpiMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.gunmetal,
    roughness: 0.3,
    metalness: 0.7,
    emissive: STACK_PALETTE.lavenderDeep,
    emissiveIntensity: 0,
  });
  const cardGeo = tracker.trackGeo(new BoxGeometry(0.34, 0.07, 0.42));
  const cards = createInstanced(cardGeo, kpiMat, 3);
  SCRATCH_OBJ.rotation.set(0, 0, 0);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let i = 0; i < 3; i++) {
    SCRATCH_OBJ.position.set(0.34 + i * 0.4, y0 + 0.035, 0.86);
    SCRATCH_OBJ.updateMatrix();
    cards.setMatrixAt(i, SCRATCH_OBJ.matrix);
  }
  cards.instanceMatrix.needsUpdate = true;
  group.add(freezeStatic(cards));

  let barsSettledRest = false;

  return {
    kind: "bi",
    stepIndex: 3,
    group,
    hitTarget,
    update(activeMix, hoverMix, time) {
      updateDeck(activeMix, hoverMix, time);
      const isResting = activeMix < REST_EPSILON && hoverMix < REST_EPSILON;
      const a = isResting ? 0 : activeMix;
      const h = isResting ? 0 : hoverMix;

      // Margin gauge keeps rotating gently even when resting
      gaugeArc.rotation.z = time * (0.15 + a * 0.45);

      if (isResting && barsSettledRest) return;
      barsSettledRest = isResting;

      const lift = Math.max(a, h * 0.5);
      splineMat.color.copy(COLOR_CACHE.inactiveMetal).lerp(COLOR_CACHE.activeMetal, lift);
      splineMat.emissiveIntensity = 0.15 + a * 0.95;
      nodeMat.emissiveIntensity = 0.2 + a * 1.1;
      dropMat.opacity = 0.2 + a * 0.55;
      gaugeArcMat.emissiveIntensity = 0.3 + a * 0.9;
      kpiMat.emissiveIntensity = a * 0.32;

      updateBars(a, lift, time);
    },
  };
}

