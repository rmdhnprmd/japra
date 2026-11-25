import {
  applyCometOverlay,
  applyGalaxyOverlay,
} from "./dither.grid-celestial";
import {
  SATURN_COS_T,
  SATURN_SIN_T,
  cellHash,
} from "./dither.math";
import {
  BG_MODE,
  FG_MODE,
  VAULT_ECLIPSE_ZONE,
  type GridCache,
  type OrbitalSetup,
} from "./dither.types";

export function populateSaturnBodyCell(
  cache: GridCache,
  idx: number,
  cellPx: number,
  cellPy: number,
): boolean {
  const sy = 0.01;
  const R = 0.335;
  const dx = cellPx;
  const dy = cellPy - sy;
  const dPlanet = Math.hypot(dx, dy);
  const rx = dx * SATURN_COS_T - dy * SATURN_SIN_T;
  const ry = dx * SATURN_SIN_T + dy * SATURN_COS_T;
  const rr = Math.hypot(rx, ry / 0.31);
  const inRingZone = rr >= 0.41 && rr <= 0.905;
  const isFrontRing = ry >= 0;

  if ((inRingZone && isFrontRing) || (inRingZone && !isFrontRing && dPlanet >= R + 0.036)) {
    if (rr >= 0.655 && rr <= 0.695) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.0;
    } else if (rr >= 0.855 && rr <= 0.878) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.0;
    } else if (rr > 0.878) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.78;
    } else if (rr < 0.475) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.64 + (rr - 0.41) * 3.2;
    } else if (rr < 0.655) {
      const ang2 = Math.atan2(ry / 0.31, rx) * 2;
      const inShadow =
        ry < 0 &&
        rx > 0.15 &&
        rx < 0.44 &&
        Math.abs(ry / 0.31) < 0.56;
      cache.fgMode[idx] = FG_MODE.SATURN_INNER_RING;
      cache.fgBase[idx] = inShadow ? 0.74 : 1.06;
      cache.fgNx[idx] = 0.08 * Math.cos(ang2);
      cache.fgNy[idx] = 0.08 * Math.sin(ang2);
    } else {
      cache.fgMode[idx] = FG_MODE.SATURN_OUTER_RING;
      cache.fgBase[idx] = 0.90 - (rr - 0.695) * 1.1;
      cache.fgNx[idx] = rx * 0.06;
    }
    return true;
  }

  if (dPlanet < R && isFrontRing && rr >= 0.365 && rr < 0.41) {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = 0.0;
    return true;
  }

  if (dPlanet < R) {
    const nx = dx / R;
    const ny = dy / R;
    const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));
    const lat = ry / R;
    const band = Math.sin(lat * 13.0) * 0.12 + Math.cos(lat * 5.5) * 0.05;
    const ringShadow = Math.abs(lat) < 0.09 ? 0.15 : 0;
    cache.fgMode[idx] = FG_MODE.SATURN_BODY;
    cache.fgBase[idx] = 1.07 - nz * 0.58 * 0.38 + band + ringShadow;
    cache.fgNx[idx] = nx * 0.38;
    cache.fgNy[idx] = ny * 0.38;
    cache.fgRimMin[idx] = dPlanet > R * 0.86 ? 0.96 : 0.52;
    return true;
  }

  if (dPlanet < R + 0.036 || (rr >= 0.37 && rr <= 0.945)) {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = 0.0;
    return true;
  }
  return false;
}

export function populateOrbitalSunCell(
  cache: GridCache,
  idx: number,
  cellPx: number,
  cellPy: number,
  orbital: OrbitalSetup,
): boolean {
  const orb = cache.orbital;
  if (!orb) return false;
  const { sunX, sunY, sunR } = orbital;
  const sdx = cellPx - sunX;
  const sdy = cellPy - sunY;
  const distSun = Math.hypot(sdx, sdy);
  orb.dSun[idx] = distSun;

  const p1X = sunX + sunR * Math.cos(-0.58);
  const p1Y = sunY + sunR * Math.sin(-0.58);
  const inProm1 =
    distSun >= sunR && Math.abs(Math.hypot(cellPx - p1X, cellPy - p1Y) - 0.115) < 0.024;
  const p2X = sunX + sunR * Math.cos(0.72);
  const p2Y = sunY + sunR * Math.sin(0.72);
  const inProm2 =
    distSun >= sunR && Math.abs(Math.hypot(cellPx - p2X, cellPy - p2Y) - 0.095) < 0.022;

  if (inProm1 || inProm2) {
    cache.fgMode[idx] = FG_MODE.SUN_PROMINENCE;
    return true;
  }
  if (distSun < sunR) {
    const sp1 = Math.hypot(sdx + sunR * 0.18, sdy + sunR * 0.20) / sunR;
    const sp2 = Math.hypot(sdx - sunR * 0.28, sdy - sunR * 0.15) / sunR;
    const sp3 = Math.hypot(sdx - sunR * 0.08, sdy + sunR * 0.38) / sunR;
    if (sp1 < 0.085 || sp2 < 0.072 || sp3 < 0.058) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.42;
    } else if (sp1 < 0.14 || sp2 < 0.12 || sp3 < 0.098) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.66;
    } else {
      const nr = distSun / sunR;
      cache.fgMode[idx] = FG_MODE.SUN_SURFACE;
      cache.fgVal1[idx] = nr > 0.86 ? 1.24 : 1.02;
      cache.fgNx[idx] = sdx * 0.14;
      cache.fgNy[idx] = sdy * 0.14;
      const ax = sdx * 19.0;
      const ay = sdy * 19.0;
      const ad = (sdx - sdy) * 28.0;
      orb.sunSinX19[idx] = Math.sin(ax);
      orb.sunCosX19[idx] = Math.cos(ax);
      orb.sunCosY19[idx] = Math.cos(ay);
      orb.sunSinY19[idx] = Math.sin(ay);
      orb.sunSinD28[idx] = Math.sin(ad);
      orb.sunCosD28[idx] = Math.cos(ad);
    }
    return true;
  }
  if (distSun < sunR + 0.020) {
    cache.fgMode[idx] = FG_MODE.STATIC;
    cache.fgVal1[idx] = 0.0;
    return true;
  }
  const coronaSpan = sunR + 0.44;
  if (distSun < coronaSpan) {
    orb.inCoronaZone[idx] = 1;
    const ang = Math.atan2(sdy, sdx);
    orb.sunCos9[idx] = Math.cos(ang * 9);
    orb.sunSin9[idx] = Math.sin(ang * 9);
    orb.sunCos5[idx] = Math.cos(ang * 5);
    orb.sunSin5[idx] = Math.sin(ang * 5);
    const radialFalloff = Math.max(0, 1 - (distSun - sunR) / 0.44);
    orb.radialFalloffPow[idx] = Math.pow(radialFalloff, 1.15);
  }
  return false;
}

