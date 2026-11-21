import { CanvasTexture, LinearFilter, SRGBColorSpace } from "three";
import type { LayerKind } from "./stackMaterials";

const DECK_TEX_SIZE = 512;

type DeckDrawerContext = {
  ctx: CanvasRenderingContext2D;
  size: number;
  lineMain: string;
  lineSoft: string;
};

const LAYER_STENCIL_CODES: Record<LayerKind, string> = {
  edge: "L01 // EDGE",
  kernel: "L02 // 24-SOD",
  core: "L03 // ACID",
  bi: "L04 // EXEC-BI",
};

function drawEdgeDeckSchematic({ ctx, lineSoft }: DeckDrawerContext): void {
  // Branch device PCB traces converging to center sync port
  ctx.lineWidth = 2.5;
  const routes: Array<Array<[number, number]>> = [
    [[110, 140], [180, 140], [220, 180], [256, 256]],
    [[400, 150], [340, 150], [300, 190], [256, 256]],
    [[140, 390], [200, 390], [235, 340], [256, 256]],
    [[385, 370], [320, 370], [285, 320], [256, 256]],
  ];
  for (const route of routes) {
    ctx.beginPath();
    route.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    const [sx, sy] = route[0];
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle wireless wave arcs around center
  ctx.strokeStyle = lineSoft;
  ctx.lineWidth = 1.6;
  for (let r = 56; r <= 148; r += 30) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawKernelDeckSchematic({ ctx, lineMain, lineSoft }: DeckDrawerContext): void {
  // Concentric 24-gate radar dial & orthogonal verification bus
  ctx.lineWidth = 2;
  for (const r of [84, 142, 184]) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = lineSoft;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.moveTo(256 + Math.cos(a) * 126, 256 + Math.sin(a) * 126);
    ctx.lineTo(256 + Math.cos(a) * 158, 256 + Math.sin(a) * 158);
  }
  ctx.stroke();
  // Cardinal bus rails
  ctx.strokeStyle = lineMain;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, 256);
  ctx.lineTo(130, 256);
  ctx.moveTo(382, 256);
  ctx.lineTo(472, 256);
  ctx.moveTo(256, 40);
  ctx.lineTo(256, 130);
  ctx.moveTo(256, 382);
  ctx.lineTo(256, 472);
  ctx.stroke();
}

function drawCoreDeckSchematic({ ctx, lineMain }: DeckDrawerContext): void {
  // Multi-tenant RLS isolation zones & ledger bus channels
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(56, 56, 210, 210);
  ctx.setLineDash([]);
  // Ledger parallel track lanes
  ctx.strokeStyle = lineMain;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const y = 315 + i * 28;
    ctx.moveTo(76, y);
    ctx.lineTo(436, y);
  }
  ctx.stroke();
  // Micro-node grid
  for (let x = 72; x <= 440; x += 46) {
    ctx.fillRect(x - 2, 290, 4, 4);
  }
}

function drawBiDeckSchematic({ ctx, size, lineMain, lineSoft }: DeckDrawerContext): void {
  // Executive BI coordinate frame, tick marks & crosshair
  ctx.lineWidth = 2;
  ctx.strokeRect(58, 58, size - 116, size - 116);
  ctx.strokeStyle = lineSoft;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 96; i < size - 64; i += 48) {
    ctx.moveTo(58, i);
    ctx.lineTo(74, i);
    ctx.moveTo(i, size - 58);
    ctx.lineTo(i, size - 74);
  }
  ctx.stroke();
  // Diagonal projection guide
  ctx.strokeStyle = lineMain;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(84, 388);
  ctx.lineTo(192, 316);
  ctx.lineTo(304, 240);
  ctx.lineTo(426, 134);
  ctx.stroke();
}

const DECK_SCHEMATIC_DRAWERS: Record<LayerKind, (dc: DeckDrawerContext) => void> = {
  edge: drawEdgeDeckSchematic,
  kernel: drawKernelDeckSchematic,
  core: drawCoreDeckSchematic,
  bi: drawBiDeckSchematic,
};

