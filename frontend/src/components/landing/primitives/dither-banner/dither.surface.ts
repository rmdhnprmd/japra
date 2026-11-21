import type { PointerLightState } from "./dither.pointer";

export type CanvasSurfaceState = {
  width: number;
  height: number;
  fillStyle: string;
  ctxInitialized: boolean;
  lastFillStyle: string;
};

export function syncCanvasSurfaceDimensions(
  container: HTMLDivElement,
  surface: CanvasSurfaceState,
  w?: number,
  h?: number,
): void {
  const nextW = w ?? container.clientWidth;
  const nextH = h ?? container.clientHeight;
  surface.width = Math.max(120, Math.floor(nextW));
  surface.height = Math.max(80, Math.floor(nextH));
  surface.fillStyle = getComputedStyle(container).color || "#121314";
}

export function prepareCanvasFrame(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  container: HTMLDivElement,
  surface: CanvasSurfaceState,
): void {
  if (surface.width <= 0 || surface.height <= 0) {
    syncCanvasSurfaceDimensions(container, surface);
  }

  const { width, height } = surface;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const targetW = Math.floor(width * dpr);
  const targetH = Math.floor(height * dpr);

  if (!surface.ctxInitialized || canvas.width !== targetW || canvas.height !== targetH) {
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    surface.ctxInitialized = true;
    surface.lastFillStyle = "";
  }

  ctx.clearRect(0, 0, width, height);
  if (surface.lastFillStyle !== surface.fillStyle) {
    ctx.fillStyle = surface.fillStyle;
    surface.lastFillStyle = surface.fillStyle;
  }
}

/** Frame-rate independent blend between active pointer lighting and subtle ambient drift. */
export function stepSceneLight(
  light: { x: number; y: number },
  baseLight: { x: number; y: number },
  pointer: PointerLightState,
  tSec: number,
  dtSec: number,
): void {
  const ambientX =
    baseLight.x +
    Math.sin(tSec * 0.8) * 0.14 +
    Math.cos(tSec * 0.35) * 0.05;
  const ambientY = baseLight.y + Math.cos(tSec * 0.65) * 0.11;
  const targetX = pointer.active ? pointer.targetX : ambientX;
  const targetY = pointer.active ? pointer.targetY : ambientY;
  const lerpSpeed = pointer.active ? 14.9 : 2.45;
  const lerpFactor = 1 - Math.exp(-lerpSpeed * dtSec);
  light.x += (targetX - light.x) * lerpFactor;
  light.y += (targetY - light.y) * lerpFactor;
}

