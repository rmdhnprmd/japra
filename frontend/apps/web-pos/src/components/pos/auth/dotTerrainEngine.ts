import {
  buildTerrainStyles,
  parseTerrainColor,
  TERRAIN_A_LEVELS,
  TERRAIN_BUCKETS,
  TERRAIN_CAM_HEIGHT,
  TERRAIN_COLS,
  TERRAIN_FADE_FRACTION,
  TERRAIN_FPS,
  TERRAIN_K_LEVELS,
  TERRAIN_ROWS,
  TERRAIN_TOP_FRACTION,
  TERRAIN_WIDTH,
  TERRAIN_Z_FAR,
  TERRAIN_Z_NEAR,
  terrainElevation,
  type Rgb,
} from "./dotTerrainMath";

export function mountDotTerrain(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): () => void {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const N = TERRAIN_COLS * TERRAIN_ROWS;
  const gx = new Float32Array(N);
  const gz = new Float32Array(N);
  const gr = new Float32Array(N);
  for (let r = 0; r < TERRAIN_ROWS; r++) {
    const z = TERRAIN_Z_FAR - (r / (TERRAIN_ROWS - 1)) * (TERRAIN_Z_FAR - TERRAIN_Z_NEAR);
    for (let c = 0; c < TERRAIN_COLS; c++) {
      const i = r * TERRAIN_COLS + c;
      gx[i] = (c / (TERRAIN_COLS - 1) - 0.5) * TERRAIN_WIDTH;
      gz[i] = z;
      gr[i] = Math.random();
    }
  }

  const px = new Float32Array(N);
  const py = new Float32Array(N);
  const ps = new Float32Array(N);
  const pb = new Int16Array(N);
  const order = new Int32Array(N);
  const counts = new Int32Array(TERRAIN_BUCKETS + 1);
  let styles: string[] = [];
  let width = 0;
  let height = 0;
  let top = 0;
  let focal = 1;
  let horizon = 0;
  let base: Rgb = [107, 98, 94];
  let accent: Rgb = [232, 93, 59];
  let isDark = false;

  const readColors = () => {
    const css = getComputedStyle(document.documentElement);
    isDark = document.documentElement.classList.contains("dark");
    base = parseTerrainColor(css.getPropertyValue("--muted"), base);
    accent = parseTerrainColor(css.getPropertyValue("--accent"), accent);
    styles = buildTerrainStyles(base, accent, isDark ? 0.5 : 0.6);
  };

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    width = window.innerWidth;
    height = window.innerHeight;
    top = Math.round(height * TERRAIN_TOP_FRACTION);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round((height - top) * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, -top * dpr);
    focal = Math.max(width, height * 1.1) * 0.62;
    horizon = height * (width < 640 ? 0.5 : 0.44);
  };

  let pointerX = 0;
  let pointerZ = 12;
  let targetX = 0;
  let targetZ = 12;
  let pointerStrength = 0;
  let pointerActive = 0;
  const onPointerMove = (event: PointerEvent) => {
    const dy = event.clientY - horizon;
    if (dy <= 4) { pointerActive = 0; return; }
    targetZ = Math.min(TERRAIN_Z_FAR, (TERRAIN_CAM_HEIGHT * focal) / dy);
    targetX = ((event.clientX - width / 2) * targetZ) / focal;
    pointerActive = 1;
  };
  const onPointerLeave = () => { pointerActive = 0; };

  let time = 14;
  const draw = () => {
    ctx.clearRect(0, top, width, height - top);
    const cx = width / 2;
    const baseAlpha = isDark ? 0.5 : 0.6;
    const sizeScale = focal / 900;
    const fadeLen = height * TERRAIN_FADE_FRACTION;
    const ripple = pointerStrength > 0.01;
    counts.fill(0);
    let visible = 0;

    for (let i = 0; i < N; i++) {
      const x = gx[i];
      const sx = cx + (x * focal) / gz[i];
      if (sx < -10 || sx > width + 10) continue;
      const z = gz[i];
      let e = terrainElevation(x, z, time);
      if (ripple) {
        const dx = x - pointerX;
        const dz = z - pointerZ;
        const d2 = dx * dx + dz * dz;
        if (d2 < 120) e += Math.exp(-d2 * 0.05) * 0.9 * Math.sin(Math.sqrt(d2) * 1.2 - time * 2.6) * pointerStrength;
      }
      const sy = horizon + ((TERRAIN_CAM_HEIGHT - e) * focal) / z;
      if (sy > height + 10 || sy <= top) continue;

      const depth = 1 - (z - TERRAIN_Z_NEAR) / (TERRAIN_Z_FAR - TERRAIN_Z_NEAR);
      const k = Math.min(1, Math.max(0, (e + 0.6) / 1.8));
      const edge = 1 - Math.min(1, Math.abs(x) / (TERRAIN_WIDTH * 0.5)) ** 3;
      const fade = Math.min(1, (sy - top) / fadeLen);
      const alpha = baseAlpha * fade * edge * Math.min(1, depth * 1.6) * (0.25 + 0.75 * k);
      if (alpha < 0.02) continue;

      const kb = Math.round(k * (TERRAIN_K_LEVELS - 1));
      const ab = Math.min(TERRAIN_A_LEVELS - 1, Math.floor((alpha / baseAlpha) * TERRAIN_A_LEVELS));
      const bucket = kb * TERRAIN_A_LEVELS + ab;
      px[visible] = sx;
      py[visible] = sy;
      ps[visible] = Math.min(4.5, Math.max(0.6, ((1.4 + gr[i] * 1.1) * sizeScale * 14) / z));
      pb[visible] = bucket;
      counts[bucket + 1]++;
      visible++;
    }

    for (let b = 0; b < TERRAIN_BUCKETS; b++) counts[b + 1] += counts[b];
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
  const frameMs = 1000 / TERRAIN_FPS;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const elapsed = now - last;
    if (elapsed < frameMs - 2) return;
    const dt = Math.min(elapsed / 1000, 0.1);
    last = now;
    time += dt;
    const fp = 1 - Math.pow(1 - 0.07, dt * 60);
    const fs = 1 - Math.pow(1 - 0.05, dt * 60);
    pointerX += (targetX - pointerX) * fp;
    pointerZ += (targetZ - pointerZ) * fp;
    pointerStrength += (pointerActive - pointerStrength) * fs;
    draw();
  };
  const start = () => { if (!frame && !reduceMotion) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  const onVisibility = () => (document.hidden ? stop() : start());
  const onResize = () => { resize(); draw(); };
  const themeObserver = new MutationObserver(() => { readColors(); if (reduceMotion) draw(); });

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
}
