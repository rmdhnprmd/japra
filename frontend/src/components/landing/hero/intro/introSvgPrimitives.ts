export type IntroLineElements = {
  lineTop: SVGLineElement | null;
  lineBottom: SVGLineElement | null;
  lineLeft: SVGLineElement | null;
  lineRight: SVGLineElement | null;
  lineHeadline: SVGLineElement | null;
  lineSplit: SVGLineElement | null;
  dotOuterTL: SVGRectElement | null;
  dotOuterTR: SVGRectElement | null;
  dotOuterBL: SVGRectElement | null;
  dotOuterBR: SVGRectElement | null;
  dotHbL: SVGRectElement | null;
  dotHbR: SVGRectElement | null;
  dotSpA: SVGRectElement | null;
  dotSpB: SVGRectElement | null;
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
    el.style.visibility = "hidden";
    return;
  }
  el.style.visibility = "";
  const safeGap = Math.min(gap, len * 0.45);
  const ux = dx / len;
  const uy = dy / len;
  el.setAttribute("x1", (x1 + ux * safeGap).toFixed(2));
  el.setAttribute("y1", (y1 + uy * safeGap).toFixed(2));
  el.setAttribute("x2", (x2 - ux * safeGap).toFixed(2));
  el.setAttribute("y2", (y2 - uy * safeGap).toFixed(2));
  el.setAttribute("stroke", stroke);
  el.setAttribute("stroke-opacity", opacity.toFixed(3));
  if (dashAttr) {
    el.setAttribute("stroke-dasharray", dashAttr);
  } else {
    el.removeAttribute("stroke-dasharray");
  }
}

export function setDot(
  el: SVGRectElement | null,
  x: number,
  y: number,
  fill: string,
  opacity = 1,
  scale = 1,
): void {
  if (!el) return;
  if (opacity <= 0.005 || scale <= 0.05) {
    el.style.visibility = "hidden";
    return;
  }
  el.style.visibility = "";
  const size = 7 * scale;
  const half = size * 0.5;
  el.setAttribute("x", (x - half).toFixed(2));
  el.setAttribute("y", (y - half).toFixed(2));
  el.setAttribute("width", size.toFixed(2));
  el.setAttribute("height", size.toFixed(2));
  el.setAttribute("fill", fill);
  el.setAttribute("fill-opacity", opacity.toFixed(3));
}

