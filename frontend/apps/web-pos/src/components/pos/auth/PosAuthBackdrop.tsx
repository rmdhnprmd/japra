"use client";

import { useEffect, useRef } from "react";

/**
 * Ambient 3D "dot terrain" behind the POS login card.
 * Pure Canvas 2D with a hand-rolled perspective projection: no extra deps,
 * works offline, pauses when the tab is hidden and respects reduced motion.
 *
 * Perf notes:
 * - Canvas only covers the lower 66% of the viewport (no CSS mask → no extra
 *   offscreen compositing pass every frame); the fade is baked into dot alpha.
 * - Dots are batched by quantised colour/alpha: ~100 fills per frame instead of ~3800.
 * - Throttled to 30fps with wall-clock time, so motion speed is unchanged.
 */

const COLS = 96;
const ROWS = 40;
const WIDTH = 64; // world units across
const Z_NEAR = 3;
const Z_FAR = 34;
const CAM_HEIGHT = 2.6;
const TOP_FRACTION = 0.34; // canvas starts here (area above was fully masked before)
const FADE_FRACTION = 0.28; // fade-in band below TOP_FRACTION
const FPS = 30;
const K_LEVELS = 12; // colour buckets (base → accent)
const A_LEVELS = 10; // alpha buckets
const BUCKETS = K_LEVELS * A_LEVELS;

type Rgb = [number, number, number];

function parseColor(value: string, fallback: Rgb): Rgb {
  const v = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.replace(/./g, (c) => c + c);
    const n = Number.parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = /rgba?\(([^)]+)\)/i.exec(v);
  if (rgb) {
    const [r, g, b] = rgb[1].split(/[\s,/]+/).map(Number);
    if ([r, g, b].every(Number.isFinite)) return [r, g, b];
  }
  return fallback;
}

function elevation(x: number, z: number, t: number) {
  return (
    Math.sin(x * 0.22 + t * 0.55) * 0.55 +
    Math.sin(z * 0.38 + t * 0.4) * 0.4 +
    Math.sin((x + z) * 0.15 - t * 0.3) * 0.6
  );
}

