import {
  FG_MODE,
  VAULT_ECLIPSE_ZONE,
  type GridCache,
  type OrbitalGridBuffers,
  type VaultGridBuffers,
} from "./dither.types";

function clampRimLit(
  base: number,
  nx: number,
  ny: number,
  ldx: number,
  ldy: number,
  rimMin: number,
): number {
  const raw = base - nx * ldx - ny * ldy;
  return raw < rimMin ? rimMin : raw > 1.28 ? 1.28 : raw;
}

export type PainterFrameUniforms = {
  lx: number;
  ly: number;
  cosLx: number;
  sinLx: number;
  saturnLdx: number;
  saturnLdy: number;
  defaultLdx: number;
  defaultLdy: number;
  tProm: number;
  cosP1: number;
  sinP1: number;
  cosP2: number;
  sinP2: number;
  cosP3: number;
  sinP3: number;
  cosCMaj: number;
  sinCMaj: number;
  cosCMin: number;
  sinCMin: number;
  flareX: number;
  flareY: number;
  cosVW: number;
  sinVW: number;
  tThrust: number;
  tSparkle: number;
  tUfoRim: number;
  tUfoBeam: number;
};

export function evalForegroundDensity(
  cache: GridCache,
  orb: OrbitalGridBuffers | null,
  idx: number,
  fg: number,
  u: PainterFrameUniforms,
): number {
  if (fg === FG_MODE.STATIC) {
    return cache.fgVal1[idx];
  }
  if (fg === FG_MODE.PLANET_LIT) {
    const ap = cache.activePlanets[cache.planetCellIdx[idx]];
    const ldx = ap.lightDirX !== undefined ? ap.lightDirX + u.lx * 0.22 : u.defaultLdx;
    const ldy = ap.lightDirY !== undefined ? ap.lightDirY + u.ly * 0.22 : u.defaultLdy;
    return clampRimLit(
      cache.fgBase[idx],
      cache.fgNx[idx],
      cache.fgNy[idx],
      ldx,
      ldy,
      cache.fgRimMin[idx],
    );
  }
  if (fg === FG_MODE.MOON_LIT) {
    const raw = 1.08 + (-cache.fgVal1[idx] * u.lx - cache.fgVal2[idx] * u.ly) * 0.2;
    return raw > 1.28 ? 1.28 : raw;
  }
  if (fg === FG_MODE.SATURN_BODY) {
    return clampRimLit(
      cache.fgBase[idx],
      cache.fgNx[idx],
      cache.fgNy[idx],
      u.saturnLdx,
      u.saturnLdy,
      cache.fgRimMin[idx],
    );
  }
  if (fg === FG_MODE.SATURN_OUTER_RING) {
    return cache.fgBase[idx] + cache.fgNx[idx] * u.lx;
  }
  if (fg === FG_MODE.SATURN_INNER_RING) {
    return cache.fgBase[idx] + cache.fgNx[idx] * u.cosLx - cache.fgNy[idx] * u.sinLx;
  }
  if (fg === FG_MODE.SUN_PROMINENCE && orb) {
    return 1.12 + 0.12 * Math.sin(u.tProm + orb.dSun[idx] * 14.0);
  }
  if (fg === FG_MODE.SUN_SURFACE && orb) {
    const sinX = orb.sunSinX19[idx] * u.cosP1 + orb.sunCosX19[idx] * u.sinP1;
    const cosY = orb.sunCosY19[idx] * u.cosP2 + orb.sunSinY19[idx] * u.sinP2;
    const sinD = orb.sunSinD28[idx] * u.cosP3 + orb.sunCosD28[idx] * u.sinP3;
    const plasma = sinX * cosY * 0.11 + sinD * 0.06;
    const pointerGlow = cache.fgNx[idx] * u.lx + cache.fgNy[idx] * u.ly;
    const raw = cache.fgVal1[idx] + plasma + pointerGlow;
    return raw < 0.76 ? 0.76 : raw > 1.32 ? 1.32 : raw;
  }
  if (fg === FG_MODE.SHIP_HULL || fg === FG_MODE.UFO_HULL) {
    return clampRimLit(
      cache.fgBase[idx],
      cache.fgNx[idx],
      cache.fgNy[idx],
      u.defaultLdx,
      u.defaultLdy,
      cache.fgRimMin[idx],
    );
  }
  if (fg === FG_MODE.THRUSTER_PLUME) {
    const plumeT = cache.fgVal1[idx];
    const rad = cache.fgVal2[idx];
    const pulse = 0.84 + 0.16 * Math.sin(u.tThrust - plumeT * 7.5);
    const tailFade = Math.max(0, 1 - plumeT * 0.92);
    const core = (1 - rad * 0.45) * tailFade * pulse;
    if (core < 0.16) return 0.0;
    const raw = 0.34 + core * 0.98;
    return raw > 1.32 ? 1.32 : raw;
  }
  if (fg === FG_MODE.MILKYWAY_SPARKLE) {
    const twinkle = 0.72 + 0.28 * Math.sin(u.tSparkle + cache.fgVal2[idx]);
    return cache.fgVal1[idx] * twinkle;
  }
  if (fg === FG_MODE.UFO_RIM_LIGHT) {
    const lampIdx = cache.fgVal1[idx];
    const chase = 0.5 + 0.5 * Math.sin(u.tUfoRim - lampIdx * 1.15);
    return 0.52 + chase * 0.82;
  }
  if (fg === FG_MODE.UFO_BEAM) {
    const progress = cache.fgVal1[idx];
    const edgeFade = cache.fgVal2[idx];
    const moteSeed = cache.fgBase[idx];
    // Ascending holographic wave rings drifting upward toward the UFO emitter
    const wave = 0.5 + 0.5 * Math.sin(progress * 17.0 + u.tUfoBeam);
    const rail = edgeFade < 0.20 ? 0.24 : 0.0;
    const mote = moteSeed > 0.91 && wave > 0.62 ? 0.26 : 0.0;
    const verticalFade = 1 - progress * 0.28;
    const raw = (0.34 + wave * 0.34 + edgeFade * 0.16 + rail + mote) * verticalFade;
    return raw > 1.14 ? 1.14 : raw;
  }
  return 0.0;
}

