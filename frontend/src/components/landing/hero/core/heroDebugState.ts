import type { AdaptiveQualitySnapshot } from "./adaptiveQuality";

export type Hero3DDebugSnapshot = {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  points: number;
  defaultPoints: number;
  geometries: number;
  textures: number;
  programs: number;
  effectiveDpr: number;
  baseDpr: number;
  phase: "hero" | "morph" | "heart" | "hidden";
  isPaused: boolean;
  adaptive: AdaptiveQualitySnapshot;
};

export type Hero3DDebugBridge = {
  getSnapshot: () => Hero3DDebugSnapshot;
  setAdaptiveEnabled: (enabled: boolean) => void;
};

declare global {
  interface Window {
    __JAPRA_3D_DEBUG__?: Hero3DDebugBridge;
  }
}

export function registerHeroDebugBridge(bridge: Hero3DDebugBridge | null) {
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined") return;
  if (bridge) {
    window.__JAPRA_3D_DEBUG__ = bridge;
  } else {
    delete window.__JAPRA_3D_DEBUG__;
  }
}

