export type CornerKey = "tl" | "tr" | "bl" | "br";

export const CORNERS: readonly CornerKey[] = ["tl", "tr", "bl", "br"];

export const CORNER_SIGNS: Record<CornerKey, { sx: 1 | -1; sy: 1 | -1 }> = {
  tl: { sx: 1, sy: 1 },
  tr: { sx: -1, sy: 1 },
  bl: { sx: 1, sy: -1 },
  br: { sx: -1, sy: -1 },
};

export const DOCK_LINE_KEYS = ["top", "bottom", "hBot", "botSplit"] as const;
export const SIDE_SEG_KEYS = ["1", "2", "3"] as const;
export const SLIDE_DOT_KEYS = [
  "hBotLeft",
  "hBotRight",
  "splitA",
  "splitB",
] as const;

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutQuad(t: number): number {
  const x = clamp01(t);
  return 1 - (1 - x) * (1 - x);
}

export function subProgress(progress: number, start: number, end: number): number {
  if (end <= start) return progress >= end ? 1 : 0;
  return clamp01((progress - start) / (end - start));
}

