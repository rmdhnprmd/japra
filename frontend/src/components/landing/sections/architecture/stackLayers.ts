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
 * Builds the complete 4-layer sculptural ERP architecture assembly:
 * - 4 distinct beveled hardware decks with bespoke 3D domain objects (instanced & static-frozen)
 * - Ground Swiss blueprint reticle & ambient contact shadow
 * - 4 vertical corner blueprint alignment rails
 * - 3 vertical fiber-optic telemetry conduits with 9 instanced flowing data packets
 */
export function buildArchitectureAssembly(
  root: Group,
  tracker: ResourceTracker,
  maxAnisotropy = 4,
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
      createBeveledDeckGeometry(DECK_HALF + 0.025, DECK_CHAMFER, 0.026, 0.008, 0.012),
    ),
    plateGeo: tracker.trackGeo(createDeckPlateGeometry(DECK_HALF - 0.08, DECK_CHAMFER * 0.85)),
    edgeGeo: tracker.trackGeo(new EdgesGeometry(deckGeo, 24)),
    pinGeo: tracker.trackGeo(new CylinderGeometry(0.055, 0.065, 0.06, 8)),
    haloGeo: tracker.trackGeo(new PlaneGeometry(4.45, 4.45)),
    hitGeo: tracker.trackGeo(new BoxGeometry(3.84, 0.88, 3.84)),
    hitMat: tracker.trackMat(new MeshBasicMaterial({ visible: false })),
    glowTex: tracker.trackTex(
      createRadialGlowTexture(
        "rgba(213, 145, 254, 0.62)",
        "rgba(168, 85, 247, 0.22)",
        "rgba(168, 85, 247, 0)",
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
