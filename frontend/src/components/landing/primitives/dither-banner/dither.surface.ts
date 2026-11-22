import type { PointerLightState } from "./dither.pointer";

export type CanvasSurfaceState = {
  width: number;
  height: number;
  fillStyle: string;
  ctxInitialized: boolean;
  lastFillStyle: string;
  lastOffsetX: number;
  lastOffsetY: number;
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
  offsetX: number,
  offsetY: number,
  forceFullClear: boolean,
): boolean {
  if (surface.width <= 0 || surface.height <= 0) {
    syncCanvasSurfaceDimensions(container, surface);
  }

  const { width, height } = surface;
  // Render at 1:1 CSS pixels (integer-aligned CELL=7 grid); avoids 2.25× Retina backing-store overhead and 1.5× subpixel blur.
  const targetW = width;
  const targetH = height;
  const dimensionsChanged = canvas.width !== targetW || canvas.height !== targetH;
  const needsInit = !surface.ctxInitialized || dimensionsChanged;

  if (needsInit) {
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    surface.ctxInitialized = true;
    surface.lastFillStyle = "";
  }

  let fullRepaint = needsInit || forceFullClear;
  if (surface.lastOffsetX !== offsetX || surface.lastOffsetY !== offsetY) {
    surface.lastOffsetX = offsetX;
    surface.lastOffsetY = offsetY;
    fullRepaint = true;
  }
  if (surface.lastFillStyle !== surface.fillStyle) {
    ctx.fillStyle = surface.fillStyle;
    surface.lastFillStyle = surface.fillStyle;
    fullRepaint = true;
  }

  // Resizing canvas.width / canvas.height already clears the backing store.
  if (fullRepaint && !dimensionsChanged) {
    ctx.clearRect(0, 0, width, height);
  }

  return fullRepaint;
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

