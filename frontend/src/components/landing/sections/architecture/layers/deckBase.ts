import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  type MeshStandardMaterialParameters,
} from "three";
import {
  COLOR_CACHE,
  makeInstancedEmissiveStandardMat,
  makeStandardMat,
  STACK_PALETTE,
  STEP_ACCENT_COLORS,
  type LayerKind,
  type ResourceTracker,
} from "../stackMaterials";
import { createDeckSurfaceTexture, type createRadialGlowTexture } from "../stackTextures";

export type LayerHandle = {
  kind: LayerKind;
  stepIndex: number;
  /** Root group containing both the solid octagonal pedestal and the folding 3D payloadGroup. */
  group: Group;
  /** Child group above DECK_TOP_Y holding all bespoke 3D objects; folds/unfolds during 180° turntable spins. */
  payloadGroup: Group;
  /** Lightweight 12-triangle invisible bounding hull for fast non-recursive raycasting. */
  hitTarget: Mesh;
  /** Updates active step colors, emissive intensity, halo opacity & bespoke kinetic motion. */
  update: (activeMix: number, hoverMix: number, time: number) => void;
};

export type StackAssembly = {
  layers: LayerHandle[];
  hitTargets: Mesh[];
  updateBus: (activeStep: number, time: number, transitionMix: number) => void;
};

export type SharedDeckAssets = {
  deckGeo: BufferGeometry;
  trimGeo: BufferGeometry;
  plateGeo: BufferGeometry;
  edgeGeo: BufferGeometry;
  pinGeo: BufferGeometry;
  haloGeo: BufferGeometry;
  hitGeo: BufferGeometry;
  hitMat: MeshBasicMaterial;
  glowTex: ReturnType<typeof createRadialGlowTexture>;
  maxAnisotropy: number;
};

export const DECK_HALF = 1.88;
export const DECK_CHAMFER = 0.3;
export const DECK_CORE_DEPTH = 0.16;
export const DECK_BEVEL_THICK = 0.038;
export const DECK_BEVEL_SIZE = 0.042;
export const DECK_TOP_Y = DECK_CORE_DEPTH * 0.5 + DECK_BEVEL_THICK;
export const REST_EPSILON = 0.0005;

// Module-scoped zero-allocation scratch helpers reused across all updates
export const SCRATCH_OBJ = new Object3D();
export const SCRATCH_COLOR = new Color();

/** Freezes local matrix auto-updates for meshes that never move relative to their parent. */
export function freezeStatic<T extends Object3D>(obj: T): T {
  obj.updateMatrix();
  obj.matrixAutoUpdate = false;
  return obj;
}

/** Creates an InstancedMesh with frustum culling disabled (all instances stay within pedestal bounds). */
export function createInstanced(
  geo: BufferGeometry,
  mat: ConstructorParameters<typeof InstancedMesh>[1],
  count: number,
  dynamic = false,
): InstancedMesh {
  const mesh = new InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  if (dynamic) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  }
  return mesh;
}

/** Creates a dynamic InstancedMesh wired with a per-instance `aEmissive` float attribute. */
export function createEmissiveInstanced(
  tracker: ResourceTracker,
  geo: BufferGeometry,
  matOpts: MeshStandardMaterialParameters,
  count: number,
) {
  const emissiveArr = new Float32Array(count);
  const emissiveAttr = new InstancedBufferAttribute(emissiveArr, 1);
  emissiveAttr.setUsage(DynamicDrawUsage);
  geo.setAttribute("aEmissive", emissiveAttr);

  const mat = makeInstancedEmissiveStandardMat(tracker, matOpts);
  const mesh = createInstanced(geo, mat, count, true);
  return { mesh, emissiveArr, emissiveAttr };
}

