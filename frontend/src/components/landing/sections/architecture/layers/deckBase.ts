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
  type LayerKind,
  type ResourceTracker,
} from "../stackMaterials";
import { createDeckSurfaceTexture, type createRadialGlowTexture } from "../stackTextures";

export type LayerHandle = {
  kind: LayerKind;
  stepIndex: number;
  group: Group;
  /** Lightweight 12-triangle invisible bounding hull for fast non-recursive raycasting. */
  hitTarget: Mesh;
  /** Updates layer colors, emissive intensity, halo opacity & bespoke kinetic motion. */
  update: (activeMix: number, hoverMix: number, time: number) => void;
};

export type StackAssembly = {
  layers: LayerHandle[];
  hitTargets: Mesh[];
  updateBus: (activeStep: number, time: number, layerYs: ArrayLike<number>) => void;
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
export const DECK_CHAMFER = 0.28;
export const DECK_CORE_DEPTH = 0.13;
export const DECK_BEVEL_THICK = 0.032;
export const DECK_BEVEL_SIZE = 0.038;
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

/** Creates an InstancedMesh with frustum culling disabled (all instances stay within stack bounds). */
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

  // Lightweight 12-triangle raycast hull (material.visible=false => 0 draw calls, hits cleanly)
  const hitTarget = new Mesh(shared.hitGeo, shared.hitMat);
  hitTarget.position.y = 0.28;
  hitTarget.userData.stepIndex = stepIndex;
  freezeStatic(hitTarget);
  group.add(hitTarget);

  // Main beveled obsidian-metallic slab
  const bodyMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.obsidianBody,
    roughness: 0.42,
    metalness: 0.55,
  });
  group.add(freezeStatic(new Mesh(shared.deckGeo, bodyMat)));

  // Subtle recessed metallic waist band for layered industrial depth
  const trimMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.gunmetal,
    roughness: 0.34,
    metalness: 0.68,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const trimMesh = new Mesh(shared.trimGeo, trimMat);
  trimMesh.position.y = -0.018;
  group.add(freezeStatic(trimMesh));

  // Dual-state procedural blueprint deck top plate (cross-fades cleanly via opacity)
  const inactiveTex = tracker.trackTex(
    createDeckSurfaceTexture(kind, false, shared.maxAnisotropy),
  );
  const activeTex = tracker.trackTex(
    createDeckSurfaceTexture(kind, true, shared.maxAnisotropy),
  );

  const inactivePlateMat = makeStandardMat(tracker, {
    map: inactiveTex,
    roughness: 0.52,
    metalness: 0.22,
  });
  const activePlateMat = makeStandardMat(tracker, {
    map: activeTex,
    roughness: 0.32,
    metalness: 0.12,
    emissive: STACK_PALETTE.lavender,
    emissiveMap: activeTex,
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const inactivePlate = new Mesh(shared.plateGeo, inactivePlateMat);
  inactivePlate.position.y = DECK_TOP_Y + 0.003;
  const activePlate = new Mesh(shared.plateGeo, activePlateMat);
  activePlate.position.y = DECK_TOP_Y + 0.006;
  group.add(freezeStatic(inactivePlate), freezeStatic(activePlate));

  // Crisp architectural bevel wireframe rim
  const edgeMat = tracker.trackMat(
    new LineBasicMaterial({
      color: COLOR_CACHE.inactiveEdge.clone(),
      transparent: true,
      opacity: 0.42,
    }),
  );
  group.add(freezeStatic(new LineSegments(shared.edgeGeo, edgeMat)));

  // Corner precision anchor pins (4 lugs batched into 1 static InstancedMesh)
  const pinMat = makeStandardMat(tracker, {
    color: STACK_PALETTE.titanium,
    roughness: 0.28,
    metalness: 0.78,
    emissive: STACK_PALETTE.lavender,
    emissiveIntensity: 0,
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
    SCRATCH_OBJ.position.set(pinCoords[i][0], DECK_TOP_Y + 0.03, pinCoords[i][1]);
    SCRATCH_OBJ.updateMatrix();
    pins.setMatrixAt(i, SCRATCH_OBJ.matrix);
  }
  pins.instanceMatrix.needsUpdate = true;
  group.add(freezeStatic(pins));

  // Luminous lavender under-glow projection halo beneath the active slab
  const haloMat = tracker.trackMat(
    new MeshBasicMaterial({
      map: shared.glowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    }),
  );
  const halo = new Mesh(shared.haloGeo, haloMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -DECK_TOP_Y - 0.04;
  group.add(freezeStatic(halo));

  let deckSettledRest = false;
  let lastStaticA = -1;
  let lastStaticH = -1;

  const updateDeck = (activeMix: number, hoverMix: number, time: number) => {
    const isResting = activeMix < REST_EPSILON && hoverMix < REST_EPSILON;
    if (isResting && deckSettledRest) return;
    deckSettledRest = isResting;

    const a = isResting ? 0 : activeMix;
    const h = isResting ? 0 : hoverMix;
    const pulse = isResting ? 1 : 0.88 + 0.12 * Math.sin(time * 2.6 + stepIndex * 0.8);

    if (
      isResting ||
      Math.abs(a - lastStaticA) > 0.0005 ||
      Math.abs(h - lastStaticH) > 0.0005
    ) {
      lastStaticA = a;
      lastStaticH = h;
      const lift = Math.max(a, h * 0.45);

      bodyMat.color
        .copy(COLOR_CACHE.inactiveBody)
        .lerp(COLOR_CACHE.hoverBody, h * (1 - a))
        .lerp(COLOR_CACHE.activeBody, a);

      trimMat.color
        .copy(COLOR_CACHE.inactiveAccent)
        .lerp(COLOR_CACHE.hoverAccent, h * (1 - a))
        .lerp(COLOR_CACHE.activeAccent, a);
      trimMat.emissive.copy(COLOR_CACHE.activeEmissive);

      const plateOpacity = Math.min(1, a + h * 0.28);
      activePlate.visible = plateOpacity > 0.004;
      activePlateMat.opacity = plateOpacity;

      edgeMat.color
        .copy(COLOR_CACHE.inactiveEdge)
        .lerp(COLOR_CACHE.hoverEdge, h * (1 - a))
        .lerp(COLOR_CACHE.activeEdge, a);
      edgeMat.opacity = 0.36 + lift * 0.62;

      pinMat.color.copy(COLOR_CACHE.inactiveMetal).lerp(COLOR_CACHE.activeMetal, lift);
      pinMat.emissiveIntensity = a * 0.7;
    }

    trimMat.emissiveIntensity = a * 0.45 * pulse + h * 0.1;
    activePlateMat.emissiveIntensity = a * 0.62 * pulse + h * 0.16;

    const haloOpacity = a * 0.62 * pulse + h * 0.12;
    halo.visible = haloOpacity > 0.004;
    haloMat.opacity = haloOpacity;
  };

  return { group, hitTarget, updateDeck };
}

