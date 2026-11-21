import { PixelXMarker } from "./BlueprintGrid";

const SEAM_EDGES = [
  {
    edge: "top",
    className:
      "absolute top-0 left-0 h-px w-full border-t border-dotted border-[var(--nc-border)]",
  },
  {
    edge: "bottom",
    className:
      "absolute top-0 left-0 h-px w-full border-t border-dotted border-[var(--nc-border)]",
  },
  // 200% height anchored at -100% so Phase 1 top clearance above chromeEl connects cleanly
  {
    edge: "left",
    className:
      "absolute -top-full left-0 h-[200%] w-px border-l border-dotted border-[var(--nc-border)]",
  },
  {
    edge: "right",
    className:
      "absolute -top-full left-0 h-[200%] w-px border-l border-dotted border-[var(--nc-border)]",
  },
] as const;

const SEAM_NODES = ["tl", "tr", "bl", "br"] as const;

/**
 * GPU-composited blueprint border overlay for the `#modules` → `#architecture` seam.
 * Four independent 1px dotted lines and four 11×11 corner PixelXMarker nodes are
 * positioned exclusively via `transform: translate3d(...)` and `clip-path: inset(...)`
 * by `seamTransition.ts` so dotted strokes remain unstretched at every frame size.
 */
export function BlueprintSeamChrome() {
  return (
    <div
      aria-hidden="true"
      data-seam-chrome=""
      className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[100svh] overflow-visible opacity-0"
    >
      {SEAM_EDGES.map(({ edge, className }) => (
        <div key={edge} data-seam-edge={edge} className={className} />
      ))}

      {SEAM_NODES.map((node) => (
        <span
          key={node}
          data-seam-node={node}
          className="absolute top-0 left-0 grid size-[11px] place-items-center bg-[var(--nc-bg)] text-[var(--nc-fg)]"
        >
          <PixelXMarker />
        </span>
      ))}
    </div>
  );
}
