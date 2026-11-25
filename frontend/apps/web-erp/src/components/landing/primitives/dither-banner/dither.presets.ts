import type {
  CosmosComet,
  CosmosPlanet,
  CosmosStar,
  OrbitalSetup,
} from "./dither.types";

export const COSMOS_STARS: readonly CosmosStar[] = [
  // Near Saturn (visible on mobile & desktop)
  { x: -0.48, y: -0.37, kind: "big", phase: 0.4 },
  { x: 0.56, y: -0.37, kind: "big", phase: 1.9 },
  { x: -0.62, y: 0.37, kind: "big", phase: 3.1 },
  { x: 0.52, y: 0.38, kind: "med", phase: 4.4 },
  { x: -0.18, y: -0.41, kind: "med", phase: 0.9 },
  { x: 0.22, y: -0.42, kind: "dot", phase: 2.5 },
  { x: -0.24, y: 0.41, kind: "dot", phase: 5.1 },
  { x: 0.18, y: 0.42, kind: "med", phase: 1.2 },
  { x: -0.86, y: 0.38, kind: "med", phase: 2.8 },
  { x: 0.88, y: -0.38, kind: "dot", phase: 4.0 },
  { x: 0.94, y: -0.02, kind: "med", phase: 5.5 },
  { x: -0.92, y: 0.02, kind: "dot", phase: 1.5 },
  // Mid wings (tablet & desktop)
  { x: -1.14, y: 0.08, kind: "med", phase: 3.7 },
  { x: -1.16, y: -0.40, kind: "dot", phase: 2.0 },
  { x: -1.36, y: -0.04, kind: "big", phase: 5.4 },
  { x: -1.48, y: 0.38, kind: "med", phase: 2.1 },
  { x: -1.68, y: -0.36, kind: "big", phase: 0.6 },
  { x: -1.86, y: -0.38, kind: "dot", phase: 4.6 },
  { x: -1.96, y: 0.38, kind: "med", phase: 1.3 },
  { x: 1.18, y: -0.02, kind: "big", phase: 4.1 },
  { x: 1.28, y: 0.36, kind: "med", phase: 1.6 },
  { x: 1.38, y: -0.37, kind: "med", phase: 3.3 },
  { x: 1.62, y: 0.38, kind: "big", phase: 5.8 },
  { x: 1.84, y: -0.38, kind: "dot", phase: 0.8 },
  { x: 1.94, y: 0.14, kind: "med", phase: 3.0 },
  // Outer wings (desktop)
  { x: -2.06, y: -0.38, kind: "dot", phase: 2.8 },
  { x: -2.14, y: 0.04, kind: "med", phase: 0.2 },
  { x: -2.38, y: -0.39, kind: "med", phase: 4.8 },
  { x: -2.44, y: 0.21, kind: "med", phase: 1.4 },
  { x: -2.56, y: 0.38, kind: "big", phase: 3.9 },
  { x: -2.68, y: -0.35, kind: "big", phase: 5.2 },
  { x: -2.72, y: 0.06, kind: "dot", phase: 2.4 },
  { x: -2.26, y: -0.36, kind: "dot", phase: 3.6 },
  { x: 2.08, y: -0.02, kind: "big", phase: 0.7 },
  { x: 2.12, y: 0.37, kind: "med", phase: 2.3 },
  { x: 2.18, y: -0.39, kind: "dot", phase: 4.5 },
  { x: 2.48, y: -0.14, kind: "dot", phase: 1.1 },
  { x: 2.58, y: -0.38, kind: "big", phase: 3.5 },
  { x: 2.66, y: 0.37, kind: "med", phase: 5.6 },
  { x: 2.72, y: -0.04, kind: "dot", phase: 1.8 },
  { x: 2.26, y: 0.14, kind: "dot", phase: 4.9 },
];