export function populateOrbitalBgOverlay(
  cache: GridCache,
  idx: number,
  c: number,
  r: number,
  cellPx: number,
  cellPy: number,
  aspect: number,
  orbital: OrbitalSetup,
  probeSc: number,
  probeSr: number,
): boolean {
  const orb = cache.orbital;
  if (!orb) return false;

  if (aspect > 3.6) {
    applyGalaxyOverlay(
      cache.bgMode,
      cache.bgVal,
      idx,
      cellPx,
      cellPy,
      aspect * 0.42,
      -0.25,
      0.22,
    );
  }

  const sdx = cellPx - orbital.sunX;
  const distSun = orb.dSun[idx];
  const { sunR } = orbital;
  if (distSun >= sunR + 1.02 && distSun <= sunR + 1.19 && sdx > 0.15) {
    const hBelt = cellHash(c * 13 + 5, r * 19 + 3);
    if (hBelt > 0.74) {
      const bVal = hBelt > 0.92 ? 1.12 : hBelt > 0.84 ? 0.86 : 0.64;
      if (cache.bgMode[idx] === BG_MODE.NONE) cache.bgMode[idx] = BG_MODE.MAX;
      cache.bgVal[idx] = Math.max(cache.bgVal[idx], bVal);
    }
  }

  if (sdx > 0 && ((c + r) & 1) === 0) {
    for (let oi = 0; oi < orbital.orbitRadii.length; oi++) {
      if (Math.abs(distSun - orbital.orbitRadii[oi]) < 0.013) {
        if (cache.bgMode[idx] === BG_MODE.NONE) cache.bgMode[idx] = BG_MODE.MAX;
        cache.bgVal[idx] = Math.max(cache.bgVal[idx], 0.56);
        break;
      }
    }
  }

  applyCometOverlay(
    cache.bgMode,
    cache.bgVal,
    idx,
    orbital.solarComets,
    aspect,
    cellPx,
    cellPy,
  );

  // Space Probe
  const pdc = c - probeSc;
  const pdr = r - probeSr;
  if (Math.abs(pdc) <= 3 && Math.abs(pdr) <= 2) {
    if (pdc === 0 && pdr === 0) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 1.32;
      return true;
    }
    if (pdr === 0 && Math.abs(pdc) <= 2) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 0.96;
      return true;
    }
    if (pdc === 0 && pdr === 1) {
      cache.fgMode[idx] = FG_MODE.STATIC;
      cache.fgVal1[idx] = 1.08;
      return true;
    }
    cache.bgMode[idx] = BG_MODE.SET;
    cache.bgVal[idx] = 0.0;
  }

  return false;
}

export function populateVaultEclipseCell(
  cache: GridCache,
  idx: number,
  c: number,
  r: number,
  cellPx: number,
  cellPy: number,
): void {
  const vlt = cache.vault;
  if (!vlt) return;
  const { vaultR } = vlt;
  const dx = cellPx;
  const dy = cellPy - 0.02;
  const d = Math.hypot(dx, dy);
  if (d < vaultR + 0.56) {
    if (d < vaultR) {
      vlt.inVaultEclipseZone[idx] = VAULT_ECLIPSE_ZONE.STATIC;
      vlt.vaultStaticVal[idx] = d > vaultR - 0.024 ? 1.28 : 0.0;
    } else if (d < vaultR + 0.028) {
      vlt.inVaultEclipseZone[idx] = VAULT_ECLIPSE_ZONE.STATIC;
      vlt.vaultStaticVal[idx] = 1.08;
    } else {
      vlt.inVaultEclipseZone[idx] = VAULT_ECLIPSE_ZONE.CORONA;
      const ang = Math.atan2(dy, dx);
      const equatorialWing = Math.pow(Math.abs(Math.cos(ang + 0.08)), 2.2);
      const radialFade = Math.max(0, 1 - (d - vaultR) / 0.56);
      vlt.vaultCos14[idx] = Math.cos(ang * 14);
      vlt.vaultSin14[idx] = Math.sin(ang * 14);
      vlt.vaultBaseTerm[idx] = 0.24 + equatorialWing * 0.62;
      vlt.vaultRadialFadePow[idx] = Math.pow(radialFade, 1.35);
    }
  }
  if ((c + r) % 3 === 0) {
    vlt.vaultWaveCell[idx] = 1;
  }
}