export function createBaseDeck(
  tracker: ResourceTracker,
  kind: LayerKind,
  stepIndex: number,
  shared: SharedDeckAssets,
) {
  const group = new Group();
  const payloadGroup = new Group();
  group.add(payloadGroup);

  const stepAccent = STEP_ACCENT_COLORS[stepIndex] ?? STEP_ACCENT_COLORS[0];

  // Lightweight 12-triangle raycast hull covering pedestal + 3D diorama height
  const hitTarget = new Mesh(shared.hitGeo, shared.hitMat);
  hitTarget.position.y = 0.52;
  hitTarget.userData.stepIndex = stepIndex;
  freezeStatic(hitTarget);
  group.add(hitTarget);

  // Main beveled Midnight-Obsidian slab
  const bodyMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianDeep,
    roughness: 0.34,
    metalness: 0.68,
  });
  group.add(freezeStatic(new Mesh(shared.deckGeo, bodyMat)));

  // Recessed GTA 6 Sunset neon waist band around the pedestal perimeter
  const trimMat = makeStandardMat(tracker, {
    color: stepAccent,
    roughness: 0.24,
    metalness: 0.72,
    emissive: stepAccent,
    emissiveIntensity: 0.42,
  });
  const trimMesh = new Mesh(shared.trimGeo, trimMat);
  trimMesh.position.y = -0.02;
  group.add(freezeStatic(trimMesh));

  // High-definition 1024px active schematic top plate
  const activeTex = tracker.trackTex(
    createDeckSurfaceTexture(kind, true, shared.maxAnisotropy),
  );
  const activePlateMat = makeStandardMat(tracker, {
    map: activeTex,
    roughness: 0.28,
    metalness: 0.18,
    emissive: stepAccent,
    emissiveMap: activeTex,
    emissiveIntensity: 0.38,
  });

  const activePlate = new Mesh(shared.plateGeo, activePlateMat);
  activePlate.position.y = DECK_TOP_Y + 0.004;
  group.add(freezeStatic(activePlate));

  // Razor-crisp architectural bevel wireframe rim
  const edgeMat = tracker.trackMat(
    new LineBasicMaterial({
      color: COLOR_CACHE.activeEdge.clone(),
      transparent: true,
      opacity: 0.76,
    }),
  );
  group.add(freezeStatic(new LineSegments(shared.edgeGeo, edgeMat)));

  // Corner precision anchor pins (4 lugs batched into 1 static InstancedMesh)
  const pinMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.lavenderSoft,
    roughness: 0.22,
    metalness: 0.84,
    emissive: stepAccent,
    emissiveIntensity: 0.35,
  });
  const pins = createInstanced(shared.pinGeo, pinMat, 4);
  const pinOffset = DECK_HALF - 0.24;
  const pinCoords: ReadonlyArray<readonly [number, number]> = [
    [-pinOffset, -pinOffset],
    [pinOffset, -pinOffset],
    [-pinOffset, pinOffset],
    [pinOffset, pinOffset],
  ];
  SCRATCH_OBJ.rotation.set(0, 0, 0);
  SCRATCH_OBJ.scale.set(1, 1, 1);
  for (let i = 0; i < 4; i++) {
    SCRATCH_OBJ.position.set(pinCoords[i][0], DECK_TOP_Y + 0.035, pinCoords[i][1]);
    SCRATCH_OBJ.updateMatrix();
    pins.setMatrixAt(i, SCRATCH_OBJ.matrix);
  }
  pins.instanceMatrix.needsUpdate = true;
  group.add(freezeStatic(pins));

  // Luminous Vice Sunset under-glow projection halo beneath the pedestal
  const haloMat = tracker.trackMat(
    new MeshBasicMaterial({
      map: shared.glowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    }),
  );
  const halo = new Mesh(shared.haloGeo, haloMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -DECK_TOP_Y - 0.06;
  group.add(freezeStatic(halo));

  const updateDeck = (activeMix: number, hoverMix: number, time: number) => {
    const a = Math.max(0.25, activeMix);
    const h = hoverMix;
    const pulse = 0.9 + 0.1 * Math.sin(time * 2.6 + stepIndex * 0.8);

    bodyMat.color.copy(COLOR_CACHE.activeBody).lerp(COLOR_CACHE.hoverBody, h * 0.6);
    trimMat.emissiveIntensity = (0.48 * a + h * 0.25) * pulse;
    activePlateMat.emissiveIntensity = (0.42 * a + h * 0.22) * pulse;
    edgeMat.opacity = Math.min(1, 0.68 * a + 0.24 + h * 0.18);
    pinMat.emissiveIntensity = 0.35 * a + h * 0.35;
    haloMat.opacity = (0.52 * a + h * 0.18) * pulse;
  };

  return { group, payloadGroup, hitTarget, updateDeck };
}