export const COSMOS_PLANETS: readonly CosmosPlanet[] = [
  // Inner right cratered planet (visible on mobile & desktop)
  { x: 0.96, y: 0.24, r: 0.145, style: "crater" },
  // Mid-left cluster: large banded ice giant + moonlets + cratered world
  { x: -1.68, y: 0.14, r: 0.245, style: "banded" },
  { x: -1.42, y: -0.28, r: 0.095, style: "crater" },
  { x: -1.26, y: 0.33, r: 0.068, style: "solid" },
  { x: -1.98, y: 0.22, r: 0.056, style: "crater" },
  // Mid-right cluster: secondary ringed planet + moonlets
  { x: 1.66, y: -0.06, r: 0.192, style: "banded", hasRing: true },
  { x: 1.14, y: -0.30, r: 0.075, style: "crater" },
  { x: 1.42, y: 0.34, r: 0.062, style: "solid" },
  { x: 2.04, y: -0.29, r: 0.064, style: "crater" },
  // Outer-left wing: large cratered world + banded moon + tiny moonlet
  { x: -2.48, y: -0.10, r: 0.222, style: "crater" },
  { x: -2.28, y: 0.31, r: 0.088, style: "banded" },
  { x: -2.68, y: 0.28, r: 0.052, style: "solid" },
  // Outer-right wing: large banded giant + cratered planetoid + tiny moonlet
  { x: 2.46, y: 0.14, r: 0.222, style: "banded" },
  { x: 2.38, y: -0.29, r: 0.092, style: "crater" },
  { x: 2.68, y: -0.17, r: 0.052, style: "solid" },
];

export const COSMOS_COMETS: readonly CosmosComet[] = [
  { hx: 0.68, hy: -0.34, dirX: 0.94, dirY: -0.34, len: 0.34 },
  { hx: -2.04, hy: 0.36, dirX: -0.94, dirY: 0.34, len: 0.28 },
];

export const ORBITAL_STARS: readonly CosmosStar[] = [
  { x: -0.82, y: -0.41, kind: "med", phase: 0.4 },
  { x: -0.44, y: 0.40, kind: "big", phase: 1.8 },
  { x: -0.22, y: -0.38, kind: "big", phase: 3.1 },
  { x: 0.08, y: 0.40, kind: "med", phase: 4.3 },
  { x: 0.36, y: -0.39, kind: "dot", phase: 1.1 },
  { x: 0.78, y: 0.39, kind: "big", phase: 2.6 },
  { x: 1.12, y: -0.38, kind: "med", phase: 5.0 },
  { x: 1.38, y: -0.02, kind: "big", phase: 0.9 },
  { x: 1.66, y: 0.38, kind: "med", phase: 3.7 },
  { x: 1.94, y: -0.38, kind: "med", phase: 2.2 },
  { x: 1.98, y: 0.24, kind: "big", phase: 4.8 },
  { x: -1.88, y: -0.41, kind: "dot", phase: 1.5 },
  { x: -1.90, y: 0.40, kind: "med", phase: 3.4 },
];

export const VAULT_STARS: readonly CosmosStar[] = [
  { x: -0.46, y: -0.39, kind: "big", phase: 0.7 },
  { x: 0.48, y: -0.38, kind: "med", phase: 2.1 },
  { x: -0.52, y: 0.39, kind: "med", phase: 3.9 },
  { x: 0.44, y: 0.39, kind: "big", phase: 5.2 },
  { x: -1.06, y: -0.38, kind: "med", phase: 1.4 },
  { x: -1.36, y: 0.39, kind: "big", phase: 4.1 },
  { x: 1.08, y: -0.37, kind: "big", phase: 2.8 },
  { x: 1.16, y: 0.38, kind: "dot", phase: 0.3 },
  { x: -1.72, y: -0.36, kind: "big", phase: 3.3 },
  { x: -1.88, y: 0.34, kind: "dot", phase: 5.6 },
  { x: 1.72, y: -0.36, kind: "med", phase: 1.9 },
  { x: 1.88, y: 0.37, kind: "big", phase: 4.5 },
];

