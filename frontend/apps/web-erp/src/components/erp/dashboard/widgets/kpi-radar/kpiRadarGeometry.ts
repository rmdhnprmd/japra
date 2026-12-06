export interface RadarPoint {
  x: number;
  y: number;
}

export interface RadarLabelAnchor {
  x: number;
  y: number;
  textAnchor: "start" | "middle" | "end";
}

export function clampPct(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function computeAveragePct(values: number[]): number {
  if (values.length === 0) return 0;
  const total = values.reduce((sum, v) => sum + clampPct(v), 0);
  return Math.round(total / values.length);
}

export function formatTargetDelta(valuePct: number, targetPct: number): string {
  const delta = clampPct(valuePct) - clampPct(targetPct);
  return delta >= 0 ? `+${delta}%` : `${delta}%`;
}

/**
 * Returns the angle in radians for axis index `i` out of `total`, starting at -90deg (12 o'clock).
 */
export function axisAngleRad(index: number, total: number): number {
  return -Math.PI / 2 + (index * 2 * Math.PI) / total;
}

export function radarPoint(
  cx: number,
  cy: number,
  radius: number,
  pct: number,
  index: number,
  total: number,
): RadarPoint {
  const ratio = clampPct(pct) / 100;
  const angle = axisAngleRad(index, total);
  return {
    x: cx + radius * ratio * Math.cos(angle),
    y: cy + radius * ratio * Math.sin(angle),
  };
}

export function pointsToPolygon(points: RadarPoint[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

export function buildRingPolygon(
  cx: number,
  cy: number,
  radius: number,
  ringPct: number,
  totalAxes: number,
): string {
  const pts: RadarPoint[] = [];
  for (let i = 0; i < totalAxes; i += 1) {
    pts.push(radarPoint(cx, cy, radius, ringPct, i, totalAxes));
  }
  return pointsToPolygon(pts);
}

/**
 * Computes clean SVG text coordinates & textAnchor around the outer polygon so labels never clip.
 */
export function radarLabelAnchor(
  cx: number,
  cy: number,
  labelRadius: number,
  index: number,
  total: number,
): RadarLabelAnchor {
  const angle = axisAngleRad(index, total);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  let textAnchor: "start" | "middle" | "end" = "middle";
  if (cos > 0.25) textAnchor = "start";
  else if (cos < -0.25) textAnchor = "end";

  // Give slightly more vertical breathing room to top/bottom labels
  const yOffset = sin < -0.7 ? -6 : sin > 0.65 ? 8 : 0;

  return {
    x: cx + labelRadius * cos,
    y: cy + labelRadius * sin + yOffset,
    textAnchor,
  };
}
