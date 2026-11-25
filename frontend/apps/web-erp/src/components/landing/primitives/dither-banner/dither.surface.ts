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

const LIGHT_SETTLE_EPSILON = 0.0015;
const LIGHT_CHANGE_EPSILON = 0.0002;

/**
 * Frame-rate independent blend toward active pointer lighting, settling cleanly
 * back to `baseLight` when idle so static scene cells never churn GPU repaints.
 */
export function stepSceneLight(
  light: { x: number; y: number },
  baseLight: { x: number; y: number },
  pointer: PointerLightState,
  dtSec: number,
): { changed: boolean; settled: boolean } {
  const targetX = pointer.active ? pointer.targetX : baseLight.x;
  const targetY = pointer.active ? pointer.targetY : baseLight.y;
  const dx = targetX - light.x;
  const dy = targetY - light.y;

  if (Math.abs(dx) < LIGHT_SETTLE_EPSILON && Math.abs(dy) < LIGHT_SETTLE_EPSILON) {
    const snapped = light.x !== targetX || light.y !== targetY;
    light.x = targetX;
    light.y = targetY;
    return { changed: snapped, settled: !pointer.active };
  }

  const prevX = light.x;
  const prevY = light.y;
  const lerpSpeed = pointer.active ? 14.9 : 5.2;
  const lerpFactor = 1 - Math.exp(-lerpSpeed * dtSec);
  light.x += dx * lerpFactor;
  light.y += dy * lerpFactor;

  const changed =
    Math.abs(light.x - prevX) > LIGHT_CHANGE_EPSILON ||
    Math.abs(light.y - prevY) > LIGHT_CHANGE_EPSILON;
  return { changed, settled: false };
}