/** Procedural 512px Swiss blueprint deck surface texture tailored per architectural layer. */
export function createDeckSurfaceTexture(
  kind: LayerKind,
  active: boolean,
  maxAnisotropy = 4,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = DECK_TEX_SIZE;
  canvas.height = DECK_TEX_SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const S = DECK_TEX_SIZE;

    // Subtle brushed obsidian (inactive) vs luminous Nebula Lavender (active)
    const grad = ctx.createLinearGradient(0, 0, S, S);
    if (active) {
      grad.addColorStop(0, "#b968ff");
      grad.addColorStop(0.5, "#7e3af2");
      grad.addColorStop(1, "#3b1c69");
    } else {
      grad.addColorStop(0, "#1c2028");
      grad.addColorStop(0.55, "#15181f");
      grad.addColorStop(1, "#101217");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    // Fine Swiss blueprint micro-grid (single batched stroke path)
    ctx.strokeStyle = active
      ? "rgba(248, 252, 253, 0.22)"
      : "rgba(175, 184, 194, 0.09)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 32; i < S; i += 32) {
      ctx.moveTo(i, 16);
      ctx.lineTo(i, S - 16);
      ctx.moveTo(16, i);
      ctx.lineTo(S - 16, i);
    }
    ctx.stroke();

    // Layer-specific schematic artwork etched onto the deck
    const lineMain = active
      ? "rgba(255, 255, 255, 0.72)"
      : "rgba(175, 184, 194, 0.24)";
    const lineSoft = active
      ? "rgba(248, 252, 253, 0.36)"
      : "rgba(175, 184, 194, 0.13)";
    const nodeFill = active ? "#ffffff" : "rgba(175, 184, 194, 0.48)";

    ctx.strokeStyle = lineMain;
    ctx.fillStyle = nodeFill;

    DECK_SCHEMATIC_DRAWERS[kind]({ ctx, size: S, lineMain, lineSoft });

    // Perimeter recessed channel outline + corner alignment L-brackets
    ctx.strokeStyle = active
      ? "rgba(233, 196, 255, 0.55)"
      : "rgba(175, 184, 194, 0.24)";
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, S - 40, S - 40);

    // Corner stencil tag (L01 .. L04) — bold & crisp at isometric projection
    ctx.font = "700 24px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = active ? "rgba(255, 255, 255, 0.96)" : "rgba(175, 184, 194, 0.56)";
    ctx.fillText(LAYER_STENCIL_CODES[kind], 34, S - 34);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Crisp miniature POS interface texture for the Layer 0 tablet screen. */
export function createPosScreenTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#14101f";
    ctx.fillRect(0, 0, 256, 192);

    // Top bar
    ctx.fillStyle = "#2b1b42";
    ctx.fillRect(0, 0, 256, 28);
    ctx.fillStyle = "#d591fe";
    ctx.fillRect(14, 10, 44, 8);
    ctx.fillStyle = "#34d399";
    ctx.beginPath();
    ctx.arc(234, 14, 5, 0, Math.PI * 2);
    ctx.fill();

    // Product tiles (left 2x2)
    const tileColors = ["#3b2459", "#2a1e3d", "#2a1e3d", "#472a6d"];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = tileColors[r * 2 + c];
        ctx.fillRect(14 + c * 68, 42 + r * 62, 58, 52);
        ctx.fillStyle = "rgba(233, 196, 255, 0.7)";
        ctx.fillRect(22 + c * 68, 52 + r * 62, 28, 6);
        ctx.fillStyle = "rgba(175, 184, 194, 0.45)";
        ctx.fillRect(22 + c * 68, 66 + r * 62, 38, 5);
      }
    }

    // Cart panel (right)
    ctx.fillStyle = "#1d162a";
    ctx.fillRect(156, 42, 86, 136);
    ctx.fillStyle = "rgba(248, 252, 253, 0.72)";
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(166, 56 + i * 20, 48 - (i % 2) * 12, 6);
      ctx.fillStyle = "rgba(213, 145, 254, 0.65)";
      ctx.fillRect(218, 56 + i * 20, 14, 6);
      ctx.fillStyle = "rgba(248, 252, 253, 0.72)";
    }
    // Checkout CTA bar
    ctx.fillStyle = "#d591fe";
    ctx.fillRect(164, 146, 70, 22);
    ctx.fillStyle = "#121314";
    ctx.fillRect(182, 154, 34, 6);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Soft radial glow texture (128px bilinear — indistinguishable from 256px at 1/4 VRAM). */
export function createRadialGlowTexture(
  innerRgba: string,
  midRgba: string,
  outerRgba: string,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 3, 64, 64, 62);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(0.45, midRgba);
    grad.addColorStop(1, outerRgba);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Architectural Swiss blueprint base plinth with contact shadow & coordinate reticle. */
export function createPlinthReticleTexture(maxAnisotropy = 4): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const S = 512;
    const cx = S / 2;

    // Soft ambient occlusion shadow beneath the stack
    const shadow = ctx.createRadialGradient(cx, cx, 24, cx, cx, 230);
    shadow.addColorStop(0, "rgba(18, 19, 20, 0.34)");
    shadow.addColorStop(0.58, "rgba(18, 19, 20, 0.14)");
    shadow.addColorStop(1, "rgba(18, 19, 20, 0)");
    ctx.fillStyle = shadow;
    ctx.fillRect(0, 0, S, S);

    // Outer dotted blueprint bounding square
    ctx.strokeStyle = "rgba(18, 19, 20, 0.36)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.strokeRect(42, 42, S - 84, S - 84);
    ctx.setLineDash([]);

    // Precision inner crosshairs & concentric calibration rings
    ctx.strokeStyle = "rgba(18, 19, 20, 0.24)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cx, 166, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(42, cx);
    ctx.lineTo(S - 42, cx);
    ctx.moveTo(cx, 42);
    ctx.lineTo(cx, S - 42);
    ctx.stroke();

    // 4 corner pixel square markers matching BlueprintGrid PixelXMarker
    ctx.fillStyle = "rgba(18, 19, 20, 0.65)";
    const corners: Array<[number, number]> = [
      [42, 42],
      [S - 42, 42],
      [42, S - 42],
      [S - 42, S - 42],
    ];
    for (const [x, y] of corners) {
      ctx.fillRect(x - 6, y - 6, 12, 12);
    }
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

