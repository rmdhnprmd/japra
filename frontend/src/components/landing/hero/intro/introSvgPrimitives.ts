export type IntroLineElements = {
  lineTop: SVGLineElement | null;
  lineBottom: SVGLineElement | null;
  lineLeft: SVGLineElement | null;
  lineRight: SVGLineElement | null;
  lineHeadline: SVGLineElement | null;
  lineSplit: SVGLineElement | null;
  dotOuterTL: SVGPathElement | null;
  dotOuterTR: SVGPathElement | null;
  dotOuterBL: SVGPathElement | null;
  dotOuterBR: SVGPathElement | null;
  dotHbL: SVGPathElement | null;
  dotHbR: SVGPathElement | null;
  dotSpA: SVGPathElement | null;
  dotSpB: SVGPathElement | null;
};

export function setLine(
  el: SVGLineElement | null,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  gap: number,
  dashAttr: string | null,
  stroke: string,
  opacity = 1,
): void {
  if (!el) return;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len <= 0.25 || opacity <= 0.005) {
    if (el.style.visibility !== "hidden") {
      el.style.visibility = "hidden";
    }
    return;
  }
  if (el.style.visibility !== "") {
    el.style.visibility = "";
  }
  const safeGap = Math.min(gap, len * 0.45);
  const ux = dx / len;
  const uy = dy / len;
  el.setAttribute("x1", (x1 + ux * safeGap).toFixed(2));
  el.setAttribute("y1", (y1 + uy * safeGap).toFixed(2));
  el.setAttribute("x2", (x2 - ux * safeGap).toFixed(2));
  el.setAttribute("y2", (y2 - uy * safeGap).toFixed(2));
  if (el.getAttribute("stroke") !== stroke) {
    el.setAttribute("stroke", stroke);
  }
  el.setAttribute("stroke-opacity", opacity.toFixed(3));
  if (dashAttr) {
    if (el.getAttribute("stroke-dasharray") !== dashAttr) {
      el.setAttribute("stroke-dasharray", dashAttr);
    }
  } else if (el.hasAttribute("stroke-dasharray")) {
    el.removeAttribute("stroke-dasharray");
  }
}

export type JunctionArms = {
  left?: number;
  right?: number;
  up?: number;
  down?: number;
};

export function buildJunctionPath(
  cx: number,
  cy: number,
  arms: JunctionArms,
): string {
  const left = Math.max(0, arms.left ?? 0);
  const right = Math.max(0, arms.right ?? 0);
  const up = Math.max(0, arms.up ?? 0);
  const down = Math.max(0, arms.down ?? 0);

  const hasL = left > 0.01;
  const hasR = right > 0.01;
  const hasU = up > 0.01;
  const hasD = down > 0.01;

  // Exact 2-arm corner: single polyline so the outer corner is mitered with zero overlap
  if (hasL !== hasR && hasU !== hasD) {
    const hx = hasR ? cx + right : cx - left;
    const vy = hasD ? cy + down : cy - up;
    return `M ${hx.toFixed(2)} ${cy.toFixed(2)} L ${cx.toFixed(2)} ${cy.toFixed(2)} L ${cx.toFixed(2)} ${vy.toFixed(2)}`;
  }

  const parts: string[] = [];
  if (hasL || hasR) {
    parts.push(`M ${(cx - left).toFixed(2)} ${cy.toFixed(2)} H ${(cx + right).toFixed(2)}`);
  }
  const gap = hasL || hasR ? 0.5 : 0;
  if (up > gap) {
    parts.push(`M ${cx.toFixed(2)} ${(cy - up).toFixed(2)} V ${(cy - gap).toFixed(2)}`);
  }
  if (down > gap) {
    parts.push(`M ${cx.toFixed(2)} ${(cy + gap).toFixed(2)} V ${(cy + down).toFixed(2)}`);
  }
  return parts.join(" ");
}

export function setCrosshair(
  el: SVGPathElement | null,
  x: number,
  y: number,
  stroke: string,
  opacity = 1,
  scale = 1,
  arms?: JunctionArms,
): void {
  if (!el) return;
  const span = 11 * scale;
  if (opacity <= 0.005 || span <= 0.3) {
    if (el.style.visibility !== "hidden") {
      el.style.visibility = "hidden";
    }
    return;
  }
  const half = span * 0.5;
  const d = buildJunctionPath(
    x,
    y,
    arms ?? { left: half, right: half, up: half, down: half },
  );
  if (!d) {
    if (el.style.visibility !== "hidden") {
      el.style.visibility = "hidden";
    }
    return;
  }
  if (el.style.visibility !== "") {
    el.style.visibility = "";
  }
  el.setAttribute("d", d);
  if (el.getAttribute("stroke") !== stroke) {
    el.setAttribute("stroke", stroke);
  }
  el.setAttribute("stroke-opacity", opacity.toFixed(3));
}

