import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
} from "three";
import type { LayerKind } from "./stackMaterials";

const DECK_TEX_SIZE = 1024;

type DeckDrawerContext = {
  ctx: CanvasRenderingContext2D;
  size: number;
  lineMain: string;
  lineSoft: string;
  accentHex: string;
  secondaryHex: string;
};

const LAYER_STENCIL_CODES: Record<LayerKind, string> = {
  edge: "L01 // EDGE-POS",
  kernel: "L02 // 24-SOD GATE",
  core: "L03 // ACID-VAULT",
  bi: "L04 // EXEC-BI",
};

const LAYER_ACCENTS: Record<LayerKind, { primary: string; secondary: string; glow: string }> = {
  edge: { primary: "#d591fe", secondary: "#34d399", glow: "rgba(213, 145, 254, 0.34)" },
  kernel: { primary: "#d591fe", secondary: "#e9c4ff", glow: "rgba(185, 104, 255, 0.36)" },
  core: { primary: "#34d399", secondary: "#d591fe", glow: "rgba(52, 211, 153, 0.32)" },
  bi: { primary: "#d591fe", secondary: "#34d399", glow: "rgba(213, 145, 254, 0.36)" },
};

function drawEdgeDeckSchematic({
  ctx,
  lineSoft,
  accentHex,
  secondaryHex,
}: DeckDrawerContext): void {
  // High-precision PCB traces converging to central sync core (1024px space)
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = accentHex;
  const routes: Array<Array<[number, number]>> = [
    [[210, 270], [350, 270], [435, 355], [512, 512]],
    [[810, 290], [680, 290], [595, 375], [512, 512]],
    [[260, 780], [395, 780], [465, 680], [512, 512]],
    [[780, 745], [645, 745], [570, 645], [512, 512]],
  ];
  for (const route of routes) {
    ctx.beginPath();
    route.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    const [sx, sy] = route[0];
    ctx.fillStyle = secondaryHex;
    ctx.beginPath();
    ctx.arc(sx, sy, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  // Concentric telemetry pulse rings
  ctx.strokeStyle = lineSoft;
  ctx.lineWidth = 3;
  for (let r = 110; r <= 310; r += 64) {
    ctx.beginPath();
    ctx.arc(512, 512, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawKernelDeckSchematic({
  ctx,
  lineMain,
  lineSoft,
  accentHex,
  secondaryHex,
}: DeckDrawerContext): void {
  // Concentric 24-gate radar dial & orthogonal verification bus
  ctx.lineWidth = 4;
  ctx.strokeStyle = accentHex;
  for (const r of [168, 284, 372]) {
    ctx.beginPath();
    ctx.arc(512, 512, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = secondaryHex;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.moveTo(512 + Math.cos(a) * 244, 512 + Math.sin(a) * 244);
    ctx.lineTo(512 + Math.cos(a) * 324, 512 + Math.sin(a) * 324);
  }
  ctx.stroke();

  // Cardinal bus rails
  ctx.strokeStyle = lineMain;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(84, 512);
  ctx.lineTo(256, 512);
  ctx.moveTo(768, 512);
  ctx.lineTo(940, 512);
  ctx.moveTo(512, 84);
  ctx.lineTo(512, 256);
  ctx.moveTo(512, 768);
  ctx.lineTo(512, 940);
  ctx.stroke();

  ctx.strokeStyle = lineSoft;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(216, 216, 592, 592);
}

function drawCoreDeckSchematic({
  ctx,
  lineMain,
  accentHex,
  secondaryHex,
}: DeckDrawerContext): void {
  // Multi-tenant RLS isolation reactor bays & ledger bus channels
  ctx.lineWidth = 4;
  ctx.strokeStyle = accentHex;
  ctx.setLineDash([16, 12]);
  ctx.strokeRect(114, 114, 430, 430);
  ctx.setLineDash([]);

  // Reactor circular pad rings
  const pads: ReadonlyArray<readonly [number, number]> = [
    [220, 230],
    [410, 200],
    [200, 430],
  ];
  ctx.strokeStyle = secondaryHex;
  ctx.lineWidth = 3.5;
  for (const [px, py] of pads) {
    ctx.beginPath();
    ctx.arc(px, py, 64, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ledger parallel track lanes
  ctx.strokeStyle = lineMain;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const y = 635 + i * 54;
    ctx.moveTo(148, y);
    ctx.lineTo(876, y);
  }
  ctx.stroke();

  // Micro-node grid
  ctx.fillStyle = accentHex;
  for (let x = 148; x <= 880; x += 88) {
    ctx.fillRect(x - 5, 580, 10, 10);
  }
}

function drawBiDeckSchematic({
  ctx,
  size,
  lineMain,
  lineSoft,
  accentHex,
  secondaryHex,
}: DeckDrawerContext): void {
  // Executive BI coordinate frame, tick marks & horizon vector
  ctx.lineWidth = 4;
  ctx.strokeStyle = lineMain;
  ctx.strokeRect(116, 116, size - 232, size - 232);

  ctx.strokeStyle = lineSoft;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 192; i < size - 128; i += 88) {
    ctx.moveTo(116, i);
    ctx.lineTo(152, i);
    ctx.moveTo(i, size - 116);
    ctx.lineTo(i, size - 152);
  }
  ctx.stroke();

  // Diagonal cash-flow projection guide
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(168, 776);
  ctx.lineTo(384, 632);
  ctx.lineTo(608, 480);
  ctx.lineTo(852, 268);
  ctx.stroke();

  // Horizon node markers
  ctx.fillStyle = secondaryHex;
  for (const [nx, ny] of [
    [168, 776],
    [384, 632],
    [608, 480],
    [852, 268],
  ] as const) {
    ctx.beginPath();
    ctx.arc(nx, ny, 9, 0, Math.PI * 2);
    ctx.fill();
  }
}

const DECK_SCHEMATIC_DRAWERS: Record<LayerKind, (dc: DeckDrawerContext) => void> = {
  edge: drawEdgeDeckSchematic,
  kernel: drawKernelDeckSchematic,
  core: drawCoreDeckSchematic,
  bi: drawBiDeckSchematic,
};

/**
 * Procedural 1024px north.cloud Obsidian & Nebula Lavender deck surface texture
 * with 8x anisotropic filtering for razor-sharp isometric linework.
 */
export function createDeckSurfaceTexture(
  kind: LayerKind,
  active: boolean,
  maxAnisotropy = 8,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = DECK_TEX_SIZE;
  canvas.height = DECK_TEX_SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const S = DECK_TEX_SIZE;
    const palette = LAYER_ACCENTS[kind];

    // Deep north.cloud Obsidian base with subtle Nebula Lavender diagonal wash
    const grad = ctx.createLinearGradient(0, 0, S, S);
    if (active) {
      grad.addColorStop(0, "#251933");
      grad.addColorStop(0.5, "#191822");
      grad.addColorStop(1, "#121314");
    } else {
      grad.addColorStop(0, "#181b22");
      grad.addColorStop(0.55, "#14161c");
      grad.addColorStop(1, "#101216");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    // Subtle radial Nebula Lavender / Mint-Emerald hotspot in center of active deck
    if (active) {
      const radial = ctx.createRadialGradient(S * 0.5, S * 0.5, 40, S * 0.5, S * 0.5, S * 0.48);
      radial.addColorStop(0, palette.glow);
      radial.addColorStop(0.65, "rgba(185, 104, 255, 0.1)");
      radial.addColorStop(1, "rgba(18, 19, 20, 0)");
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, S, S);
    }

    // Fine 64px architectural micro-grid (crisp 1.5px stroke at 1024px)
    ctx.strokeStyle = active
      ? "rgba(248, 252, 253, 0.15)"
      : "rgba(175, 184, 194, 0.08)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 64; i < S; i += 64) {
      ctx.moveTo(i, 36);
      ctx.lineTo(i, S - 36);
      ctx.moveTo(36, i);
      ctx.lineTo(S - 36, i);
    }
    ctx.stroke();

    // Layer-specific schematic artwork etched onto the deck
    const lineMain = active
      ? "rgba(248, 252, 253, 0.78)"
      : "rgba(175, 184, 194, 0.24)";
    const lineSoft = active
      ? "rgba(213, 145, 254, 0.34)"
      : "rgba(175, 184, 194, 0.13)";

    DECK_SCHEMATIC_DRAWERS[kind]({
      ctx,
      size: S,
      lineMain,
      lineSoft,
      accentHex: active ? palette.primary : "rgba(175, 184, 194, 0.3)",
      secondaryHex: active ? palette.secondary : "rgba(175, 184, 194, 0.35)",
    });

    // Perimeter dual-tone Nebula Lavender / Mint-Emerald channel frame
    const borderGrad = ctx.createLinearGradient(0, 0, S, S);
    borderGrad.addColorStop(0, palette.primary);
    borderGrad.addColorStop(0.5, "#e9c4ff");
    borderGrad.addColorStop(1, palette.secondary);
    ctx.strokeStyle = active ? borderGrad : "rgba(175, 184, 194, 0.24)";
    ctx.lineWidth = 5;
    ctx.strokeRect(40, 40, S - 80, S - 80);

    // 4 Corner `+` crosshair fiducials
    ctx.strokeStyle = active ? "#f8fcfd" : "rgba(248, 252, 253, 0.45)";
    ctx.lineWidth = 3;
    for (const [cx, cy] of [
      [76, 76],
      [S - 76, 76],
      [76, S - 76],
      [S - 76, S - 76],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy);
      ctx.lineTo(cx + 14, cy);
      ctx.moveTo(cx, cy - 14);
      ctx.lineTo(cx, cy + 14);
      ctx.stroke();
    }

    // Corner stencil tag (L01 .. L04) — ultra-crisp 44px monospace at 1024px
    ctx.font = "700 44px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = active ? "#f8fcfd" : "rgba(175, 184, 194, 0.62)";
    ctx.fillText(LAYER_STENCIL_CODES[kind], 68, S - 64);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** High-DPI 512x384 mipmapped JapraERP POS interface texture for the Layer 0 terminal. */
export function createPosScreenTexture(maxAnisotropy = 4): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Deep Obsidian UI backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 512, 384);
    bgGrad.addColorStop(0, "#121314");
    bgGrad.addColorStop(1, "#1d2024");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 512, 384);

    // Top Nebula Lavender Header Bar
    const topGrad = ctx.createLinearGradient(0, 0, 512, 0);
    topGrad.addColorStop(0, "#251933");
    topGrad.addColorStop(0.6, "#3b2354");
    topGrad.addColorStop(1, "#251933");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, 512, 52);

    ctx.fillStyle = "#d591fe";
    ctx.fillRect(28, 18, 96, 16);
    ctx.fillStyle = "#34d399";
    ctx.beginPath();
    ctx.arc(468, 26, 10, 0, Math.PI * 2);
    ctx.fill();

    // Product tiles (left 2x2 grid with Nebula Lavender & Mint-Emerald top accents)
    const tileAccents = ["#d591fe", "#e9c4ff", "#b968ff", "#34d399"];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        const tx = 28 + c * 136;
        const ty = 80 + r * 128;
        ctx.fillStyle = "#16181b";
        ctx.fillRect(tx, ty, 118, 108);
        ctx.fillStyle = tileAccents[r * 2 + c];
        ctx.fillRect(tx, ty, 118, 8);
        ctx.fillStyle = "#f8fcfd";
        ctx.fillRect(tx + 16, ty + 28, 64, 12);
        ctx.fillStyle = "rgba(175, 184, 194, 0.72)";
        ctx.fillRect(tx + 16, ty + 52, 82, 10);
        ctx.fillStyle = "rgba(52, 211, 153, 0.75)";
        ctx.fillRect(tx + 16, ty + 76, 48, 8);
      }
    }

    // Cart & Live Settlement Panel (right)
    ctx.fillStyle = "#16181b";
    ctx.fillRect(312, 80, 172, 276);
    ctx.strokeStyle = "rgba(213, 145, 254, 0.55)";
    ctx.lineWidth = 3;
    ctx.strokeRect(312, 80, 172, 276);

    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = "rgba(248, 252, 253, 0.85)";
      ctx.fillRect(332, 108 + i * 40, 92 - (i % 2) * 22, 12);
      ctx.fillStyle = "#d591fe";
      ctx.fillRect(436, 108 + i * 40, 28, 12);
    }

    // Nebula Lavender Checkout CTA Bar
    const ctaGrad = ctx.createLinearGradient(328, 290, 468, 336);
    ctaGrad.addColorStop(0, "#d591fe");
    ctaGrad.addColorStop(1, "#b968ff");
    ctx.fillStyle = ctaGrad;
    ctx.fillRect(328, 292, 140, 44);
    ctx.fillStyle = "#121314";
    ctx.fillRect(362, 308, 72, 12);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Soft radial glow texture (256px smooth gradient for under-pedestal Nebula Lavender projection). */
