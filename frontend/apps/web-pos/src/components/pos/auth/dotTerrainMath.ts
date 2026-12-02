export const TERRAIN_COLS = 96;
export const TERRAIN_ROWS = 40;
export const TERRAIN_WIDTH = 64;
export const TERRAIN_Z_NEAR = 3;
export const TERRAIN_Z_FAR = 34;
export const TERRAIN_CAM_HEIGHT = 2.6;
export const TERRAIN_TOP_FRACTION = 0.34;
export const TERRAIN_FADE_FRACTION = 0.28;
export const TERRAIN_FPS = 30;
export const TERRAIN_K_LEVELS = 12;
export const TERRAIN_A_LEVELS = 10;
export const TERRAIN_BUCKETS = TERRAIN_K_LEVELS * TERRAIN_A_LEVELS;

export type Rgb = [number, number, number];

export function parseTerrainColor(value: string, fallback: Rgb): Rgb {
  const v = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.replace(/./g, (c) => c + c);
    const n = Number.parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = /rgba?\(([^)]+)\)/i.exec(v);
  if (rgb) {
    const [r, g, b] = rgb[1].split(/[\s,/]+/).map(Number);
    if ([r, g, b].every(Number.isFinite)) return [r, g, b];
  }
  return fallback;
}

export function terrainElevation(x: number, z: number, t: number): number {
  return (
    Math.sin(x * 0.22 + t * 0.55) * 0.55 +
    Math.sin(z * 0.38 + t * 0.4) * 0.4 +
    Math.sin((x + z) * 0.15 - t * 0.3) * 0.6
  );
}

export function buildTerrainStyles(base: Rgb, accent: Rgb, baseAlpha: number): string[] {
  const next: string[] = [];
  for (let kb = 0; kb < TERRAIN_K_LEVELS; kb++) {
    const k = kb / (TERRAIN_K_LEVELS - 1);
    const r = Math.round(base[0] + (accent[0] - base[0]) * k);
    const g = Math.round(base[1] + (accent[1] - base[1]) * k);
    const b = Math.round(base[2] + (accent[2] - base[2]) * k);
    for (let ab = 0; ab < TERRAIN_A_LEVELS; ab++) {
      const a = ((ab + 0.5) / TERRAIN_A_LEVELS) * baseAlpha;
      next.push(`rgba(${r},${g},${b},${a.toFixed(3)})`);
    }
  }
  return next;
}
