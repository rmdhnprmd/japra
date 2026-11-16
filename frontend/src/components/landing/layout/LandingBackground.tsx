/**
 * Static architectural ledger ground for the top Hero + Marquee region.
 * Uses a 1px hairline ledger grid masked smoothly into `--bg` — zero
 * `position: fixed` layers, zero `blur()` filters, and zero per-frame
 * animations for near-zero idle GPU usage.
 */
export function LandingBackground() {
  return (
    <div aria-hidden className="ledger-ground">
      <div className="ledger-grid" />
    </div>
  );
}

