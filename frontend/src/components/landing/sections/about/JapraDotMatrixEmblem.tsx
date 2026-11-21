const GLYPH_MAP: Record<string, readonly string[]> = {
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
};

const JAPRA_WORD = ["J", "A", "P", "R", "A"] as const;

/** Precomputed stippled dot-matrix coordinates forming J A P R A at build time. */
const DOT_MATRIX_PIXELS = JAPRA_WORD.flatMap((char, letterIdx) => {
  const rows = GLYPH_MAP[char];
  const baseX = 14 + letterIdx * 38;
  return rows.flatMap((row, rowIdx) =>
    Array.from(row).flatMap((bit, colIdx) => {
      if (bit !== "1") return [];
      const x = baseX + colIdx * 6;
      const y = 16 + rowIdx * 6;
      return [{ id: `${letterIdx}-${rowIdx}-${colIdx}`, x, y }];
    }),
  );
});

export function JapraDotMatrixEmblem() {
  return (
    <svg
      viewBox="0 0 212 72"
      aria-hidden="true"
      className="h-auto w-full max-w-[14rem] text-[#afb8c2] transition-colors duration-300 group-hover:text-[#d591fe]"
    >
      {DOT_MATRIX_PIXELS.map((dot) => (
        <rect
          key={dot.id}
          x={dot.x}
          y={dot.y}
          width="3.6"
          height="3.6"
          fill="currentColor"
        />
      ))}
    </svg>
  );
}

export function PixelArrowTrIcon() {
  return (
    <svg
      viewBox="0 0 11 11"
      width="14"
      height="14"
      aria-hidden="true"
      className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
    >
      <rect x="3" y="1" width="7" height="1.5" fill="currentColor" />
      <rect x="8.5" y="1" width="1.5" height="7" fill="currentColor" />
      <rect x="6.5" y="3" width="1.5" height="1.5" fill="currentColor" />
      <rect x="4.5" y="5" width="1.5" height="1.5" fill="currentColor" />
      <rect x="2.5" y="7" width="1.5" height="1.5" fill="currentColor" />
      <rect x="1" y="8.5" width="1.5" height="1.5" fill="currentColor" />
    </svg>
  );
}