export const VAULT_COMETS: readonly CosmosComet[] = [
  { hx: -0.98, hy: 0.34, dirX: -0.92, dirY: 0.39, len: 0.28 },
  { hx: 1.06, hy: -0.34, dirX: 0.93, dirY: -0.37, len: 0.30 },
];

export const VAULT_PLANETS: readonly CosmosPlanet[] = [
  { x: 0.80, y: 0.16, r: 0.135, style: "banded", hasRing: true },
  { x: -1.44, y: 0.15, r: 0.155, style: "crater" },
  { x: 1.46, y: -0.14, r: 0.165, style: "banded" },
  { x: 1.72, y: 0.12, r: 0.048, style: "solid" },
];

export const MILKYWAY_STARS: readonly CosmosStar[] = [
  // Dense edge-to-edge starfield across inner, mid, and outer wings
  { x: -1.04, y: -0.36, kind: "big", phase: 0.5 },
  { x: -0.68, y: -0.38, kind: "med", phase: 2.4 },
  { x: -0.18, y: -0.37, kind: "big", phase: 1.9 },
  { x: 0.42, y: -0.39, kind: "big", phase: 3.2 },
  { x: 0.72, y: -0.38, kind: "dot", phase: 5.0 },
  { x: -0.04, y: 0.36, kind: "big", phase: 4.6 },
  { x: 0.58, y: 0.34, kind: "big", phase: 1.1 },
  { x: -0.98, y: 0.38, kind: "med", phase: 2.7 },
  { x: 1.04, y: 0.37, kind: "med", phase: 0.4 },
  { x: -1.52, y: -0.36, kind: "big", phase: 3.9 },
  { x: -1.64, y: 0.36, kind: "med", phase: 5.3 },
  { x: -1.24, y: 0.02, kind: "dot", phase: 1.3 },
  { x: 1.44, y: -0.37, kind: "med", phase: 0.8 },
  { x: 1.66, y: 0.06, kind: "big", phase: 2.3 },
  { x: 1.84, y: -0.26, kind: "big", phase: 4.1 },
  { x: 1.94, y: 0.34, kind: "med", phase: 5.7 },
  { x: -1.86, y: -0.06, kind: "big", phase: 1.6 },
  { x: -2.14, y: -0.34, kind: "med", phase: 3.1 },
  { x: 2.18, y: -0.04, kind: "med", phase: 4.9 },
];

export const MILKYWAY_COMETS: readonly CosmosComet[] = [
  { hx: -1.16, hy: -0.14, dirX: -0.92, dirY: 0.39, len: 0.28 },
  { hx: 1.32, hy: -0.36, dirX: 0.93, dirY: -0.36, len: 0.26 },
];

export const MILKYWAY_PLANETS: readonly CosmosPlanet[] = [
  { x: -1.48, y: 0.18, r: 0.15, style: "banded" },
  { x: -1.22, y: -0.26, r: 0.078, style: "crater" },
  { x: 1.56, y: -0.22, r: 0.095, style: "banded", hasRing: true },
  { x: 1.98, y: 0.14, r: 0.155, style: "crater" },
  { x: -2.02, y: -0.12, r: 0.145, style: "banded", hasRing: true },
];

