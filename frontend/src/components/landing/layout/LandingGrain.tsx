/**
 * Full-viewport animated film-grain overlay for the landing page.
 * Pure SSR markup backed by an inline CSS PNG tile and GPU-only stepped
 * `translate3d` animation in `styles/landing/grain.css`:
 * - Renders on first paint (frame 0) with zero React hydration or canvas delay,
 *   so the grain is immediately visible over the intro preloader
 * - Avoids WebGL shader loops, SVG feTurbulence re-rasterization, and backdrop readbacks
 * - Pauses automatically when the tab is hidden or `prefers-reduced-motion: reduce` is active
 */
export function LandingGrain() {
  return (
    <div aria-hidden="true" className="landing-grain">
      <div className="landing-grain-layer" />
    </div>
  );
}
