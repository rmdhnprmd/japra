import { Euler, Vector3 } from "three";

export {
  FOV_DEG,
  HALF_FOV_TAN,
  HEART_BOTTOM_EXTENT_RATIO,
  HEART_CENTER_COMPENSATION_Y,
  HEART_HALF_WIDTH_RATIO,
  HEART_TOP_EXTENT_RATIO,
  KNOT_CENTER_COMPENSATION_X,
  KNOT_CENTER_COMPENSATION_Y,
  KNOT_PROJ_HEIGHT_UNITS,
  KNOT_PROJ_WIDTH_UNITS,
  MOBILE_BREAKPOINT_PX,
  smoothstep,
  TWO_PI,
} from "./bridgeLayout";

export const KNOT_BASE_EULER = new Euler(0.46, -0.28, 1.42, "XYZ");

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
