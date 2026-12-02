"use client";

import { useEffect, useRef } from "react";
import { mountDotTerrain } from "./dotTerrainEngine";

export function PosAuthBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    return mountDotTerrain(canvas, ctx);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 top-[34%] z-0 w-full opacity-0 transition-opacity duration-[1200ms] ease-out"
    />
  );
}
