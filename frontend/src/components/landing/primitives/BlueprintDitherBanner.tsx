"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { MQ } from "../motion/tokens";

export type DitherBannerVariant = "polyhedron" | "vault" | "orbital";

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

const CELL = 7;

function appendGlyphToPath(path: Path2D, level: number, x: number, y: number) {
  if (level <= 0) return;
  if (level === 1) {
    // Micro single dot (·)
    path.rect(x + 3, y + 3, 1, 1);
    return;
  }
  if (level === 2) {
    // Double vertical dot (:)
    path.rect(x + 3, y + 1, 1, 1);
    path.rect(x + 3, y + 4, 1, 1);
    return;
  }
  if (level === 3) {
    // 4-point quad dot pattern
    path.rect(x + 1, y + 1, 1, 1);
    path.rect(x + 4, y + 1, 1, 1);
    path.rect(x + 1, y + 4, 1, 1);
    path.rect(x + 4, y + 4, 1, 1);
    return;
  }
  if (level === 4) {
    // Crisp 3x3 pixel square glyph (preserves 9px ink area)
    path.rect(x + 2, y + 2, 3, 3);
    return;
  }
  // Level 5: Bold heavy 5x5 pixel square
  path.rect(x + 1, y + 1, 5, 5);
}

function sampleDensity(
  u: number,
  v: number,
  variant: DitherBannerVariant,
  lx: number,
  ly: number,
): number {
  const aspect = 2.1;
  const px = (u - 0.5) * aspect;
  const py = v - 0.5;

  if (variant === "polyhedron") {
    // Sky diagonal haze
    let val = 0.22 + (1 - v) * 0.14 + Math.max(0, 0.35 - u) * 0.18;

    // Lower-left diagonal architectural ridge
    if (v > 0.72 - u * 0.42 && u < 0.56) {
      val = Math.max(val, 0.52 + (u * 0.3 + v * 0.2) + lx * 0.06);
    }

    // Lower-right ascending wedge
    if (u > 0.72 && v > 1.05 - u * 0.85) {
      val = Math.max(val, 0.62 + (u - 0.72) * 0.7);
    }

    // Central 8-point faceted ledger polyhedron (star prism)
    const cx = px + 0.04;
    const cy = py - 0.02;
    const r = Math.hypot(cx, cy);
    const ang = Math.atan2(cy, cx);
    const starR = 0.25 + 0.045 * Math.cos(ang * 8);
    if (r < starR) {
      const nx = cx / starR;
      const ny = cy / starR;
      const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
      const facet = Math.floor((ang + Math.PI) / (Math.PI / 4));
      const shade = 0.68 + (facet % 2 === 0 ? 0.14 : -0.06) + (nx * lx + ny * ly) * 0.22 - nz * 0.08;
      val = Math.max(val, Math.min(0.98, shade));
    }
    return val;
  }

  if (variant === "vault") {
    // Vault background structural planes
    let val = 0.18 + Math.sin(u * 6.2 + v * 2.1) * 0.05;

    // Top-left geometric shadow plane
    if (u * 0.8 + v * 0.5 < 0.62) {
      val = 0.58 + (0.62 - (u * 0.8 + v * 0.5)) * 0.4;
    }

    // Bottom-right diagonal buttress
    if (u > 0.58 && v > 0.92 - u * 0.75) {
      val = Math.max(val, 0.76 + (u - 0.58) * 0.45);
    }

    // Central vault sphere with bright rim separation
    const r = Math.hypot(px, py);
    const sphereR = 0.34;
    if (Math.abs(r - sphereR) < 0.015) {
      return 0.08;
    }
    if (r < sphereR) {
      const nx = px / sphereR;
      const ny = py / sphereR;
      const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx - ny * ny));
      const light = nx * (0.45 + lx * 0.35) + ny * (-0.35 + ly * 0.35) + nz * 0.7;
      return Math.max(0.32, Math.min(0.96, 0.84 - light * 0.38));
    }
    return val;
  }

  // "orbital": Dual stacked compute spheres + small node + inclined monolith
  let val = 0.12 + (1 - v) * 0.06;

  // Big primary sphere (top-left center)
  const d1 = Math.hypot(px + 0.38, py + 0.22);
  if (d1 < 0.38) {
    const nx = (px + 0.38) / 0.38;
    const ny = (py + 0.22) / 0.38;
    val = Math.max(val, 0.52 + (nx * -lx + ny * 0.25) * 0.25);
  }

  // Dense foreground sphere overlapping bottom-left
  const d2 = Math.hypot(px + 0.52, py - 0.16);
  if (d2 < 0.18) {
    const nx = (px + 0.52) / 0.18;
    const ny = (py - 0.16) / 0.18;
    const shade = ny > -0.1 ? 0.88 - nx * 0.18 : 0.46;
    val = Math.max(val, shade + lx * 0.08);
  }

  // Small orbital synchronization satellite
  const d3 = Math.hypot(px - 0.32, py + 0.24);
  if (d3 < 0.085) {
    const ny = (py + 0.24) / 0.085;
    val = Math.max(val, 0.72 + ny * 0.2);
  }

  // Right-side inclined monolith prism
  if (u > 0.42 && v > 0.98 - (u - 0.42) * 1.15 && u < 0.88) {
    val = Math.max(val, 0.56 + (u - 0.42) * 0.38 - ly * 0.06);
  }

  return val;
}