export function evalOrbitalCoronaDensity(
  orb: OrbitalGridBuffers,
  idx: number,
  u: PainterFrameUniforms,
  currentVal: number,
): number {
  const c1 = orb.sunCos9[idx] * u.cosCMaj - orb.sunSin9[idx] * u.sinCMaj;
  let majorRays = 0;
  if (c1 > 0) {
    const c12 = c1 * c1;
    majorRays = c12 * c12 * c1;
  }
  const c2 = orb.sunCos5[idx] * u.cosCMin + orb.sunSin5[idx] * u.sinCMin;
  let minorRays = 0;
  if (c2 > 0) {
    const c22 = c2 * c2;
    minorRays = c22 * c22 * c22 * c2;
  }
  const rayIntensity =
    (0.20 + majorRays * 0.78 + minorRays * 0.48) * orb.radialFalloffPow[idx];
  if (rayIntensity > 0.18) {
    const cv = Math.min(1.22, 0.48 + rayIntensity * 0.76);
    if (cv > currentVal) return cv;
  }
  return currentVal;
}

export function evalVaultEclipseDensity(
  vlt: VaultGridBuffers,
  idx: number,
  cellPx: number,
  cellPy: number,
  u: PainterFrameUniforms,
  currentVal: number,
): number {
  const ez = vlt.inVaultEclipseZone[idx];
  if (ez === VAULT_ECLIPSE_ZONE.NONE) return currentVal;

  const fdx = cellPx - u.flareX;
  const fdy = cellPy - u.flareY;
  if (fdx > -0.095 && fdx < 0.095 && fdy > -0.095 && fdy < 0.095) {
    const df = Math.hypot(fdx, fdy);
    if (df < 0.095) {
      const cross =
        (fdx > -0.018 && fdx < 0.018) || (fdy > -0.018 && fdy < 0.018) ? 0.22 : 0;
      const flare = 1.32 - df * 6.5 + cross;
      if (flare > 0.55) {
        return flare > 1.36 ? 1.36 : flare;
      }
    }
  }

  if (ez === VAULT_ECLIPSE_ZONE.STATIC) {
    return vlt.vaultStaticVal[idx];
  }

  const fineWisps = 0.5 + 0.5 * (vlt.vaultCos14[idx] * u.cosVW - vlt.vaultSin14[idx] * u.sinVW);
  const corona = (vlt.vaultBaseTerm[idx] + fineWisps * 0.24) * vlt.vaultRadialFadePow[idx];
  if (corona > 0.20) {
    const cv = Math.min(1.16, 0.48 + corona * 0.72);
    if (cv > currentVal) return cv;
  }
  return currentVal;
}

