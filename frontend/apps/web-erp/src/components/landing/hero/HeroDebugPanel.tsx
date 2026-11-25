"use client";

import { useEffect, useState } from "react";
import type { Hero3DDebugSnapshot } from "./core/state/heroDebugState";

/**
 * Development-only WebGL & Adaptive Quality telemetry panel.
 * Activated exclusively when `NODE_ENV === "development"` AND `?debug=1` is in the URL.
 * Tree-shaken completely out of production bundles.
 */
export function HeroDebugPanel() {
  const [snapshot, setSnapshot] = useState<Hero3DDebugSnapshot | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    if (new URLSearchParams(window.location.search).get("debug") !== "1") return;

    const id = window.setInterval(() => {
      const snap = window.__JAPRA_3D_DEBUG__?.getSnapshot() ?? null;
      if (snap) setSnapshot(snap);
    }, 250);

    return () => {
      window.clearInterval(id);
    };
  }, []);

  if (process.env.NODE_ENV !== "development" || !snapshot) {
    return null;
  }

  const toggleAdaptive = () => {
    const bridge = window.__JAPRA_3D_DEBUG__;
    if (!bridge) return;
    bridge.setAdaptiveEnabled(!snapshot.adaptive.enabled);
    setSnapshot(bridge.getSnapshot());
  };

  return (
    <aside
      aria-label="Hero 3D Performance Stats"
      data-cursor-mode="native"
      className="pointer-events-auto fixed bottom-4 left-4 z-[95] w-64 rounded-lg border border-white/15 bg-black/85 p-3 font-mono text-[11px] leading-relaxed text-slate-200 shadow-2xl backdrop-blur-md"
    >
      <div className="mb-1.5 flex items-center justify-between border-b border-white/10 pb-1">
        <span className="font-semibold text-purple-300">3D PERF // {snapshot.phase.toUpperCase()}</span>
        <span className={snapshot.isPaused ? "text-amber-300" : "text-emerald-300"}>
          {snapshot.isPaused ? "PAUSED" : "LIVE"}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 tabular-nums">
        <span>FPS: {snapshot.fps}</span>
        <span>Frame: {snapshot.frameMs}ms</span>
        <span>Draws: {snapshot.drawCalls}</span>
        <span>DPR: {snapshot.effectiveDpr} / {snapshot.baseDpr}</span>
        <span>Tris: {snapshot.triangles}</span>
        <span>Pts: {snapshot.points}/{snapshot.defaultPoints}</span>
        <span>Geos: {snapshot.geometries}</span>
        <span>Tex: {snapshot.textures} · Prg: {snapshot.programs}</span>
      </div>
      <div className="mt-2 border-t border-white/10 pt-2">
        <div className="flex items-center justify-between">
          <span>
            Adaptive:{" "}
            <strong className={snapshot.adaptive.isDegraded ? "text-amber-300" : "text-emerald-300"}>
              {!snapshot.adaptive.enabled
                ? "OFF"
                : snapshot.adaptive.isDegraded
                  ? `T${snapshot.adaptive.tier}/${snapshot.adaptive.maxTier} (${Math.round(snapshot.adaptive.pointRatio * 100)}%)`
                  : "IDLE (100%)"}
            </strong>
          </span>
          <button
            type="button"
            onClick={toggleAdaptive}
            className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-[10px] hover:bg-white/20"
          >
            {snapshot.adaptive.enabled ? "Disable" : "Enable"}
          </button>
        </div>
        <div className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
          Win60 FPS: {snapshot.adaptive.windowAvgFps} ({snapshot.adaptive.windowSampleCount}/60)
        </div>
      </div>
    </aside>
  );
}