export const UFO_STARS: readonly CosmosStar[] = [
  // Dense edge-to-edge starfield framing Crescent Moon, Hero UFO, Ringed Planet & Galaxies
  { x: -0.54, y: -0.37, kind: "big", phase: 0.6 },
  { x: 0.66, y: -0.36, kind: "big", phase: 2.1 },
  { x: -0.62, y: 0.34, kind: "big", phase: 3.5 },
  { x: 0.68, y: 0.33, kind: "big", phase: 4.8 },
  { x: -0.22, y: -0.40, kind: "med", phase: 1.4 },
  { x: 0.42, y: -0.39, kind: "med", phase: 2.9 },
  { x: -1.04, y: 0.36, kind: "med", phase: 0.7 },
  { x: -1.48, y: -0.37, kind: "big", phase: 4.2 },
  { x: -1.68, y: 0.35, kind: "med", phase: 5.5 },
  { x: -1.78, y: -0.04, kind: "big", phase: 2.5 },
  { x: 1.06, y: -0.36, kind: "med", phase: 0.9 },
  { x: 1.38, y: 0.36, kind: "med", phase: 1.8 },
  { x: 1.66, y: -0.34, kind: "big", phase: 3.1 },
  { x: 1.84, y: -0.04, kind: "big", phase: 4.7 },
  { x: -2.08, y: -0.26, kind: "med", phase: 1.2 },
  { x: 2.12, y: 0.28, kind: "med", phase: 3.8 },
];

export const UFO_COMETS: readonly CosmosComet[] = [
  { hx: 0.84, hy: -0.28, dirX: 0.92, dirY: -0.39, len: 0.30 },
  { hx: -1.16, hy: 0.34, dirX: -0.93, dirY: 0.36, len: 0.26 },
];

export const UFO_PLANETS: readonly CosmosPlanet[] = [
  { x: 1.06, y: 0.20, r: 0.135, style: "banded", hasRing: true },
  { x: -1.48, y: 0.18, r: 0.145, style: "banded" },
  { x: 1.62, y: 0.14, r: 0.105, style: "crater" },
  { x: -1.98, y: -0.14, r: 0.14, style: "crater" },
  { x: 2.02, y: -0.18, r: 0.135, style: "banded" },
];

export function buildOrbitalSetup(aspect: number): OrbitalSetup {
  const sunR = aspect < 2.4 ? 0.30 : 0.365;
  const sunX = -aspect * 0.5 + sunR + (aspect < 2.4 ? 0.14 : 0.24);
  const sunY = 0.01;
  const orbitRadii = [
    sunR + 0.34,
    sunR + 0.80,
    sunR + 1.44,
    sunR + 2.08,
    sunR + 2.74,
  ];
  const solarComets: readonly CosmosComet[] = [
    { hx: sunX + sunR + 0.94, hy: -0.31, dirX: 0.91, dirY: -0.41, len: 0.32 },
    { hx: sunX + sunR + 2.38, hy: 0.33, dirX: 0.94, dirY: 0.34, len: 0.28 },
  ];
  const p2X = sunX + (sunR + 0.80) * Math.cos(0.20);
  const p2Y = sunY + (sunR + 0.80) * Math.sin(0.20);
  const p4X = sunX + (sunR + 2.08) * Math.cos(0.11);
  const p4Y = sunY + (sunR + 2.08) * Math.sin(0.11);

  const solarPlanets: readonly CosmosPlanet[] = [
    {
      x: sunX + (sunR + 0.34) * Math.cos(-0.26),
      y: sunY + (sunR + 0.34) * Math.sin(-0.26),
      r: 0.088,
      style: "crater",
    },
    {
      x: p2X,
      y: p2Y,
      r: 0.142,
      style: "banded",
    },
    {
      x: p2X + 0.20,
      y: p2Y - 0.12,
      r: 0.044,
      style: "crater",
    },
    {
      x: sunX + (sunR + 1.44) * Math.cos(-0.07),
      y: sunY + (sunR + 1.44) * Math.sin(-0.07),
      r: 0.185,
      style: "banded",
      hasRing: true,
    },
    {
      x: p4X,
      y: p4Y,
      r: 0.145,
      style: "crater",
    },
    {
      x: p4X + 0.19,
      y: p4Y - 0.11,
      r: 0.045,
      style: "solid",
    },
    {
      x: sunX + (sunR + 2.74) * Math.cos(-0.06),
      y: sunY + (sunR + 2.74) * Math.sin(-0.06),
      r: 0.202,
      style: "banded",
    },
  ];
  return { sunR, sunX, sunY, orbitRadii, solarComets, solarPlanets };
}

