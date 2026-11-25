export type DitherBannerVariant =
  | "polyhedron"
  | "vault"
  | "orbital"
  | "saturn"
  | "milkyway"
  | "ufo";

export const FG_MODE = {
  NONE: 0,
  STATIC: 1,
  PLANET_LIT: 2,
  MOON_LIT: 3,
  SATURN_BODY: 4,
  SUN_SURFACE: 5,
  SUN_PROMINENCE: 6,
  SATURN_OUTER_RING: 7,
  SATURN_INNER_RING: 8,
  SHIP_HULL: 9,
  THRUSTER_PLUME: 10,
  UFO_HULL: 11,
  UFO_RIM_LIGHT: 12,
  UFO_BEAM: 13,
  MILKYWAY_SPARKLE: 14,
} as const;

export const BG_MODE = {
  NONE: 0,
  MAX: 1,
  SET: 2,
} as const;

export const PINPOINT_KIND = {
  NONE: 0,
  STATIC: 1,
  TWINKLE: 2,
} as const;

export const VAULT_ECLIPSE_ZONE = {
  NONE: 0,
  CORONA: 1,
  STATIC: 2,
} as const;

export type CosmosStar = {
  x: number;
  y: number;
  kind: "big" | "med" | "dot";
  phase: number;
};

export type CosmosPlanet = {
  x: number;
  y: number;
  r: number;
  style: "crater" | "banded" | "solid";
  hasRing?: boolean;
};

export type CosmosComet = {
  hx: number;
  hy: number;
  dirX: number;
  dirY: number;
  len: number;
};

export type ActivePlanet = {
  planet: CosmosPlanet;
  lightDirX?: number;
  lightDirY?: number;
};

export type OrbitalSetup = {
  sunR: number;
  sunX: number;
  sunY: number;
  orbitRadii: readonly number[];
  solarComets: readonly CosmosComet[];
  solarPlanets: readonly CosmosPlanet[];
};

export type OrbitalGridBuffers = {
  sunX: number;
  sunY: number;
  sunR: number;
  inCoronaZone: Uint8Array;
  dSun: Float32Array;
  radialFalloffPow: Float32Array;
  sunCos9: Float32Array;
  sunSin9: Float32Array;
  sunCos5: Float32Array;
  sunSin5: Float32Array;
  sunSinX19: Float32Array;
  sunCosX19: Float32Array;
  sunCosY19: Float32Array;
  sunSinY19: Float32Array;
  sunSinD28: Float32Array;
  sunCosD28: Float32Array;
};

export type VaultGridBuffers = {
  vaultR: number;
  vaultWaveCell: Uint8Array;
  vaultWaveColY: Float32Array;
  inVaultEclipseZone: Uint8Array;
  vaultStaticVal: Float32Array;
  vaultCos14: Float32Array;
  vaultSin14: Float32Array;
  vaultBaseTerm: Float32Array;
  vaultRadialFadePow: Float32Array;
};

export type GridCache = {
  variant: DitherBannerVariant;
  cols: number;
  rows: number;
  total: number;
  aspect: number;
  px: Float32Array;
  py: Float32Array;
  bayerScaled: Float32Array;
  nebBandProfile: Float32Array;
  nebSinA: Float32Array;
  nebCosA: Float32Array;
  nebCosB: Float32Array;
  nebSinB: Float32Array;
  nebMaxVal: Float32Array;
  nebThresh: Float32Array;
  pinpointKind: Uint8Array;
  pinpointPhase: Float32Array;
  bgMode: Uint8Array;
  bgVal: Float32Array;
  starClear: Uint8Array;
  starConstVal: Float32Array;
  starPulseIdx: Int16Array;
  starPulseWeight: Float32Array;
  activeStars: readonly CosmosStar[];
  starPulses: Float32Array;
  fgMode: Uint8Array;
  fgVal1: Float32Array;
  fgVal2: Float32Array;
  fgBase: Float32Array;
  fgNx: Float32Array;
  fgNy: Float32Array;
  fgRimMin: Float32Array;
  planetCellIdx: Int8Array;
  activePlanets: ActivePlanet[];
  orbital: OrbitalGridBuffers | null;
  vault: VaultGridBuffers | null;
  cellLevels: Uint8Array;
  clearCells: Int32Array;
  drawCells: Int32Array;
  /** Compacted indices of cells whose density varies over time when pointer light is settled. */
  idleAnimatedCells: Int32Array;
  idleAnimatedCount: number;
  /** Compacted indices of cells whose density depends on pointer light (lx, ly). */
  lightSensitiveCells: Int32Array;
  lightSensitiveCount: number;
};