/** Static SVG fallback for reduced-motion or initial zero-JS paint. */
function StaticFallbackSvg({ variant }: { variant: DitherBannerVariant }) {
  return (
    <svg
      viewBox="0 0 840 240"
      aria-hidden="true"
      className="h-full w-full text-[var(--nc-fg)] opacity-65"
    >
      <defs>
        <pattern
          id={`dither-${variant}`}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
        >
          <rect x="2" y="2" width="1.5" height="1.5" fill="currentColor" opacity="0.45" />
          <rect x="6" y="6" width="1.5" height="1.5" fill="currentColor" opacity="0.7" />
        </pattern>
      </defs>
      <rect width="840" height="240" fill={`url(#dither-${variant})`} opacity="0.35" />
      {variant === "polyhedron" ? (
        <polygon
          points="420,28 490,72 518,136 472,202 368,202 322,136 350,72"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeDasharray="2 4"
        />
      ) : variant === "vault" ? (
        <circle
          cx="420"
          cy="120"
          r="84"
          fill="currentColor"
          fillOpacity="0.24"
          stroke="currentColor"
          strokeDasharray="2 4"
        />
      ) : (
        <>
          <circle cx="240" cy="128" r="56" fill="currentColor" fillOpacity="0.22" />
          <circle cx="560" cy="68" r="24" fill="currentColor" fillOpacity="0.28" />
        </>
      )}
    </svg>
  );
}

export function BlueprintDitherBanner({
  variant,
  caption,
  className,
}: {
  variant: DitherBannerVariant;
  caption?: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lightRef = useRef({ x: 0.45, y: -0.35 });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    if (window.matchMedia(MQ.reduce).matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let isVisible = false;
    let dirty = true;
    let cachedWidth = 0;
    let cachedHeight = 0;
    let cachedFillStyle = getComputedStyle(container).color || "#121314";

    const syncDimensions = (w?: number, h?: number) => {
      const nextW = w ?? container.clientWidth;
      const nextH = h ?? container.clientHeight;
      cachedWidth = Math.max(120, Math.floor(nextW));
      cachedHeight = Math.max(80, Math.floor(nextH));
      cachedFillStyle = getComputedStyle(container).color || "#121314";
    };

    syncDimensions();

    const draw = () => {
      rafRef.current = null;
      if (!isVisible) {
        dirty = true;
        return;
      }
      dirty = false;

      if (cachedWidth <= 0 || cachedHeight <= 0) {
        syncDimensions();
      }

      const width = cachedWidth;
      const height = cachedHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.floor(width * dpr);
      const targetH = Math.floor(height * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = cachedFillStyle;

      const cols = Math.floor(width / CELL);
      const rows = Math.floor(height / CELL);
      const offsetX = Math.floor((width - cols * CELL) / 2);
      const offsetY = Math.floor((height - rows * CELL) / 2);
      const { x: lx, y: ly } = lightRef.current;

      const path = new Path2D();
      for (let r = 0; r < rows; r++) {
        const v = (r + 0.5) / rows;
        const py = offsetY + r * CELL;
        const bayerRow = BAYER_4X4[r & 3];
        for (let c = 0; c < cols; c++) {
          const u = (c + 0.5) / cols;
          const density = sampleDensity(u, v, variant, lx, ly);
          const threshold = bayerRow[c & 3] / 16;
          const level = Math.min(
            5,
            Math.max(0, Math.floor((density - threshold * 0.45) * 6.2)),
          );
          if (level > 0) {
            appendGlyphToPath(path, level, offsetX + c * CELL, py);
          }
        }
      }
      ctx.fill(path);
    };

    const scheduleDraw = () => {
      if (!isVisible) {
        dirty = true;
        if (rafRef.current !== null) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        return;
      }
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(draw);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const nextVisible = entry.isIntersecting;
        if (nextVisible === isVisible) return;
        isVisible = nextVisible;
        if (!isVisible) {
          if (rafRef.current !== null) {
            window.cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
          }
          return;
        }
        if (dirty) {
          scheduleDraw();
        }
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(container);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        syncDimensions(entry.contentRect.width, entry.contentRect.height);
      } else {
        syncDimensions();
      }
      dirty = true;
      scheduleDraw();
    });
    ro.observe(container);

    const onPointerMove = (e: PointerEvent) => {
      if (!isVisible) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 1.4;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 1.4;
      if (
        Math.abs(nx - lightRef.current.x) < 0.015 &&
        Math.abs(ny - lightRef.current.y) < 0.015
      ) {
        return;
      }
      lightRef.current = { x: nx, y: ny };
      scheduleDraw();
    };

    container.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      io.disconnect();
      ro.disconnect();
      container.removeEventListener("pointermove", onPointerMove);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [variant]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn(
        "relative overflow-hidden bg-[var(--nc-bg)] select-none",
        className,
      )}
    >
      <div className="pointer-events-none hidden h-full w-full motion-reduce:block">
        <StaticFallbackSvg variant={variant} />
      </div>
      <canvas
        ref={canvasRef}
        className="block h-full w-full motion-reduce:hidden"
      />
      {caption ? (
        <span className="pointer-events-none absolute right-3 bottom-2 font-mono text-[10px] tracking-[0.14em] uppercase opacity-70">
          {caption}
        </span>
      ) : null}
    </div>
  );
}