export function PosAuthBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Pre-compute grid (z spaced so near rows are sparser, like real perspective).
    const N = COLS * ROWS;
    const gx = new Float32Array(N);
    const gz = new Float32Array(N);
    const gr = new Float32Array(N);
    for (let r = 0; r < ROWS; r++) {
      const z = Z_FAR - (r / (ROWS - 1)) * (Z_FAR - Z_NEAR);
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        gx[i] = (c / (COLS - 1) - 0.5) * WIDTH;
        gz[i] = z;
        gr[i] = Math.random();
      }
    }

    // Per-frame scratch buffers (no allocations inside the render loop).
    const px = new Float32Array(N);
    const py = new Float32Array(N);
    const ps = new Float32Array(N);
    const pb = new Int16Array(N);
    const order = new Int32Array(N);
    const counts = new Int32Array(BUCKETS + 1);
    let styles: string[] = [];

    let width = 0;
    let height = 0; // viewport height
    let top = 0; // canvas offset from viewport top
    let focal = 1;
    let horizon = 0;
    let base: Rgb = [107, 98, 94];
    let accent: Rgb = [232, 93, 59];
    let isDark = false;

    const readColors = () => {
      const css = getComputedStyle(document.documentElement);
      isDark = document.documentElement.classList.contains("dark");
      base = parseColor(css.getPropertyValue("--muted"), base);
      accent = parseColor(css.getPropertyValue("--accent"), accent);
      const baseAlpha = isDark ? 0.5 : 0.6;
      const next: string[] = [];
      for (let kb = 0; kb < K_LEVELS; kb++) {
        const k = kb / (K_LEVELS - 1);
        const r = Math.round(base[0] + (accent[0] - base[0]) * k);
        const g = Math.round(base[1] + (accent[1] - base[1]) * k);
        const b = Math.round(base[2] + (accent[2] - base[2]) * k);
        for (let ab = 0; ab < A_LEVELS; ab++) {
          const a = ((ab + 0.5) / A_LEVELS) * baseAlpha;
          next.push(`rgba(${r},${g},${b},${a.toFixed(3)})`);
        }
      }
      styles = next;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      width = window.innerWidth;
      height = window.innerHeight;
      top = Math.round(height * TOP_FRACTION);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round((height - top) * dpr);
      // Draw in viewport coordinates; shift so the canvas origin sits at `top`.
      ctx.setTransform(dpr, 0, 0, dpr, 0, -top * dpr);
      focal = Math.max(width, height * 1.1) * 0.62;
      horizon = height * (width < 640 ? 0.5 : 0.44);
    };

    // Pointer ripple, projected back onto the ground plane.
    let pointerX = 0;
    let pointerZ = 12;
    let targetX = 0;
    let targetZ = 12;
    let pointerStrength = 0;
    let pointerActive = 0;
    const onPointerMove = (event: PointerEvent) => {
      const dy = event.clientY - horizon;
      if (dy <= 4) {
        pointerActive = 0;
        return;
      }
      targetZ = Math.min(Z_FAR, (CAM_HEIGHT * focal) / dy);
      targetX = ((event.clientX - width / 2) * targetZ) / focal;
      pointerActive = 1;
    };
    const onPointerLeave = () => {
      pointerActive = 0;
    };

    let time = 14;
    const draw = () => {
      ctx.clearRect(0, top, width, height - top);
      const cx = width / 2;
      const baseAlpha = isDark ? 0.5 : 0.6;
      const sizeScale = focal / 900;
      const fadeLen = height * FADE_FRACTION;
      const ripple = pointerStrength > 0.01;
      counts.fill(0);
      let visible = 0;

      for (let i = 0; i < N; i++) {
        const x = gx[i];
        const sx = cx + (x * focal) / gz[i];
        if (sx < -10 || sx > width + 10) continue; // cull before the trig work

        const z = gz[i];
        let e = elevation(x, z, time);
        if (ripple) {
          const dx = x - pointerX;
          const dz = z - pointerZ;
          const d2 = dx * dx + dz * dz;
          if (d2 < 120) {
            e += Math.exp(-d2 * 0.05) * 0.9 * Math.sin(Math.sqrt(d2) * 1.2 - time * 2.6) * pointerStrength;
          }
        }

        const sy = horizon + ((CAM_HEIGHT - e) * focal) / z;
        if (sy > height + 10 || sy <= top) continue;

        const depth = 1 - (z - Z_NEAR) / (Z_FAR - Z_NEAR); // 0 far → 1 near
        const k = Math.min(1, Math.max(0, (e + 0.6) / 1.8)); // crest factor
        const edge = 1 - Math.min(1, Math.abs(x) / (WIDTH * 0.5)) ** 3;
        const fade = Math.min(1, (sy - top) / fadeLen);
        const alpha = baseAlpha * fade * edge * Math.min(1, depth * 1.6) * (0.25 + 0.75 * k);
        if (alpha < 0.02) continue;

        const kb = Math.round(k * (K_LEVELS - 1));
        const ab = Math.min(A_LEVELS - 1, Math.floor((alpha / baseAlpha) * A_LEVELS));
        const bucket = kb * A_LEVELS + ab;
        px[visible] = sx;
        py[visible] = sy;
        ps[visible] = Math.min(4.5, Math.max(0.6, ((1.4 + gr[i] * 1.1) * sizeScale * 14) / z));
        pb[visible] = bucket;
        counts[bucket + 1]++;
        visible++;
      }

      // Counting sort by bucket → one path + one fill per style instead of one per dot.
      for (let b = 0; b < BUCKETS; b++) counts[b + 1] += counts[b];
      for (let j = 0; j < visible; j++) order[counts[pb[j]]++] = j;

      let j = 0;
      while (j < visible) {
        const bucket = pb[order[j]];
        ctx.fillStyle = styles[bucket];
        ctx.beginPath();
        while (j < visible && pb[order[j]] === bucket) {
          const p = order[j];
          ctx.moveTo(px[p] + ps[p], py[p]);
          ctx.arc(px[p], py[p], ps[p], 0, Math.PI * 2);
          j++;
        }
        ctx.fill();
      }
    };

    let frame = 0;
    let last = 0;
    const frameMs = 1000 / FPS;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const elapsed = now - last;
      if (elapsed < frameMs - 2) return; // throttle; time stays wall-clock based
      const dt = Math.min(elapsed / 1000, 0.1);
      last = now;
      time += dt;
      // Frame-rate independent easing (same feel as the old per-60fps-frame factors).
      const fp = 1 - Math.pow(1 - 0.07, dt * 60);
      const fs = 1 - Math.pow(1 - 0.05, dt * 60);
      pointerX += (targetX - pointerX) * fp;
      pointerZ += (targetZ - pointerZ) * fp;
      pointerStrength += (pointerActive - pointerStrength) * fs;
      draw();
    };
    const start = () => {
      if (frame || reduceMotion) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    const onResize = () => {
      resize();
      draw();
    };
    const themeObserver = new MutationObserver(() => {
      readColors();
      if (reduceMotion) draw();
    });

    readColors();
    resize();
    draw();
    canvas.style.opacity = "1";

    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    window.addEventListener("resize", onResize);
    if (!reduceMotion) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onPointerLeave);
      document.addEventListener("visibilitychange", onVisibility);
      start();
    }

    return () => {
      stop();
      themeObserver.disconnect();
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 top-[34%] z-0 w-full opacity-0 transition-opacity duration-[1200ms] ease-out"
    />
  );
}
