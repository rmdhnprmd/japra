import type { HoloSpringState } from "./physics";

/** Writes the current spring state into CSS custom properties on the card root element. */
export function applyHoloCssVars(el: HTMLElement, s: HoloSpringState): void {
  const nx = (s.px - 0.5) * 2;
  const ny = (s.py - 0.5) * 2;
  const angle = 115 + (nx - ny) * 32;
  const hue = nx * 54 + ny * 38;
  const scale = 1 + s.active * 0.018;
  const shadowX = -s.ry * 1.15;
  const shadowY = 10 + s.rx * 0.9;

  el.style.setProperty("--holo-rx", `${s.rx.toFixed(3)}deg`);
  el.style.setProperty("--holo-ry", `${s.ry.toFixed(3)}deg`);
  el.style.setProperty("--holo-scale", scale.toFixed(4));
  el.style.setProperty("--holo-x", `${(s.px * 100).toFixed(2)}%`);
  el.style.setProperty("--holo-y", `${(s.py * 100).toFixed(2)}%`);
  el.style.setProperty("--holo-bg-x", `${(50 + nx * 28).toFixed(2)}%`);
  el.style.setProperty("--holo-bg-y", `${(50 + ny * 28).toFixed(2)}%`);
  el.style.setProperty("--holo-angle", `${angle.toFixed(2)}deg`);
  el.style.setProperty("--holo-hue", `${hue.toFixed(2)}deg`);
  el.style.setProperty("--holo-active", s.active.toFixed(4));
  el.style.setProperty("--holo-shadow-x", `${shadowX.toFixed(2)}px`);
  el.style.setProperty("--holo-shadow-y", `${shadowY.toFixed(2)}px`);
}