export function createRadialGlowTexture(
  innerRgba: string,
  midRgba: string,
  outerRgba: string,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 124);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(0.48, midRgba);
    grad.addColorStop(1, outerRgba);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** 1024px Architectural Swiss blueprint base plinth with contact shadow & coordinate reticle. */
export function createPlinthReticleTexture(maxAnisotropy = 8): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const S = 1024;
    const cx = S / 2;

    // Ground ambient occlusion contact shadow beneath the single-stage pedestal
    const shadow = ctx.createRadialGradient(cx, cx, 48, cx, cx, 440);
    shadow.addColorStop(0, "rgba(18, 19, 20, 0.4)");
    shadow.addColorStop(0.55, "rgba(18, 19, 20, 0.15)");
    shadow.addColorStop(1, "rgba(18, 19, 20, 0)");
    ctx.fillStyle = shadow;
    ctx.fillRect(0, 0, S, S);

    // Outer solid hairline blueprint bounding frame
    ctx.strokeStyle = "rgba(18, 19, 20, 0.34)";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(84, 84, S - 168, S - 168);

    // Precision inner crosshairs & concentric turntable degree rings
    ctx.strokeStyle = "rgba(18, 19, 20, 0.26)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cx, 344, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(213, 145, 254, 0.32)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cx, 276, 0, Math.PI * 2);
    ctx.stroke();

    // Degree tick marks around outer turntable ring
    ctx.strokeStyle = "rgba(18, 19, 20, 0.32)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const r0 = i % 3 === 0 ? 324 : 334;
      ctx.moveTo(cx + Math.cos(a) * r0, cx + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * 344, cx + Math.sin(a) * 344);
    }
    ctx.stroke();

    // Orthogonal axis lines
    ctx.strokeStyle = "rgba(18, 19, 20, 0.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(84, cx);
    ctx.lineTo(S - 84, cx);
    ctx.moveTo(cx, 84);
    ctx.lineTo(cx, S - 84);
    ctx.stroke();

    // 4 corner `+` crosshair markers matching craft hairline system
    ctx.strokeStyle = "rgba(18, 19, 20, 0.72)";
    ctx.lineWidth = 3.5;
    const corners: Array<[number, number]> = [
      [84, 84],
      [S - 84, 84],
      [84, S - 84],
      [S - 84, S - 84],
    ];
    for (const [x, y] of corners) {
      ctx.beginPath();
      ctx.moveTo(x - 16, y);
      ctx.lineTo(x + 16, y);
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x, y + 16);
      ctx.stroke();
    }
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}
