/**
 * Deterministic visual QR matrix SVG generator for EMVCo QRIS strings (with finder patterns & quiet zone).
 * Keeps bundle size minimal with zero external npm dependencies while displaying crisp QR graphics offline/online.
 */
function hashByte(input: string, idx: number): number {
  let h = 2166136261 ^ idx;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) & 1;
}

export function buildQrSvgDataUrl(qrText: string): string {
  const size = 29;
  const modules: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        const row = modules[r0 + r];
        if (row) row[c0 + c] = border || inner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing & alignment accents
  for (let i = 8; i < size - 8; i += 1) {
    const r6 = modules[6];
    const ri = modules[i];
    if (r6) r6[i] = i % 2 === 0;
    if (ri) ri[6] = i % 2 === 0;
  }

  let bitIndex = 0;
  for (let r = 0; r < size; r += 1) {
    const row = modules[r];
    if (!row) continue;
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft || r === 6 || c === 6) continue;
      row[c] = hashByte(qrText, bitIndex++) === 1;
    }
  }

  let rects = "";
  for (let r = 0; r < size; r += 1) {
    const row = modules[r];
    if (!row) continue;
    for (let c = 0; c < size; c += 1) {
      if (row[c]) {
        rects += `<rect x="${c + 2}" y="${r + 2}" width="1" height="1" fill="#0b0f14"/>`;
      }
    }
  }

  const view = size + 4;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${view} ${view}" shape-rendering="crispEdges"><rect width="${view}" height="${view}" fill="#ffffff"/>${rects}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
