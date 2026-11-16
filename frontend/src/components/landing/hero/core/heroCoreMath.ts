import { Euler, Vector3 } from "three";

export const TWO_PI = Math.PI * 2;
export const MOBILE_BREAKPOINT_PX = 768;
export const FOV_DEG = 48;
export const HALF_FOV_TAN = Math.tan((FOV_DEG * Math.PI) / 360);
export const KNOT_BASE_EULER = new Euler(0.46, -0.28, 1.42, "XYZ");

/** Normalized Taubin heart geometry extents relative to centroid (maxY - minY = 1.0). */
export const HEART_TOP_EXTENT_RATIO = 0.505;
export const HEART_BOTTOM_EXTENT_RATIO = 0.505;
export const HEART_HALF_WIDTH_RATIO = 0.52;

/**
 * Settled t=0 ribbon knot bounding-box extents & center compensation after KNOT_BASE_EULER.
 * Offsets align the projected 2D silhouette midpoint to the shared viewport/frame center.
 */
export const KNOT_PROJ_WIDTH_UNITS = 5.64;
export const KNOT_PROJ_HEIGHT_UNITS = 5.4;
export const KNOT_CENTER_COMPENSATION_X = 0.285;
export const KNOT_CENTER_COMPENSATION_Y = -0.05;
/** Compensates slight upward lobe skew of the mean-centered Taubin heart so top/bottom frame gaps match. */
export const HEART_CENTER_COMPENSATION_Y = -0.02;

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Parses a CSS hex color into normalized [0..1] sRGB components so raw ShaderMaterials
 * blend directly in sRGB space without Three.js linear conversion darkening shadows.
 */
export function hexToSrgbVec3(hex: string, target = new Vector3()): Vector3 {
  const raw = hex.trim().replace(/^#/, "");
  const normalized =
    raw.length === 3 ? `${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}` : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return target;
  }
  const int = Number.parseInt(normalized, 16);
  target.set(((int >> 16) & 255) / 255, ((int >> 8) & 255) / 255, (int & 255) / 255);
  return target;
}

