import {
  BoxGeometry,
  CylinderGeometry,
  EdgesGeometry,
  MeshBasicMaterial,
  PlaneGeometry,
  type Group,
  type Mesh,
} from "three";
import { buildBiLayer } from "./layers/biLayer";
import { buildCoreLayer } from "./layers/coreLayer";
import {
  DECK_BEVEL_SIZE,
  DECK_BEVEL_THICK,
  DECK_CHAMFER,
  DECK_CORE_DEPTH,
  DECK_HALF,
  type LayerHandle,
  type SharedDeckAssets,
  type StackAssembly,
} from "./layers/deckBase";
import { buildEdgeLayer } from "./layers/edgeLayer";
import { buildGatewayLayer } from "./layers/gatewayLayer";
import { buildGroundAndBus } from "./layers/telemetryBus";
import { createBeveledDeckGeometry, createDeckPlateGeometry } from "./stackGeometry";
import type { ResourceTracker } from "./stackMaterials";
import { createRadialGlowTexture } from "./stackTextures";

export type { LayerHandle, StackAssembly } from "./layers/deckBase";

/**
 * Builds the single-stage north.cloud Obsidian & Nebula Lavender isometric architecture assembly:
 * - 4 distinct hero sculptures mounted on their own octagonal pedestal groups (only 1 visible at a time)
 * - Ground 1024px Swiss blueprint turntable reticle & ambient contact shadow
 * - 4 corner blueprint calibration pillars & orbital telemetry conduits
 */
export function buildArchitectureAssembly(
  root: Group,
  tracker: ResourceTracker,
  maxAnisotropy = 8,
): StackAssembly {
  const deckGeo = tracker.trackGeo(
    createBeveledDeckGeometry(
      DECK_HALF,
      DECK_CHAMFER,
      DECK_CORE_DEPTH,
      DECK_BEVEL_THICK,
      DECK_BEVEL_SIZE,
    ),
  );
  const shared: SharedDeckAssets = {
    deckGeo,
    trimGeo: tracker.trackGeo(
      createBeveledDeckGeometry(DECK_HALF + 0.032, DECK_CHAMFER, 0.032, 0.01, 0.014),
    ),
    plateGeo: tracker.trackGeo(createDeckPlateGeometry(DECK_HALF - 0.075, DECK_CHAMFER * 0.85)),
    edgeGeo: tracker.trackGeo(new EdgesGeometry(deckGeo, 22)),
    pinGeo: tracker.trackGeo(new CylinderGeometry(0.062, 0.072, 0.07, 12)),
    haloGeo: tracker.trackGeo(new PlaneGeometry(4.65, 4.65)),
    hitGeo: tracker.trackGeo(new BoxGeometry(3.88, 1.85, 3.88)),
    hitMat: tracker.trackMat(new MeshBasicMaterial({ visible: false })),
    glowTex: tracker.trackTex(
      createRadialGlowTexture(
        "rgba(213, 145, 254, 0.62)",
        "rgba(185, 104, 255, 0.22)",
        "rgba(213, 145, 254, 0)",
      ),
    ),
    maxAnisotropy,
  };

  const layers: LayerHandle[] = [
    buildEdgeLayer(tracker, shared),
    buildGatewayLayer(tracker, shared),
    buildCoreLayer(tracker, shared),
    buildBiLayer(tracker, shared),
  ];

  const hitTargets: Mesh[] = [];
  for (let i = 0; i < layers.length; i++) {
    root.add(layers[i].group);
    hitTargets.push(layers[i].hitTarget);
  }

  const updateBus = buildGroundAndBus(root, tracker, maxAnisotropy);

  return { layers, hitTargets, updateBus };
}
