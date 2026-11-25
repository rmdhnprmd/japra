import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearMipmapNearestFilter,
  SRGBColorSpace,
} from "three";

/** Helper to draw a rounded rectangle path on a 2D canvas context. */
function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/** Helper to draw a rounded rectangle path with independent top and bottom corner radii. */
function roundRectAsymPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rTop: number,
  rBottom: number,
): void {
  const rt = Math.min(rTop, w * 0.5, h * 0.5);
  const rb = Math.min(rBottom, w * 0.5, h * 0.5);
  ctx.beginPath();
  // In Canvas 2D, y=0 is the TOP edge and y=h is the BOTTOM edge
  ctx.moveTo(x + rt, y);
  ctx.lineTo(x + w - rt, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rt);
  ctx.lineTo(x + w, y + h - rb);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rb, y + h);
  ctx.lineTo(x + rb, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rb);
  ctx.lineTo(x, y + rt);
  ctx.quadraticCurveTo(x, y, x + rt, y);
  ctx.closePath();
}

/**
 * Ultra-Crisp 2048x1280 (2x Retina supersampled) JapraERP "Unified Stack" 4-module live dashboard texture
 * for the 3D Studio MacBook Pro Retina display (with authentic concentric rounded corners & camera notch).
 */
export function createMacbookScreenTexture(maxAnisotropy = 16): CanvasTexture {
  const W = 1024;
  const H = 640;
  const SCALE = 2;
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.scale(SCALE, SCALE);
    ctx.clearRect(0, 0, W, H);

    // Clip active Liquid Retina display to concentric rounded corners matching the MacBook Pro lid curvature
    const TOP_CORNER_PX = 37;
    const BOTTOM_CORNER_PX = 14;
    ctx.save();
    roundRectAsymPath(ctx, 0, 0, W, H, TOP_CORNER_PX, BOTTOM_CORNER_PX);
    ctx.clip();

    // 1. High-Contrast Deep Obsidian Glass Backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, "#090a0d");
    bgGrad.addColorStop(0.5, "#101217");
    bgGrad.addColorStop(1, "#07080a");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle Nebula Lavender ambient screen glow
    const glow = ctx.createRadialGradient(W * 0.54, H * 0.48, 30, W * 0.54, H * 0.48, 460);
    glow.addColorStop(0, "rgba(213, 145, 254, 0.22)");
    glow.addColorStop(0.55, "rgba(180, 105, 255, 0.08)");
    glow.addColorStop(1, "rgba(18, 19, 20, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Fine blueprint grid lines inside screen
    ctx.strokeStyle = "rgba(175, 184, 194, 0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 64; x < W; x += 64) {
      ctx.moveTo(x, 44);
      ctx.lineTo(x, H);
    }
    for (let y = 44; y < H; y += 64) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    // 2. macOS / JapraERP Top Telemetry Chrome Bar
    ctx.fillStyle = "#181a20";
    ctx.fillRect(0, 0, W, 44);
    ctx.strokeStyle = "rgba(175, 184, 194, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 44);
    ctx.lineTo(W, 44);
    ctx.stroke();

    // Window dots (shifted slightly inward so they sit harmoniously inside the rounded top-left corner)
    const dots = ["#4b525d", "#848d98", "#d591fe"];
    dots.forEach((color, idx) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(34 + idx * 18, 23, 5.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Authentic MacBook Pro Camera Notch Silhouette in top center
    ctx.fillStyle = "#050608";
    roundRectPath(ctx, W / 2 - 78, -8, 156, 36, 10);
    ctx.fill();
    ctx.fillStyle = "#1a2230";
    ctx.beginPath();
    ctx.arc(W / 2, 13, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#34d399";
    ctx.beginPath();
    ctx.arc(W / 2 + 18, 13, 2, 0, Math.PI * 2);
    ctx.fill();

    // Top bar title & live sync badge
    ctx.font = "800 16px ui-sans-serif, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("JAPRA // UNIFIED-STACK v4.2", 102, 28);

    // Sync pill on top right (shifted slightly inward from rounded top-right corner)
    ctx.fillStyle = "rgba(52, 211, 153, 0.2)";
    roundRectPath(ctx, W - 210, 9, 182, 27, 8);
    ctx.fill();
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#34d399";
    ctx.beginPath();
    ctx.arc(W - 192, 22.5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = "800 14px ui-sans-serif, system-ui, -apple-system, sans-serif";
    ctx.fillText("ACID SYNC 100%", W - 176, 27.5);

    // 3. Left Navigation Rail
    ctx.fillStyle = "#121419";
    ctx.fillRect(0, 45, 174, H - 45);
    ctx.strokeStyle = "rgba(175, 184, 194, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(174, 45);
    ctx.lineTo(174, H);
    ctx.stroke();

    const navItems = [
      { label: "01 POS EDGE", active: true },
      { label: "02 PSAK COGS", active: false },
      { label: "03 3-WAY PO", active: false },
      { label: "04 GL LEDGER", active: false },
      { label: "05 BRANCHES", active: false },
    ];
    navItems.forEach((item, idx) => {
      const y = 70 + idx * 56;
      if (item.active) {
        ctx.fillStyle = "rgba(213, 145, 254, 0.22)";
        ctx.fillRect(12, y, 150, 40);
        ctx.fillStyle = "#d591fe";
        ctx.fillRect(12, y, 5, 40);
      }
      ctx.font = "800 14.5px ui-sans-serif, system-ui, -apple-system, sans-serif";
      ctx.fillStyle = item.active ? "#ffffff" : "#9ba5b1";
      ctx.fillText(item.label, 26, y + 25);
    });

    // Bottom rail status card
    ctx.fillStyle = "rgba(213, 145, 254, 0.12)";
    ctx.fillRect(12, H - 112, 150, 90);
    ctx.strokeStyle = "rgba(213, 145, 254, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(12, H - 112, 150, 90);
    ctx.font = "800 14px ui-sans-serif, system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#e3b5ff";
    ctx.fillText("72H OFFLINE", 24, H - 82);
    ctx.fillStyle = "#d0d8e2";
    ctx.fillText("QUEUE: 0 TX", 24, H - 58);
    ctx.fillStyle = "#34d399";
    ctx.fillRect(24, H - 38, 124, 7);

    // 4. Main 2x2 Unified Stack Module Cards
    const cards = [
      {
        x: 196,
        y: 66,
        w: 394,
        h: 258,
        tag: "MOD_01 // POS CHECKOUT",
        stat: "8.4 ms",
        sub: "72-HOUR OFFLINE CONTINUITY",
        accent: "#d591fe",
        kind: "bars" as const,
      },
      {
        x: 610,
        y: 66,
        w: 394,
        h: 258,
        tag: "MOD_02 // PSAK 202 COGS",
        stat: "MOV-AVG",
        sub: "REAL-TIME VALUATION LOCK",
        accent: "#e3b5ff",
        kind: "wave" as const,
      },
      {
        x: 196,
        y: 344,
        w: 394,
        h: 270,
        tag: "MOD_03 // 3-WAY MATCH",
        stat: "PO = GRN = INV",
        sub: "24 AUTOMATED SOD RULES",
        accent: "#34d399",
        kind: "nodes" as const,
      },
      {
        x: 610,
        y: 344,
        w: 394,
        h: 270,
        tag: "MOD_04 // DOUBLE-ENTRY GL",
        stat: "DR == CR",
        sub: "ZERO OVERNIGHT BATCHES",
        accent: "#d591fe",
        kind: "ledger" as const,
      },
    ];

    for (const c of cards) {
      ctx.fillStyle = "rgba(18, 20, 26, 0.96)";
      ctx.fillRect(c.x, c.y, c.w, c.h);

      ctx.fillStyle = c.accent;
      ctx.fillRect(c.x, c.y, c.w, 6);

      ctx.strokeStyle = "rgba(175, 184, 194, 0.42)";
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x, c.y, c.w, c.h);

      ctx.font = "800 15.5px ui-sans-serif, system-ui, -apple-system, sans-serif";
      ctx.fillStyle = "#dce3ec";
      ctx.fillText(c.tag, c.x + 22, c.y + 36);

      ctx.font = "900 42px ui-sans-serif, system-ui, -apple-system, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(c.stat, c.x + 22, c.y + 88);

      ctx.font = "800 14.5px ui-sans-serif, system-ui, -apple-system, sans-serif";
      ctx.fillStyle = c.accent;
      ctx.fillText(c.sub, c.x + 22, c.y + 114);

      if (c.kind === "bars") {
        const heights = [48, 72, 60, 92, 84, 108, 96, 116, 104, 124];
        heights.forEach((bh, i) => {
          const bx = c.x + 24 + i * 35;
          const by = c.y + c.h - 22 - bh;
          ctx.fillStyle = i >= 7 ? "#d591fe" : "rgba(213, 145, 254, 0.36)";
          ctx.fillRect(bx, by, 22, bh);
        });
      } else if (c.kind === "wave") {
        const pts: Array<[number, number]> = [
          [c.x + 24, c.y + 216],
          [c.x + 92, c.y + 192],
          [c.x + 164, c.y + 202],
          [c.x + 236, c.y + 162],
          [c.x + 304, c.y + 150],
          [c.x + 368, c.y + 128],
        ];
        ctx.fillStyle = "rgba(213, 145, 254, 0.16)";
        ctx.beginPath();
        ctx.moveTo(pts[0][0], c.y + c.h - 22);
        pts.forEach(([px, py]) => ctx.lineTo(px, py));
        ctx.lineTo(pts[pts.length - 1][0], c.y + c.h - 22);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = "#d591fe";
        ctx.lineWidth = 4;
        ctx.beginPath();
        pts.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.stroke();

        pts.forEach(([px, py]) => {
          ctx.fillStyle = "#f8fcfd";
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (c.kind === "nodes") {
        const ny = c.y + 190;
        const nodes = [
          { x: c.x + 74, label: "PO" },
          { x: c.x + 196, label: "GRN" },
          { x: c.x + 318, label: "INV" },
        ];
        ctx.strokeStyle = "#34d399";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(nodes[0].x, ny);
        ctx.lineTo(nodes[2].x, ny);
        ctx.stroke();

        for (const n of nodes) {
          ctx.fillStyle = "#121419";
          ctx.beginPath();
          ctx.arc(n.x, ny, 35, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#34d399";
          ctx.lineWidth = 3.5;
          ctx.stroke();
          ctx.font = "800 17px ui-sans-serif, system-ui, -apple-system, sans-serif";
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.fillText(n.label, n.x, ny + 6);
        }
        ctx.textAlign = "left";
      } else {
        for (let r = 0; r < 3; r++) {
          const ry = c.y + 138 + r * 38;
          ctx.fillStyle = "rgba(175, 184, 194, 0.14)";
          ctx.fillRect(c.x + 24, ry, 344, 24);
          ctx.fillStyle = "#d591fe";
          ctx.fillRect(c.x + 24, ry, 168, 24);
          ctx.fillStyle = "#34d399";
          ctx.fillRect(c.x + 196, ry, 172, 24);
        }
      }
    }
    // Subtle diagonal Retina glass sheen overlay for authentic glossy display clarity
    const glassGrad = ctx.createLinearGradient(0, 0, W * 0.65, H);
    glassGrad.addColorStop(0, "rgba(255, 255, 255, 0.055)");
    glassGrad.addColorStop(0.38, "rgba(255, 255, 255, 0.015)");
    glassGrad.addColorStop(0.42, "rgba(255, 255, 255, 0)");
    glassGrad.addColorStop(1, "rgba(213, 145, 254, 0.025)");
    ctx.fillStyle = glassGrad;
    ctx.fillRect(0, 0, W, H);

    // Crisp concentric inner bezel rim along the rounded screen perimeter
    roundRectAsymPath(ctx, 1, 1, W - 2, H - 2, TOP_CORNER_PX - 1, BOTTOM_CORNER_PX - 1);
    ctx.strokeStyle = "rgba(175, 184, 194, 0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  // Mipmaps MUST be enabled for WebGL hardware anisotropic filtering to work and prevent Nyquist pixelation!
  // LinearMipmapNearestFilter snaps to the sharper mip level while 16x anisotropy keeps tilted text crisp.
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapNearestFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

type KeyDef = {
  w: number;
  label?: string;
  sub?: string;
  align?: "left" | "center" | "right";
  touchId?: boolean;
};

/**
 * High-DPI 2048x1400 authentic Apple MacBook Pro 16" (M3/M4 Space Grey) Top-Case Deck Texture:
 * - Precision micro-perforated stereo speaker grilles flanking the keyboard well
 * - Recessed matte-black anodized aluminum keyboard well (`#0e1013`)
 * - Authentic 6-row Apple Magic Keyboard layout with full-height F1..F12 row, circular Touch ID sensor ring,
 *   staggered QWERTY keycaps with printed legends, and inverted-T half-height arrow cluster
 * - Large centered Force Touch glass trackpad with subtle metallic seam
 */
export function createMacbookTopDeckTexture(maxAnisotropy = 16): CanvasTexture {
  const W = 2048;
  const H = 1400;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, W, H);

    // 1. Left & Right Micro-Perforated Speaker Grilles (flanking the keyboard well)
    const wellX = 276;
    const wellY = 126;
    const wellW = 1496;
    const wellH = 626;

    const drawSpeakerGrille = (gx: number, gy: number, gw: number, gh: number) => {
      ctx.fillStyle = "rgba(16, 18, 22, 0.52)";
      const step = 7;
      for (let y = gy; y < gy + gh; y += step) {
        const rowShift = ((y / step) | 0) % 2 === 0 ? 0 : step * 0.5;
        for (let x = gx + rowShift; x < gx + gw; x += step) {
          ctx.fillRect(x, y, 2.3, 2.3);
        }
      }
    };

    // Left & Right speaker grilles matching reference photo 2
    drawSpeakerGrille(78, wellY + 12, 162, wellH - 24);
    drawSpeakerGrille(wellX + wellW + 36, wellY + 12, 162, wellH - 24);

    // 2. Deep Recessed All-Black Anodized Keyboard Well (Apple M2/M3/M4 Pro signature black well)
    roundRectPath(ctx, wellX - 4, wellY - 4, wellW + 8, wellH + 8, 22);
    ctx.fillStyle = "rgba(42, 45, 52, 0.85)";
    ctx.fill();

    roundRectPath(ctx, wellX, wellY, wellW, wellH, 18);
    ctx.fillStyle = "#0b0c0f";
    ctx.fill();

    // Inner bevel shadow inside the black well
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 3. Authentic 6-Row Apple Magic Keyboard Layout
    const rows: KeyDef[][] = [
      // Row 0: Esc (1.55u), F1..F12 (1u each), Touch ID (1u) -> total 14.55u
      [
        { w: 1.55, label: "esc", align: "left" },
        { w: 1, label: "F1", sub: "☀" },
        { w: 1, label: "F2", sub: "☀" },
        { w: 1, label: "F3", sub: "⊞" },
        { w: 1, label: "F4", sub: "⌕" },
        { w: 1, label: "F5", sub: "🎤" },
        { w: 1, label: "F6", sub: "☾" },
        { w: 1, label: "F7", sub: "⏮" },
        { w: 1, label: "F8", sub: "⏯" },
        { w: 1, label: "F9", sub: "⏭" },
        { w: 1, label: "F10", sub: "🔇" },
        { w: 1, label: "F11", sub: "🔉" },
        { w: 1, label: "F12", sub: "🔊" },
        { w: 1, touchId: true },
      ],
      // Row 1: `~ (1u), 1..0, -, =, delete (1.55u) -> total 14.55u
      [
        { w: 1, label: "`", sub: "~" },
        { w: 1, label: "1", sub: "!" },
        { w: 1, label: "2", sub: "@" },
        { w: 1, label: "3", sub: "#" },
        { w: 1, label: "4", sub: "$" },
        { w: 1, label: "5", sub: "%" },
        { w: 1, label: "6", sub: "^" },
        { w: 1, label: "7", sub: "&" },
        { w: 1, label: "8", sub: "*" },
        { w: 1, label: "9", sub: "(" },
        { w: 1, label: "0", sub: ")" },
        { w: 1, label: "-", sub: "_" },
        { w: 1, label: "=", sub: "+" },
        { w: 1.55, label: "⌫", align: "right" },
      ],
      // Row 2: tab (1.55u), Q..P, [, ], \ (1u) -> total 14.55u
      [
        { w: 1.55, label: "⇥", align: "left" },
        { w: 1, label: "Q" },
        { w: 1, label: "W" },
        { w: 1, label: "E" },
        { w: 1, label: "R" },
        { w: 1, label: "T" },
        { w: 1, label: "Y" },
        { w: 1, label: "U" },
        { w: 1, label: "I" },
        { w: 1, label: "O" },
        { w: 1, label: "P" },
        { w: 1, label: "[", sub: "{" },
        { w: 1, label: "]", sub: "}" },
        { w: 1, label: "\\", sub: "|" },
      ],
      // Row 3: caps lock (1.8u), A..L, ;, ', return (1.75u) -> total 14.55u
      [
        { w: 1.8, label: "⇪", align: "left" },
        { w: 1, label: "A" },
        { w: 1, label: "S" },
        { w: 1, label: "D" },
        { w: 1, label: "F" },
        { w: 1, label: "G" },
        { w: 1, label: "H" },
        { w: 1, label: "J" },
        { w: 1, label: "K" },
        { w: 1, label: "L" },
        { w: 1, label: ";", sub: ":" },
        { w: 1, label: "'", sub: "\"" },
        { w: 1.75, label: "⏎", align: "right" },
      ],
      // Row 4: shift (2.3u), Z..M, ,, ., /, shift (2.25u) -> total 14.55u
      [
        { w: 2.3, label: "⇧", align: "left" },
        { w: 1, label: "Z" },
        { w: 1, label: "X" },
        { w: 1, label: "C" },
        { w: 1, label: "V" },
        { w: 1, label: "B" },
        { w: 1, label: "N" },
        { w: 1, label: "M" },
        { w: 1, label: ",", sub: "<" },
        { w: 1, label: ".", sub: ">" },
        { w: 1, label: "/", sub: "?" },
        { w: 2.25, label: "⇧", align: "right" },
      ],
    ];

    const padX = wellX + 20;
    const padY = wellY + 20;
    const innerW = wellW - 40;
    const gap = 12;
    const rowH = 88;
    const rowStep = rowH + gap;

    const drawKeycap = (
      kx: number,
      ky: number,
      kw: number,
      kh: number,
      key: KeyDef,
    ) => {
      // Subtle backlit halo under keycap
      roundRectPath(ctx, kx - 1, ky - 1, kw + 2, kh + 2, 11);
      ctx.fillStyle = "rgba(240, 246, 255, 0.22)";
      ctx.fill();

      // Matte black keycap surface with subtle top-to-bottom curvature gradient
      roundRectPath(ctx, kx, ky, kw, kh, 10);
      const kGrad = ctx.createLinearGradient(kx, ky, kx, ky + kh);
      kGrad.addColorStop(0, "#1d2026");
      kGrad.addColorStop(0.5, "#15181d");
      kGrad.addColorStop(1, "#121419");
      ctx.fillStyle = kGrad;
      ctx.fill();

      // Crisp backlit rim highlight
      ctx.strokeStyle = "rgba(248, 252, 253, 0.24)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (key.touchId) {
        // Circular Touch ID fingerprint sensor ring
        const cx = kx + kw * 0.5;
        const cy = ky + kh * 0.5;
        const r = Math.min(kw, kh) * 0.31;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = "#101216";
        ctx.fill();
        ctx.strokeStyle = "rgba(215, 224, 236, 0.52)";
        ctx.lineWidth = 2.2;
        ctx.stroke();
        return;
      }

      if (!key.label) return;

      ctx.fillStyle = "rgba(248, 252, 253, 0.88)";
      if (key.sub) {
        // Dual-legend key (e.g., number row or function row)
        ctx.font = "600 17px ui-sans-serif, system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(248, 252, 253, 0.65)";
        ctx.fillText(key.sub, kx + kw * 0.5, ky + 32);

        ctx.font = "600 21px ui-sans-serif, system-ui, -apple-system, sans-serif";
        ctx.fillStyle = "rgba(248, 252, 253, 0.92)";
        ctx.fillText(key.label, kx + kw * 0.5, ky + kh - 16);
      } else if (key.align === "left") {
        ctx.font = "600 20px ui-sans-serif, system-ui, -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(key.label, kx + 16, ky + kh - 18);
      } else if (key.align === "right") {
        ctx.font = "600 22px ui-sans-serif, system-ui, -apple-system, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(key.label, kx + kw - 16, ky + kh - 18);
      } else {
        // Centered letter key
        ctx.font = "600 26px ui-sans-serif, system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(key.label, kx + kw * 0.5, ky + kh * 0.5 + 9);

        // Tactile homing bump on F and J keys
        if (key.label === "F" || key.label === "J") {
          ctx.fillStyle = "rgba(248, 252, 253, 0.65)";
          ctx.fillRect(kx + kw * 0.5 - 10, ky + kh - 12, 20, 2.5);
        }
      }
    };

    // Render top 5 rows
    rows.forEach((row, rIdx) => {
      const totalUnits = row.reduce((acc, k) => acc + k.w, 0);
      const totalGaps = (row.length - 1) * gap;
      const unitPx = (innerW - totalGaps) / totalUnits;
      let curX = padX;
      const curY = padY + rIdx * rowStep;

      for (const key of row) {
        const kw = key.w * unitPx;
        drawKeycap(curX, curY, kw, rowH, key);
        curX += kw + gap;
      }
    });

    // Render Row 5 (Bottom Row: fn, control, option, command, spacebar, command, option + inverted-T arrows)
    const bottomY = padY + 5 * rowStep;
    const bottomSpecs: Array<{
      w: number;
      top?: string;
      bottom?: string;
      isArrowCluster?: boolean;
    }> = [
      { w: 1.0, top: "🌐", bottom: "fn" },
      { w: 1.0, top: "⌃", bottom: "control" },
      { w: 1.0, top: "⌥", bottom: "option" },
      { w: 1.25, top: "⌘", bottom: "command" },
      { w: 4.95 }, // Spacebar
      { w: 1.25, top: "⌘", bottom: "command" },
      { w: 1.0, top: "⌥", bottom: "option" },
      { w: 3.1, isArrowCluster: true },
    ];
    const totalBottomUnits = bottomSpecs.reduce((a, b) => a + b.w, 0);
    const bottomGaps = (bottomSpecs.length - 1) * gap;
    const bottomUnitPx = (innerW - bottomGaps) / totalBottomUnits;

    let bx = padX;
    for (const spec of bottomSpecs) {
      const bw = spec.w * bottomUnitPx;
      if (!spec.isArrowCluster) {
        drawKeycap(bx, bottomY, bw, rowH, { w: spec.w });
        if (spec.bottom) {
          ctx.fillStyle = "rgba(248, 252, 253, 0.85)";
          ctx.font = "600 17px ui-sans-serif, system-ui, -apple-system, sans-serif";
          ctx.textAlign = "right";
          ctx.fillText(spec.top ?? "", bx + bw - 12, bottomY + 28);
          ctx.font = "600 15px ui-sans-serif, system-ui, -apple-system, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(spec.bottom, bx + bw * 0.5, bottomY + rowH - 14);
        }
      } else {
        // Inverted-T Arrow Cluster (Left, Up/Down stacked half-height, Right)
        const arrowGap = 8;
        const aw = (bw - arrowGap * 2) / 3;
        const halfH = (rowH - 6) / 2;

        // Left arrow (bottom-aligned half height)
        drawKeycap(bx, bottomY + halfH + 6, aw, halfH, { w: 1, label: "◀" });
        // Up arrow (top half)
        drawKeycap(bx + aw + arrowGap, bottomY, aw, halfH, { w: 1, label: "▲" });
        // Down arrow (bottom half)
        drawKeycap(bx + aw + arrowGap, bottomY + halfH + 6, aw, halfH, { w: 1, label: "▼" });
        // Right arrow (bottom-aligned half height)
        drawKeycap(bx + (aw + arrowGap) * 2, bottomY + halfH + 6, aw, halfH, {
          w: 1,
          label: "▶",
        });
      }
      bx += bw + gap;
    }

    // 4. Authentic 16" MacBook Pro Force Touch Trackpad (16.0 cm x 10.0 cm -> spans from left Command key to right Option key,
    // starting right below the keyboard well and reaching down near the front thumb notch)
    const tpW = 918;
    const tpH = 556;
    const tpX = (W - tpW) * 0.5;
    const tpY = 782;

    roundRectPath(ctx, tpX, tpY, tpW, tpH, 24);
    const tpGrad = ctx.createLinearGradient(tpX, tpY, tpX + tpW, tpY + tpH);
    tpGrad.addColorStop(0, "rgba(74, 79, 87, 0.45)");
    tpGrad.addColorStop(1, "rgba(58, 62, 70, 0.58)");
    ctx.fillStyle = tpGrad;
    ctx.fill();

    // Precision machined Force Touch glass trackpad border seam
    ctx.strokeStyle = "rgba(24, 27, 33, 0.85)";
    ctx.lineWidth = 3.5;
    ctx.stroke();

    roundRectPath(ctx, tpX + 2, tpY + 2, tpW - 4, tpH - 4, 22);
    ctx.strokeStyle = "rgba(220, 228, 238, 0.24)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  // Mipmaps + full hardware anisotropy eliminate moiré on speaker grilles & keycap legends at oblique angles
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-DPI 512x512 glossy metallic Apple logo emblem texture
 * for the rear of the Space-Grey MacBook Pro display lid.
 */
export function createAppleLogoTexture(maxAnisotropy = 8): CanvasTexture {
  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, S, S);

    // Classic Apple logo SVG path (24x24 viewBox scaled cleanly to 512x512)
    const appleBodyPath = new Path2D(
      "M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z",
    );

    ctx.save();
    const scale = 17.5;
    ctx.translate(S * 0.5 - 12 * scale, S * 0.5 - 12.2 * scale);
    ctx.scale(scale, scale);

    // Glossy Dark-Chrome Mirror Apple emblem matching Space-Grey / Space-Black reference photo 2
    const grad = ctx.createLinearGradient(4, 2, 20, 22);
    grad.addColorStop(0, "#3b3f47");
    grad.addColorStop(0.42, "#1c1e23");
    grad.addColorStop(0.55, "#0d0e11");
    grad.addColorStop(1, "#2a2d34");

    ctx.fillStyle = grad;
    ctx.fill(appleBodyPath);
    ctx.restore();
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}
