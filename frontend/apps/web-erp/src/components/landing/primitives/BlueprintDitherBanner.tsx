"use client";

import { cn } from "@/lib/utils";
import { DitherStaticFallback } from "./dither-banner/DitherStaticFallback";
import type { DitherBannerVariant } from "./dither-banner/dither.types";
import { useDitherCanvasLoop } from "./dither-banner/useDitherCanvasLoop";

export type { DitherBannerVariant };

export function BlueprintDitherBanner({
  variant,
  className,
}: {
  variant: DitherBannerVariant;
  className?: string;
}) {
  const { containerRef, canvasRef } = useDitherCanvasLoop(variant);

  return (
    <div
      ref={containerRef}
      data-dither-banner={variant}
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden bg-[var(--nc-bg)] select-none [contain:layout_style_paint]",
        className,
      )}
    >
      <div className="pointer-events-none hidden h-full w-full motion-reduce:block">
        <DitherStaticFallback variant={variant} />
      </div>
      <canvas
        ref={canvasRef}
        className="dither-reveal-canvas block h-full w-full motion-reduce:hidden"
        style={{ imageRendering: "pixelated" }}
      />
    </div>
  );
}
