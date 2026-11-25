import {
  Color,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
  type Texture,
} from "three";

export type LayerKind = "edge" | "kernel" | "core" | "bi";

/**
 * JapraERP / north.cloud Landing Page 3D material palette:
 * Deep Obsidian Black & Gunmetal Slate chassis for high contrast on the #afb8c2 blueprint,
 * paired with Nebula Lavender (#d591fe), Electric Violet (#b968ff), Mint-Emerald (#34d399),
 * Slate-Silver (#cbd5e1), and Alabaster (#f8fcfd).
 */
export const STACK_PALETTE = {
  obsidianDeep: 0x111318,
  obsidianBody: 0x181b22,
  obsidianElevated: 0x222732,
  gunmetal: 0x2f3644,
  titanium: 0x6f7a8a,
  silverBright: 0xcbd5e1,
  alabaster: 0xf8fcfd,
  lavender: 0xd591fe,
  lavenderMid: 0xb968ff,
  lavenderDeep: 0x7c3aed,
  lavenderSoft: 0xe9c4ff,
  emerald: 0x34d399,
  mintSoft: 0x6ee7b7,
} as const;

export const STEP_ACCENT_COLORS = [
  new Color(STACK_PALETTE.lavender),
  new Color(STACK_PALETTE.lavenderMid),
  new Color(STACK_PALETTE.emerald),
  new Color(STACK_PALETTE.lavender),
] as const;

export const COLOR_CACHE = {
  inactiveBody: new Color(0x13151a),
  activeBody: new Color(0x251933),
  hoverBody: new Color(0x2f2042),
  inactiveAccent: new Color(0x2a303c),
  activeAccent: new Color(STACK_PALETTE.lavender),
  hoverAccent: new Color(STACK_PALETTE.lavenderSoft),
  inactiveMetal: new Color(0x525b6b),
  activeMetal: new Color(STACK_PALETTE.lavenderSoft),
  inactiveEmissive: new Color(0x000000),
  activeEmissive: new Color(STACK_PALETTE.lavenderMid),
  activeEmissiveBright: new Color(STACK_PALETTE.lavender),
  emeraldEmissive: new Color(STACK_PALETTE.emerald),
  inactiveEdge: new Color(0x707b8c),
  activeEdge: new Color(0xf8fcfd),
  hoverEdge: new Color(0xd591fe),
  alabaster: new Color(STACK_PALETTE.alabaster),
  lavender: new Color(STACK_PALETTE.lavender),
  lavenderMid: new Color(STACK_PALETTE.lavenderMid),
  lavenderDeep: new Color(STACK_PALETTE.lavenderDeep),
  lavenderSoft: new Color(STACK_PALETTE.lavenderSoft),
  emerald: new Color(STACK_PALETTE.emerald),
  mintSoft: new Color(STACK_PALETTE.mintSoft),
  silver: new Color(STACK_PALETTE.silverBright),
} as const;

/** Tracks all GPU resources created for the stage so unmount disposes 100% cleanly. */
export class ResourceTracker {
  private readonly geometries = new Set<BufferGeometry>();
  private readonly materials = new Set<Material>();
  private readonly textures = new Set<Texture>();

  trackGeo<T extends BufferGeometry>(geo: T): T {
    this.geometries.add(geo);
    return geo;
  }

  trackMat<T extends Material>(mat: T): T {
    this.materials.add(mat);
    return mat;
  }

  trackTex<T extends Texture>(tex: T): T {
    this.textures.add(tex);
    return tex;
  }

  disposeAll(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
  }
}

/** Creates a standard PBR metallic-obsidian material registered in the tracker. */
export function makeStandardMat(
  tracker: ResourceTracker,
  opts: ConstructorParameters<typeof MeshStandardMaterial>[0],
): MeshStandardMaterial {
  return tracker.trackMat(new MeshStandardMaterial(opts));
}

/**
 * Standard PBR material extended with a per-instance `aEmissive` float attribute so
 * animated InstancedMeshes (24 SoD fins, ledger caps, BI histogram caps) render in
 * 1 draw call while preserving exact per-instance emissive intensity modulation.
 */
export function makeInstancedEmissiveStandardMat(
  tracker: ResourceTracker,
  opts: ConstructorParameters<typeof MeshStandardMaterial>[0],
): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({
    ...opts,
    color: 0xffffff,
    emissiveIntensity: 1,
  });
  mat.customProgramCacheKey = () => "instanced-emissive-v1";
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aEmissive;\nvarying float vEmissive;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvEmissive = aEmissive;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vEmissive;")
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vEmissive;",
      );
  };
  return tracker.trackMat(mat);
}

/**
 * Unlit transparent material extended with a per-instance `aAlpha` float attribute so
 * all telemetry bus packets share 1 InstancedMesh draw call and 1 material.
 */
export function makeInstancedAlphaBasicMat(tracker: ResourceTracker): MeshBasicMaterial {
  const mat = new MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 1,
    depthWrite: false,
  });
  mat.customProgramCacheKey = () => "instanced-alpha-v1";
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aAlpha;\nvarying float vAlpha;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAlpha = aAlpha;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vAlpha;")
      .replace("#include <alphamap_fragment>", "#include <alphamap_fragment>\ndiffuseColor.a *= vAlpha;");
  };
  return tracker.trackMat(mat);
}
